"use client";
// วางที่ app/(app)/assets/register-import/page.tsx  (ต้องรัน register_fields.sql และ register_sync.sql ก่อน)
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { supabase, useAssetRole, inputCls } from "@/lib/assets";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const FUNDS: Record<string, string> = { budget: "เงินงบประมาณ", offbudget: "เงินนอกงบประมาณ", donation: "เงินบริจาค/เงินช่วยเหลือ", other: "อื่นๆ" };
const METHODS: Record<string, string> = { agreement: "ตกลงราคา", quotation: "สอบราคา", bidding: "ประกวดราคา", special: "วิธีพิเศษ", donation: "รับบริจาค" };

/* ---------- ข้อความ / ความคล้าย ---------- */
const norm = (s: string) => s.toLowerCase().replace(/[\s\-_.,()\/"'“”:;]/g, "");
function dice(x: string, y: string) {
  const a = norm(x), b = norm(y);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if ((a.includes(b) || b.includes(a)) && Math.min(a.length, b.length) >= 3) return 0.85;
  if (a.length < 2 || b.length < 2) return 0;
  const g = (s: string) => { const m = new Map<string, number>(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) ?? 0) + 1); } return m; };
  const A = g(a), B = g(b); let inter = 0;
  A.forEach((v, k) => { inter += Math.min(v, B.get(k) ?? 0); });
  return (2 * inter) / (a.length - 1 + b.length - 1);
}
const cmp = (x: string, y: string) => String(x).localeCompare(String(y), "th", { numeric: true });

/* ---------- เลขครุภัณฑ์ในทะเบียนคุม → รูปแบบในระบบ ขข-TT-SS-NN/YY ---------- */
const normCode = (digits: string, yy: string) => { const d = digits.replace(/\D/g, ""); return d.length >= 5 && d.length <= 8 ? `ขข-${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4).padStart(2, "0")}/${yy}` : ""; };
function parseCodes(s: string): string[] {
  const out: string[] = [];
  for (const tok of s.split(/[,;\n]+/).map((t) => t.trim()).filter(Boolean)) {
    const r = tok.match(/^(?:ขข)?[\s.-]*([\d][\d\s.-]*?)\s*(?:\/\s*(\d{2}))?\s*(?:–|—|ถึง|~|\s-\s)\s*(?:ขข)?[\s.-]*([\d][\d\s.-]*?)\s*\/\s*(\d{2})$/)
      ?? (() => { const x = tok.match(/^(?:ขข)?\s*(\d{5,8})\s*(?:\/\s*(\d{2}))?\s*[-–—~]\s*(?:ขข)?\s*(\d{5,8})\s*\/\s*(\d{2})$/); return x ? [x[0], x[1], x[2], x[3], x[4]] : null; })();
    if (r) {
      const a = r[1].replace(/\D/g, ""), b = r[3].replace(/\D/g, ""), yy = r[4];
      if (a.length === b.length && a.length >= 5 && a.slice(0, 4) === b.slice(0, 4) && Number(b) >= Number(a) && Number(b) - Number(a) < 500) {
        for (let n = Number(a.slice(4)); n <= Number(b.slice(4)); n++) { const c = normCode(a.slice(0, 4) + String(n).padStart(a.length - 4, "0"), yy); if (c) out.push(c); }
        continue;
      }
    }
    const one = tok.match(/^(?:ขข)?[\s.-]*([\d][\d\s.-]*)\/\s*(\d{2})$/);
    if (one) { const c = normCode(one[1], one[2]); if (c) { out.push(c); continue; } }
    out.push(tok); // รูปแบบอื่น (เช่น เลขเดิมของแอร์) เก็บตามที่พิมพ์
  }
  return out;
}
const catFromCode = (c?: string) => { const m = c?.match(/^ขข-(\d{2})-(\d{2})-/); return m ? `${m[1]}-${m[2]}` : ""; };

/* ---------- อ่านไฟล์ทะเบียนคุม ---------- */
type Cell = { t: string; n?: number; d?: string };
function matrix(ws: XLSX.WorkSheet): Cell[][] {
  const ref = ws["!ref"]; if (!ref) return [];
  const rg = XLSX.utils.decode_range(ref); const out: Cell[][] = [];
  for (let r = rg.s.r; r <= rg.e.r; r++) {
    const row: Cell[] = [];
    for (let c = rg.s.c; c <= rg.e.c; c++) {
      const x = ws[XLSX.utils.encode_cell({ r, c })];
      if (!x) { row.push({ t: "" }); continue; }
      const cell: Cell = { t: String(x.w ?? x.v ?? "").trim() };
      if (typeof x.v === "number") {
        cell.n = x.v;
        if (x.z && /[dy]/i.test(String(x.z).replace(/general/i, ""))) { const p = XLSX.SSF.parse_date_code(x.v); if (p) cell.d = `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`; }
      }
      row.push(cell);
    }
    out.push(row);
  }
  return out;
}
function parseDate(c: Cell) {
  if (c.d) return c.d;
  const m = c.t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/); if (!m) return "";
  let y = +m[3]; if (y < 100) y += y >= 55 ? 2500 : 2000; if (y > 2400) y -= 543;
  return `${y}-${String(+m[2]).padStart(2, "0")}-${String(+m[1]).padStart(2, "0")}`;
}
const toNum = (c: Cell) => (c.n !== undefined ? c.n : (() => { const v = parseFloat(c.t.replace(/,/g, "")); return isNaN(v) ? null : v; })());

const LABELS: [string, RegExp][] = [
  ["type", /ประเภท(?!เงิน)/], ["code", /รหัส/], ["spec", /ลักษณะ(?:\s*\/\s*คุณสมบัติ)?/], ["model", /รุ่น(?:\s*\/\s*แบบ)?/],
  ["location", /สถานที่ตั้ง(?:\s*\/\s*หน่วยงานที่รับผิดชอบ)?/], ["vendor", /ชื่อผู้ขาย(?:\s*\/\s*ผู้รับจ้าง\s*\/\s*ผู้บริจาค)?/],
  ["address", /ที่อยู่/], ["phone", /โทร/], ["fund", /ประเภทเงิน/], ["method", /วิธีการได้มา/],
];
function headFields(h: string): Record<string, string> {
  const pos: { k: string; s: number; e: number }[] = []; let cur = 0;
  for (const [k, re] of LABELS) { const m = re.exec(h.slice(cur)); if (!m) continue; const s = cur + m.index; pos.push({ k, s, e: s + m[0].length }); cur = s + m[0].length; }
  const out: Record<string, string> = {};
  pos.forEach((p, i) => { out[p.k] = h.slice(p.e, pos[i + 1]?.s ?? h.length).replace(/^[\s:：]+/, "").trim(); });
  return out;
}
const CHK = /[☑☒✓✔■✅√þýü]/;
function picked(s: string, opts: Record<string, string>) {
  for (const [k, t] of Object.entries(opts)) { const i = s.indexOf(t); if (i > 0 && CHK.test(s.slice(0, i).trim().slice(-1))) return k; }
  return "";
}

type Line = { key: string; file: string; sheet: string; codes: string[]; cat: string; name: string; spec: string; model: string; locText: string; vendor_name: string; vendor_address: string; vendor_phone: string; fund_type: string; acquire_method: string; date: string; doc_no: string; qty: number; unit: string; price: string; life: string; note: string; extraRow: boolean };

function parseSheet(file: string, sheet: string, ws: XLSX.WorkSheet): Line[] {
  const M = matrix(ws); const starts: number[] = [];
  M.forEach((row, r) => { if (row.some((c) => c.t.includes("ทะเบียนคุมทรัพย์สิน"))) starts.push(r); });
  const lines: Line[] = [];
  starts.forEach((st, bi) => {
    const end = starts[bi + 1] ?? M.length; let hr = -1;
    for (let r = st + 1; r < end; r++) { const tx = M[r].map((c) => c.t).join(" "); if (tx.includes("รายการ") && (tx.includes("เอกสาร") || tx.includes("เดือน"))) { hr = r; break; } }
    if (hr < 0) return;
    const H = M.slice(st + 1, hr).map((row) => row.map((c) => c.t).filter(Boolean).join(" ")).join(" ").replace(/\s+/g, " ");
    const f = headFields(H);
    const col: Record<string, number> = {};
    M[hr].forEach((c, ci) => {
      const t = c.t.replace(/\s+/g, ""); if (!t) return;
      if (t.includes("วัน") && t.includes("เดือน")) col.date = ci; else if (t.includes("เอกสาร")) col.doc = ci; else if (t.includes("รายการ")) col.item = ci;
      else if (t.includes("จำนวน")) col.qty = ci; else if (t.includes("ราคาต่อ")) col.price = ci; else if (t.includes("มูลค่ารวม")) col.total = ci;
      else if (t.includes("อายุ")) col.life = ci; else if (t.includes("สะสม")) col.accum = ci; else if (t.includes("ประจำปี")) col.annual = ci;
      else if (t.includes("อัตรา")) col.rate = ci; else if (t.includes("สุทธิ")) col.net = ci; else if (t.includes("หมายเหตุ")) col.note = ci;
    });
    const get = (r: number, k: string): Cell => (col[k] === undefined ? { t: "" } : M[r][col[k]] ?? { t: "" });
    const block: Line[] = [];
    for (let r = hr + 1; r < end; r++) {
      const date = get(r, "date"), qty = get(r, "qty"), price = get(r, "price"), item = get(r, "item");
      if (item.t.startsWith("รวม")) continue;
      if (date.t || qty.t || price.t) {
        const q = qty.t.match(/^\s*([\d.,]+)\s*(.*)$/);
        const first = block.length === 0;
        const codes = first ? parseCodes(f.code ?? "") : [];
        block.push({
          key: `${file}|${sheet}|${st}|${block.length}`, file, sheet, codes,
          cat: catFromCode(codes[0]) || (sheet.match(/(\d{2})-(\d{2})/) ? `${sheet.match(/(\d{2})-(\d{2})/)![1]}-${sheet.match(/(\d{2})-(\d{2})/)![2]}` : ""),
          name: item.t, spec: f.spec ?? "", model: f.model ?? "", locText: f.location ?? "",
          vendor_name: f.vendor ?? "", vendor_address: f.address ?? "", vendor_phone: f.phone ?? "",
          fund_type: picked(f.fund ?? "", FUNDS), acquire_method: picked(f.method ?? "", METHODS),
          date: parseDate(date), doc_no: get(r, "doc").t, qty: q ? Number(q[1].replace(/,/g, "")) || 1 : 1, unit: q ? q[2].trim() : "",
          price: toNum(price) != null ? String(toNum(price)) : "", life: get(r, "life").t.replace(/[^\d.]/g, ""), note: get(r, "note").t, extraRow: !first,
        });
      } else if (block.length && item.t) block[block.length - 1].name = `${block[block.length - 1].name} ${item.t}`.trim();
    }
    // รุ่น/แบบ ที่ซ้ำกับชื่อรายการ ไม่ต้องเก็บเป็นรุ่น
    block.forEach((l) => { const a = norm(l.model), b = norm(l.name); if (a && (a === b || b.startsWith(a) || a.startsWith(b))) l.model = ""; });
    lines.push(...block);
  });
  return lines;
}

/* ---------- จับคู่กับข้อมูลในระบบ ---------- */
type Ov = { loc?: string; cat?: string };
type Kind = "same" | "rename" | "create" | "conflict" | "dupfile" | "unresolved";
type P = { id: string; line: Line; code: string; kind: Kind; asset?: Row; msg: string; locName?: string; cat?: string; need?: "loc" | "cat" };

function matchLoc(text: string, locs: Row[]) {
  const t = norm(text); if (!t) return undefined;
  const ex = locs.find((l) => norm(l.name) === t); if (ex) return ex;
  return locs.map((l) => ({ l, s: dice(text, l.name) })).filter((x) => x.s >= 0.85).sort((a, b) => b.s - a.s)[0]?.l;
}

function buildPlan(lines: Line[], sys: { assets: Row[]; cats: Row[]; locs: Row[] }, ov: Record<string, Ov>, pairs: Record<string, string>) {
  const { assets, cats, locs } = sys;
  const supply = new Set(cats.filter((c) => c.kind === "supply").map((c) => c.code));
  const pool = assets.filter((a) => !supply.has(a.category_code));
  const byCode = new Map(pool.map((a) => [a.asset_code, a] as const));
  const byId = new Map(pool.map((a) => [String(a.id), a] as const));
  const regCodes = new Set(lines.flatMap((l) => l.codes));
  const used = new Set<string>(), seen = new Set<string>();
  const items: P[] = []; const strong: { line: Line; asset: Row }[] = [];

  for (const line of lines) {
    const o = ov[line.key] ?? {};
    const loc = o.loc ? locs.find((l) => l.name === o.loc) : matchLoc(line.locText, locs);
    const catCode = o.cat ?? line.cat; const cat = cats.find((c) => c.code === catCode);
    const slots = line.codes.length ? line.codes : Array.from({ length: Math.max(1, line.qty) }, () => "");
    const idOf = (i: number) => `${line.key}#${i}`;
    if (!loc || !cat) {
      slots.forEach((c, i) => items.push({ id: idOf(i), line, code: c, kind: "unresolved", need: !loc ? "loc" : "cat", msg: !loc ? `ไม่พบห้อง "${line.locText}" ในระบบ` : `ไม่พบหมวด "${catCode || "-"}"` }));
      continue;
    }
    const pending: { c: string; i: number }[] = [];
    slots.forEach((c, i) => {
      const id = idOf(i); const common = { id, line, code: c, locName: loc.name as string, cat: cat.code as string };
      if (c) {
        if (seen.has(c)) { items.push({ ...common, kind: "dupfile", msg: "เลขนี้ซ้ำกับรายการก่อนหน้าในไฟล์" }); return; }
        seen.add(c);
        const a = byCode.get(c);
        if (a) {
          if (used.has(String(a.id))) { items.push({ ...common, kind: "conflict", asset: a, msg: "เลขนี้ถูกใช้กับรายการอื่นในไฟล์แล้ว" }); return; }
          if (a.location_id === loc.id || dice(line.name, a.name) >= 0.5) { used.add(String(a.id)); items.push({ ...common, kind: "same", asset: a, msg: "มีในระบบแล้ว → อัปเดตข้อมูลตามทะเบียนคุม" }); }
          else items.push({ ...common, kind: "conflict", asset: a, msg: `เลขนี้เป็นของ "${a.name}" ในระบบ (คนละห้อง/คนละรายการ) ตรวจสอบก่อน` });
          return;
        }
      }
      pending.push({ c, i });
    });

    const mk = (p: { c: string; i: number }, a?: Row): P => {
      const common = { id: idOf(p.i), line, code: p.c, locName: loc.name as string, cat: cat.code as string };
      if (!a) return { ...common, kind: "create", msg: p.c ? "ไม่มีในระบบ → เพิ่มใหม่" : "ไม่มีในระบบ → เพิ่มใหม่ (ระบบออกเลขให้)" };
      if (p.c) return { ...common, kind: "rename", asset: a, msg: `แก้เลข ${a.asset_code} → ${p.c}` };
      return { ...common, kind: "same", asset: a, msg: "ตรงกับรายการในระบบ (ทะเบียนไม่มีเลข) → อัปเดตข้อมูล" };
    };

    const rest: { c: string; i: number }[] = [];
    for (const p of pending) {
      const ma = pairs[idOf(p.i)] ? byId.get(pairs[idOf(p.i)]) : undefined;
      if (ma && !used.has(String(ma.id))) { used.add(String(ma.id)); items.push(mk(p, ma)); } else rest.push(p);
    }
    const cands = pool
      .filter((a) => !used.has(String(a.id)) && a.location_id === loc.id && !regCodes.has(a.asset_code))
      .map((a) => ({ a, s: dice(line.name, a.name) + (a.category_code === cat.code ? 0.1 : 0) }))
      .filter((x) => x.s >= 0.75)
      .sort((x, y) => y.s - x.s || cmp(x.a.asset_code, y.a.asset_code));
    const take = cands.slice(0, rest.length).sort((x, y) => cmp(x.a.asset_code, y.a.asset_code));
    rest.sort((x, y) => cmp(x.c, y.c)).forEach((p, k) => { const m = take[k]; if (m) used.add(String(m.a.id)); items.push(mk(p, m?.a)); });
    cands.slice(rest.length).filter((x) => x.s >= 0.9).forEach((x) => strong.push({ line, asset: x.a }));
  }
  const seenA = new Set<string>();
  const extras = strong.filter((s) => { const id = String(s.asset.id); if (used.has(id) || seenA.has(id)) return false; seenA.add(id); return true; });
  const free = new Map<number, Row[]>();
  for (const a of pool) if (!used.has(String(a.id)) && !regCodes.has(a.asset_code)) { const l = free.get(a.location_id) ?? []; l.push(a); free.set(a.location_id, l); }
  return { items, extras, free, locIdByName: new Map(locs.map((l) => [l.name as string, l.id as number])) };
}

async function fetchAll(table: string, order: string): Promise<Row[]> {
  const all: Row[] = [];
  for (let f = 0; ; f += 1000) {
    const { data, error } = await supabase.from(table).select("*").order(order).range(f, f + 999);
    if (error || !data) break;
    all.push(...(data as Row[]));
    if (data.length < 1000) break;
  }
  return all;
}

const KIND: Record<Kind, { t: string; cls: string }> = {
  same: { t: "ตรงกัน", cls: "bg-emerald-50 text-emerald-700" },
  rename: { t: "แก้เลข", cls: "bg-amber-50 text-amber-700" },
  create: { t: "เพิ่มใหม่", cls: "bg-sky-50 text-sky-700" },
  conflict: { t: "เลขชน", cls: "bg-rose-50 text-rose-700" },
  dupfile: { t: "ซ้ำในไฟล์", cls: "bg-rose-50 text-rose-700" },
  unresolved: { t: "ต้องเลือก", cls: "bg-slate-100 text-slate-600" },
};

export default function RegisterImportPage() {
  const role = useAssetRole();
  const [assets, setAssets] = useState<Row[]>([]); const [cats, setCats] = useState<Row[]>([]); const [locs, setLocs] = useState<Row[]>([]);
  const [lines, setLines] = useState<Line[]>([]); const [info, setInfo] = useState<string[]>([]);
  const [ov, setOv] = useState<Record<string, Ov>>({}); const [pairs, setPairs] = useState<Record<string, string>>({});
  const [off, setOff] = useState<Set<string>>(new Set()); const [filter, setFilter] = useState<Kind | "">("");
  const [upd, setUpd] = useState(true); const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; msg: string }[] | null>(null);

  async function load() { const [a, c, l] = await Promise.all([fetchAll("assets", "asset_code"), fetchAll("asset_categories", "code"), fetchAll("asset_locations", "name")]); setAssets(a); setCats(c); setLocs(l); }
  useEffect(() => { load(); }, []);

  async function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    setRes(null); setOv({}); setPairs({}); setOff(new Set());
    const all: Line[] = []; const notes: string[] = [];
    for (const f of Array.from(e.target.files ?? [])) {
      const wb = XLSX.read(await f.arrayBuffer(), { cellNF: true }); let n = 0;
      for (const sn of wb.SheetNames) { const ls = parseSheet(f.name, sn, wb.Sheets[sn]); n += ls.length; all.push(...ls); }
      notes.push(`${f.name}: พบ ${n} รายการ`);
    }
    setLines(all); setInfo(notes);
  }

  const plan = useMemo(() => buildPlan(lines, { assets, cats, locs }, ov, pairs), [lines, assets, cats, locs, ov, pairs]);
  const counts = useMemo(() => { const c: Record<string, number> = {}; plan.items.forEach((p) => { c[p.kind] = (c[p.kind] ?? 0) + 1; }); return c; }, [plan]);
  const shown = plan.items.filter((p) => !filter || p.kind === filter);
  const actionable = (p: P) => p.kind === "same" || p.kind === "rename" || p.kind === "create";
  const chosen = plan.items.filter((p) => actionable(p) && !off.has(p.id) && (p.kind !== "same" || upd || false));
  const toggle = (id: string) => setOff((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const fields = (l: Line) => ({ name: l.name, spec: l.spec, model: l.model, price: l.price, acquired: l.date, unit: l.unit, doc_no: l.doc_no, vendor_name: l.vendor_name, vendor_address: l.vendor_address, vendor_phone: l.vendor_phone, fund_type: l.fund_type, acquire_method: l.acquire_method, useful_life: l.life, source: FUNDS[l.fund_type] ?? "" });

  async function run() {
    const ops = chosen.map((p) => {
      if (p.kind === "create") return { op: "create", src: `ทะเบียนคุม: ${p.line.file} › ${p.line.sheet}`, location: p.locName, category: p.cat, code: p.code, note: p.line.note, ...fields(p.line) };
      return { op: "update", src: `ทะเบียนคุม: ${p.line.file} › ${p.line.sheet}`, id: String(p.asset!.id), code: p.kind === "rename" ? p.code : "", category: p.kind === "rename" ? p.cat : "", ...(upd ? fields(p.line) : {}) };
    });
    if (!ops.length) return;
    setBusy(true); const out: { ok: boolean; msg: string }[] = [];
    const runs: { s: number; e: number; label: string }[] = [];
    ops.forEach((o, i) => { const last = runs[runs.length - 1]; if (last && last.label === o.src) last.e = i + 1; else runs.push({ s: i, e: i + 1, label: o.src }); });
    outer: for (const g of runs) {
      const { data: t0 } = await supabase.rpc("server_now"); // ถ้ายังไม่ได้รัน provenance.sql จะข้ามการติดป้าย
      for (let i = g.s; i < g.e; i += 100) {
        const { data, error } = await supabase.rpc("register_sync", { p_ops: ops.slice(i, Math.min(i + 100, g.e)) });
        if (error) { out.push({ ok: false, msg: error.message }); if (t0) await supabase.rpc("tag_source", { p_label: g.label, p_since: t0 }); break outer; }
        (data as { ok: boolean; msg: string }[]).forEach((r) => out.push(r));
      }
      if (t0) await supabase.rpc("tag_source", { p_label: g.label, p_since: t0 });
    }
    setRes(out); setBusy(false); load();
  }

  if (role && role !== "admin" && role !== "manager") return <p className="p-6 text-sm text-slate-500">เฉพาะแอดมินและผู้ดูแลโครงการ</p>;
  const renames = counts.rename ?? 0;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6">
      <Link href="/assets/register" className="text-sm text-slate-500">← ทะเบียนคุม</Link>
      <h1 className="mt-2 text-lg font-bold text-slate-800">นำเข้าจากไฟล์ทะเบียนคุมทรัพย์สิน</h1>
      <p className="mt-1 text-sm text-slate-600">เลือกไฟล์ทะเบียนคุม (.xlsx เลือกได้หลายไฟล์) ระบบอ่านทุกใบในทุกชีต เทียบกับรายการในระบบ และใช้ <b>เลขและข้อมูลในทะเบียนคุมเป็นหลัก</b> ดูผลเทียบก่อนกดยืนยัน</p>
      <input type="file" multiple accept=".xlsx,.xls" onChange={onFiles} className="mt-3 block text-sm" />
      {info.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs text-slate-600">{info.map((i) => <li key={i}>{i}</li>)}</ul>}
      {info.length > 0 && lines.length === 0 && <p className="mt-2 text-sm font-bold text-rose-600">ไม่พบใบทะเบียนคุม (ต้องมีคำว่า “ทะเบียนคุมทรัพย์สิน” และตารางหัว “รายการ/ที่เอกสาร”) ส่งไฟล์ตัวอย่างให้ผมปรับตัวอ่านได้</p>}

      {lines.length > 0 && !res && (
        <div className="mt-4">
          <div className="flex flex-wrap gap-2 text-xs font-bold">
            <button onClick={() => setFilter("")} className={`rounded-full border px-3 py-1 ${!filter ? "border-slate-700 bg-slate-700 text-white" : "border-slate-200 bg-white text-slate-600"}`}>ทั้งหมด {plan.items.length}</button>
            {(Object.keys(KIND) as Kind[]).filter((k) => counts[k]).map((k) => (
              <button key={k} onClick={() => setFilter(filter === k ? "" : k)} className={`rounded-full border px-3 py-1 ${filter === k ? "border-slate-700" : "border-transparent"} ${KIND[k].cls}`}>{KIND[k].t} {counts[k]}</button>
            ))}
            {plan.extras.length > 0 && <span className="rounded-full bg-orange-50 px-3 py-1 text-orange-700">ซ้ำ/เกินในระบบ {plan.extras.length}</span>}
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={upd} onChange={(e) => setUpd(e.target.checked)} />อัปเดตข้อมูล (ชื่อ ราคา วันที่ ผู้ขาย ฯลฯ) ของรายการที่ตรงกันตามทะเบียนคุม — ช่องที่ทะเบียนคุมว่างจะไม่ถูกเขียนทับ</label>
          {renames > 0 && <p className="mt-1 text-xs text-amber-700">แก้เลข {renames} รายการ: สติกเกอร์ของรายการเหล่านี้จะกลับไปอยู่ในสถานะ “ยังไม่ติด” เพื่อพิมพ์ใหม่ให้ตรงเลขใหม่</p>}

          <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full min-w-[960px] text-xs">
              <thead className="bg-slate-50 text-left text-slate-500"><tr>{["", "สถานะ", "เลขในทะเบียนคุม", "เลขเดิมในระบบ", "รายการ (ทะเบียนคุม)", "รายการในระบบ", "ห้อง", "หมายเหตุ/การจับคู่"].map((h) => <th key={h} className="px-2 py-2 font-bold">{h}</th>)}</tr></thead>
              <tbody>
                {shown.map((p) => {
                  const locId = p.locName ? plan.locIdByName.get(p.locName) : undefined;
                  const free = p.kind === "create" && locId !== undefined ? (plan.free.get(locId) ?? []).slice(0, 300) : [];
                  return (
                    <tr key={p.id} className={`border-t border-slate-100 ${p.kind === "conflict" || p.kind === "dupfile" ? "bg-rose-50/50" : ""}`}>
                      <td className="px-2 py-1">{actionable(p) && <input type="checkbox" checked={!off.has(p.id)} onChange={() => toggle(p.id)} />}</td>
                      <td className="px-2 py-1"><span className={`rounded-full px-2 py-0.5 font-bold ${KIND[p.kind].cls}`}>{KIND[p.kind].t}</span></td>
                      <td className="px-2 py-1 font-mono">{p.code || <span className="text-slate-400">ไม่มีเลข</span>}</td>
                      <td className="px-2 py-1 font-mono text-slate-500">{p.asset && p.asset.asset_code !== p.code ? p.asset.asset_code : ""}</td>
                      <td className="px-2 py-1">{p.line.name}</td>
                      <td className="px-2 py-1 text-slate-500">{p.asset?.name ?? ""}</td>
                      <td className="px-2 py-1">{p.locName ?? p.line.locText}</td>
                      <td className="px-2 py-1">
                        <span className="text-slate-600">{p.msg}</span>
                        {p.need === "loc" && <select className={`${inputCls} mt-1 !w-auto`} value="" onChange={(e) => setOv((o) => ({ ...o, [p.line.key]: { ...o[p.line.key], loc: e.target.value } }))}><option value="">เลือกห้อง…</option>{locs.map((l) => <option key={l.id}>{l.name}</option>)}</select>}
                        {p.need === "cat" && <select className={`${inputCls} mt-1 !w-auto`} value="" onChange={(e) => setOv((o) => ({ ...o, [p.line.key]: { ...o[p.line.key], cat: e.target.value } }))}><option value="">เลือกหมวด…</option>{cats.filter((c) => c.kind !== "supply").map((c) => <option key={c.code} value={c.code}>{c.code} {c.name}</option>)}</select>}
                        {p.kind === "create" && free.length > 0 && <select className={`${inputCls} mt-1 !w-auto`} value="" onChange={(e) => setPairs((q) => ({ ...q, [p.id]: e.target.value }))}><option value="">จับคู่กับรายการเดิมในห้องนี้…</option>{free.map((a) => <option key={a.id} value={String(a.id)}>{a.asset_code} · {a.name}</option>)}</select>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {plan.extras.length > 0 && (
            <details className="mt-3 rounded-2xl border border-orange-200 bg-orange-50 p-3 text-xs">
              <summary className="cursor-pointer font-bold text-orange-800">พบรายการในระบบที่ชื่อตรงกับทะเบียนคุมแต่เกินจำนวน/ไม่มีเลขในทะเบียน ({plan.extras.length} ชิ้น) — อาจเป็นรายการซ้ำ</summary>
              <ul className="mt-2 max-h-60 space-y-0.5 overflow-auto">{plan.extras.map((x) => <li key={String(x.asset.id)}><span className="font-mono">{x.asset.asset_code}</span> · {x.asset.name} <span className="text-slate-500">(ตรงกับ “{x.line.name}”)</span></li>)}</ul>
              <p className="mt-2 text-slate-600">ระบบไม่ลบให้เอง ถ้าซ้ำจริง ใช้ปุ่ม “ตัดจำหน่าย” ในหน้าทะเบียนคุม หรือลบในหน้ารายละเอียดครุภัณฑ์</p>
            </details>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button onClick={run} disabled={busy || !chosen.length} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "กำลังบันทึก..." : `ยืนยัน ${chosen.length} รายการ`}</button>
            <span className="text-xs text-slate-500">รายการสีแดง (เลขชน/ซ้ำในไฟล์) และ “ต้องเลือก” จะไม่ถูกบันทึกจนกว่าจะแก้</span>
          </div>
        </div>
      )}

      {res && (
        <div className="mt-4">
          <p className="text-sm font-bold text-emerald-700">สำเร็จ {res.filter((r) => r.ok).length} รายการ</p>
          {res.some((r) => !r.ok) && <><p className="mt-1 text-sm font-bold text-rose-600">ไม่สำเร็จ {res.filter((r) => !r.ok).length} รายการ</p><ul className="mt-1 space-y-1 text-xs">{res.filter((r) => !r.ok).map((r, i) => <li key={i} className="rounded-lg bg-rose-50 px-3 py-1.5">{r.msg}</li>)}</ul></>}
          <details className="mt-2 text-xs text-slate-600"><summary className="cursor-pointer font-bold">ดูรายการที่สำเร็จ</summary><ul className="mt-1 max-h-64 space-y-0.5 overflow-auto font-mono">{res.filter((r) => r.ok).map((r, i) => <li key={i}>{r.msg}</li>)}</ul></details>
          <button onClick={() => { setRes(null); }} className="mt-3 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-600">กลับไปดูผลเทียบอีกครั้ง (โหลดข้อมูลใหม่แล้ว)</button>
        </div>
      )}
    </div>
  );
}