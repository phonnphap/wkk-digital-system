"use client";
// วางที่ app/(app)/assets/register/page.tsx  (ต้องรัน register_fields.sql ก่อน)
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase, useAssetRole, inputCls } from "@/lib/assets";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const HEAD_LINES = ["ส่วนราชการ สพฐ.", "หน่วยงานโรงเรียนวัดเขียนเขต สพป.", "ปทุมธานี เขต 2"];
const THRESHOLD = 5000; // ราคาต่อหน่วยต่ำกว่านี้ = "ต่ำกว่าเกณฑ์" ไม่คิดค่าเสื่อม (ปรับตามระเบียบที่โรงเรียนใช้)
const TYPES: Record<string, string> = { "01": "สำนักงาน", "02": "การศึกษา", "03": "ยานพาหนะและขนส่ง", "04": "การเกษตร", "05": "ก่อสร้าง", "06": "ไฟฟ้าและวิทยุ", "07": "โฆษณาและเผยแพร่", "08": "วิทยาศาสตร์และการแพทย์", "09": "งานบ้านงานครัว", "10": "กีฬา", "11": "สำรวจ", "12": "ดนตรีและนาฏศิลป์", "13": "คอมพิวเตอร์", "14": "สนาม" };
const FUNDS: Record<string, string> = { budget: "เงินงบประมาณ", offbudget: "เงินนอกงบประมาณ", donation: "เงินบริจาค/เงินช่วยเหลือ", other: "อื่นๆ" };
const METHODS: Record<string, string> = { agreement: "ตกลงราคา", quotation: "สอบราคา", bidding: "ประกวดราคา", special: "วิธีพิเศษ", donation: "รับบริจาค" };

const thDate = (d?: string | null) => { if (!d) return ""; const [y, m, dd] = d.slice(0, 10).split("-"); return `${+dd}/${+m}/${+y + 543}`; };
const money = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// เลขเดิมหลายเลข: คั่นด้วย , ; หรือขึ้นบรรทัดใหม่ และเขียนเป็นช่วงได้ เช่น ขข 010564–010586/69
function expandCodes(s: string): string[] {
  const out: string[] = [];
  for (const tok of s.split(/[,;\n]+/).map((t) => t.trim()).filter(Boolean)) {
    const p = tok.split(/\s*(?:–|—|ถึง)\s*/);
    if (p.length === 2) {
      const yy = p[1].match(/\/\s*(\d{2})\s*$/)?.[1];
      const a = p[0].replace(/\/\s*\d{2}\s*$/, "").replace(/\D/g, ""), b = p[1].replace(/\/.*$/, "").replace(/\D/g, "");
      if (yy && a.length === b.length && Number(b) >= Number(a) && Number(b) - Number(a) < 500) {
        for (let n = Number(a); n <= Number(b); n++) out.push(`ขข ${String(n).padStart(a.length, "0")}/${yy}`);
        continue;
      }
    }
    out.push(tok);
  }
  return out;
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

// ค่าเสื่อมราคาเส้นตรง ราคาซาก 1 บาทต่อหน่วย นับเป็นเดือนเต็ม
function depreciation(price: number, qty: number, life: number | null, acquired: string | null, asOf: Date) {
  if (!life || !acquired || price < THRESHOLD) return null;
  const cost = price * qty, base = cost - qty, annual = base / life;
  const a = new Date(acquired);
  const months = Math.max(0, (asOf.getFullYear() - a.getFullYear()) * 12 + asOf.getMonth() - a.getMonth() - (asOf.getDate() < a.getDate() ? 1 : 0));
  const accum = Math.min(base, (annual * months) / 12);
  return { rate: 100 / life, annual: Math.min(annual, base), accum, net: cost - accum };
}

/* ---------- ฟอร์ม ---------- */
type F = { location: string; category: string; newType: string; name: string; spec: string; model: string; brand: string; qty: string; unit: string; price: string; acquired: string; doc_no: string; vendor_name: string; vendor_address: string; vendor_phone: string; fund_type: string; acquire_method: string; useful_life: string; fy: string; codes: string; note: string };
const EMPTY: F = { location: "", category: "", newType: "", name: "", spec: "", model: "", brand: "", qty: "1", unit: "", price: "", acquired: "", doc_no: "", vendor_name: "", vendor_address: "", vendor_phone: "", fund_type: "", acquire_method: "", useful_life: "", fy: "", codes: "", note: "" };

function Lab({ t, cls = "", children }: { t: string; cls?: string; children: React.ReactNode }) {
  return <div className={`block text-xs font-bold text-slate-600 ${cls}`}>{t}<div className="mt-1 font-normal">{children}</div></div>;
}
function Chips({ opts, v, on }: { opts: Record<string, string>; v: string; on: (k: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {Object.entries(opts).map(([k, t]) => (
        <button type="button" key={k} onClick={() => on(v === k ? "" : k)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${v === k ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-600"}`}>{v === k ? "☑" : "☐"} {t}</button>
      ))}
    </div>
  );
}
function Fields({ f, set, mode, locs, cats }: { f: F; set: (k: keyof F, v: string) => void; mode: "add" | "edit"; locs: Row[]; cats: Row[] }) {
  const inp = (k: keyof F, ph = "") => <input className={inputCls} placeholder={ph} value={f[k]} onChange={(e) => set(k, e.target.value)} />;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {mode === "add" && <>
        <Lab t="ห้อง/สถานที่ *"><select className={inputCls} value={f.location} onChange={(e) => set("location", e.target.value)}><option value="">เลือกห้อง</option>{locs.map((l) => <option key={l.id} value={l.name}>{l.name}</option>)}</select></Lab>
        <Lab t="หมวด *">
          <select className={inputCls} value={f.category} onChange={(e) => set("category", e.target.value)}>
            <option value="">เลือกหมวด</option>
            {cats.filter((c) => c.kind !== "supply").map((c) => <option key={c.code} value={c.code}>{c.code} {c.name ?? ""}</option>)}
            <option value="__new__">➕ หมวดใหม่ (ใช้ชื่อรายการเป็นชื่อหมวด)</option>
          </select>
        </Lab>
        {f.category === "__new__" && <Lab t="ประเภทของหมวดใหม่ *" cls="sm:col-span-2"><select className={inputCls} value={f.newType} onChange={(e) => set("newType", e.target.value)}><option value="">เลือกประเภท</option>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{k} ครุภัณฑ์{v}</option>)}</select></Lab>}
      </>}
      <Lab t="ชื่อรายการ *" cls="sm:col-span-2">{inp("name", "เช่น ตู้ลำโพงติดผนังขนาด 6.5 นิ้ว 2 ทาง")}</Lab>
      <Lab t="ลักษณะ/คุณสมบัติ">{inp("spec", "เช่น ขยายเสียง")}</Lab>
      <Lab t="รุ่น/แบบ">{inp("model", "เช่น NPE 1 คู่")}</Lab>
      <Lab t="ยี่ห้อ">{inp("brand")}</Lab>
      <Lab t="หน่วยนับ">{inp("unit", "คู่ / ชุด / ตัว")}</Lab>
      <Lab t="ราคาต่อหน่วย (บาท)"><input className={inputCls} inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} /></Lab>
      <Lab t="วันที่ได้มา"><input type="date" className={inputCls} value={f.acquired} onChange={(e) => set("acquired", e.target.value)} /></Lab>
      <Lab t="ที่เอกสาร">{inp("doc_no", "เช่น ร70/2569")}</Lab>
      <Lab t="อายุการใช้งาน (ปี)">{inp("useful_life", "ว่าง = ต่ำกว่าเกณฑ์/ไม่คิดค่าเสื่อม")}</Lab>
      <Lab t="ชื่อผู้ขาย/ผู้รับจ้าง/ผู้บริจาค">{inp("vendor_name")}</Lab>
      <Lab t="โทร">{inp("vendor_phone")}</Lab>
      <Lab t="ที่อยู่ผู้ขาย" cls="sm:col-span-2">{inp("vendor_address")}</Lab>
      <Lab t="ประเภทเงิน" cls="sm:col-span-2"><Chips opts={FUNDS} v={f.fund_type} on={(k) => set("fund_type", k)} /></Lab>
      <Lab t="วิธีการได้มา" cls="sm:col-span-2"><Chips opts={METHODS} v={f.acquire_method} on={(k) => set("acquire_method", k)} /></Lab>
      <Lab t="หมายเหตุ" cls="sm:col-span-2">{inp("note")}</Lab>
      {mode === "add" && <>
        <Lab t="จำนวน (ชิ้น) *">{inp("qty")}</Lab>
        <Lab t="ปีท้ายเลขที่ออกให้ (2 หลัก)"><input className={inputCls} inputMode="numeric" maxLength={2} placeholder="เช่น 69" value={f.fy} onChange={(e) => set("fy", e.target.value.replace(/\D/g, ""))} /></Lab>
        <Lab t="เลขครุภัณฑ์ที่มีอยู่แล้ว (ถ้ามี) — เว้นว่าง = ระบบออกเลขใหม่ให้" cls="sm:col-span-2">
          <textarea className={inputCls} rows={2} placeholder="คั่นด้วย , หรือขึ้นบรรทัดใหม่ เขียนเป็นช่วงได้ เช่น ขข 010564–010586/69" value={f.codes} onChange={(e) => set("codes", e.target.value)} />
        </Lab>
      </>}
    </div>
  );
}

/* ---------- ใบทะเบียนคุม 1 ใบ ---------- */
function Card({ g, cats, locs, asOf }: { g: Row[]; cats: Row[]; locs: Row[]; asOf: Date }) {
  const a = g[0], qty = g.length, price = Number(a.price) || 0;
  const cat = cats.find((c) => c.code === a.category_code);
  const typ = String(cat?.group_code ?? a.category_code ?? "").slice(0, 2);
  const room = locs.find((l) => l.id === a.location_id)?.name ?? "";
  const below = price < THRESHOLD;
  const d = depreciation(price, qty, a.useful_life ? Number(a.useful_life) : null, a.acquired_date, asOf);
  const code = qty > 1 ? `${g[0].asset_code} – ${g[qty - 1].asset_code}` : a.asset_code;
  const th = "border border-black px-1 py-1 text-center align-middle font-bold";
  const td = "border border-black px-1 py-1 text-center align-middle";
  return (
    <div className="mb-6 break-inside-avoid bg-white p-3 text-[10.5pt] leading-snug text-black" style={{ breakInside: "avoid" }}>
      <p className="text-center font-bold">ทะเบียนคุมทรัพย์สิน</p>
      <div className="ml-[60%]">{HEAD_LINES.map((t) => <p key={t}>{t}</p>)}</div>
      <p>ประเภท ครุภัณฑ์{TYPES[typ] ?? cat?.name ?? ""}{below ? "(ต่ำกว่าเกณฑ์)" : ""}　รหัส {code}</p>
      <p>ลักษณะ/คุณสมบัติ {a.spec ?? ""}　　รุ่น/แบบ {[a.name, a.model].filter(Boolean).join(" ")}</p>
      <p>สถานที่ตั้ง/หน่วยงานที่รับผิดชอบ {room}　　ชื่อผู้ขาย/ผู้รับจ้าง/ผู้บริจาค {a.vendor_name ?? ""}</p>
      <p>ที่อยู่ {a.vendor_address ?? ""}　　โทร {a.vendor_phone ?? ""}</p>
      <p>ประเภทเงิน　{Object.entries(FUNDS).map(([k, t]) => `${a.fund_type === k ? "☑" : "☐"} ${t}`).join("　")}</p>
      <p>วิธีการได้มา　{Object.entries(METHODS).map(([k, t]) => `${a.acquire_method === k ? "☑" : "☐"} ${t}`).join("　")}</p>
      <table className="mt-1 w-full border-collapse text-[9.5pt]">
        <thead><tr>
          {["วัน/เดือน/ปี", "ที่เอกสาร", "รายการ", "จำนวน/หน่วย", "ราคาต่อหน่วย/ชุด/กลุ่ม", "มูลค่ารวม", "อายุการใช้งาน(ปี)", "อัตราค่าเสื่อมราคา(ร้อยละ)", "ค่าเสื่อมราคาประจำปี", "ค่าเสื่อมราคาสะสม", "มูลค่าสุทธิ", "หมายเหตุ"].map((h) => <th key={h} className={th}>{h}</th>)}
        </tr></thead>
        <tbody>
          <tr>
            <td className={td}>{thDate(a.acquired_date)}</td>
            <td className={td}>{a.doc_no ?? ""}</td>
            <td className={`${td} text-left`}>{a.name}{a.spec ? ` ${a.spec}` : ""}</td>
            <td className={td}>{qty}{a.unit ? ` ${a.unit}` : ""}</td>
            <td className={td}>{price ? money(price) : ""}</td>
            <td className={td}>{price ? money(price * qty) : ""}</td>
            <td className={td}>{d ? a.useful_life : ""}</td>
            <td className={td}>{d ? d.rate.toFixed(2) : ""}</td>
            <td className={td}>{d ? money(d.annual) : ""}</td>
            <td className={td}>{d ? money(d.accum) : ""}</td>
            <td className={td}>{price ? money(d ? d.net : price * qty) : ""}</td>
            <td className={td}>{[a.note, a.disposed_at ? `ตัดจำหน่าย ${thDate(a.disposed_at)}${a.disposed_reason ? " " + a.disposed_reason : ""}${a.disposed_doc ? " (" + a.disposed_doc + ")" : ""}` : ""].filter(Boolean).join(" · ")}</td>
          </tr>
          {[0, 1, 2].map((i) => <tr key={i}>{Array.from({ length: 12 }).map((_, k) => <td key={k} className={`${td} h-6`} />)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- หน้าหลัก ---------- */
export default function RegisterPage() {
  const role = useAssetRole();
  const canEdit = role === "admin" || role === "manager";
  const [assets, setAssets] = useState<Row[]>([]); const [cats, setCats] = useState<Row[]>([]); const [locs, setLocs] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"view" | "add">("view");
  const [room, setRoom] = useState(""); const [catF, setCatF] = useState(""); const [q, setQ] = useState("");
  const [asOf, setAsOf] = useState(new Date().toISOString().slice(0, 10));
  const [f, setF] = useState<F>(EMPTY);
  const [stat, setStat] = useState<"active" | "disposed" | "all">("active");
  const [disp, setDisp] = useState<{ ids: string[]; date: string; reason: string; doc: string } | null>(null);
  const [editIds, setEditIds] = useState<string[] | null>(null); const [ef, setEf] = useState<F>(EMPTY);
  const [msg, setMsg] = useState<{ ok: boolean; lines: string[] } | null>(null); const [checked, setChecked] = useState(false); const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    const [a, c, l] = await Promise.all([fetchAll("assets", "asset_code"), fetchAll("asset_categories", "code"), fetchAll("asset_locations", "name")]);
    setAssets(a); setCats(c); setLocs(l); setLoading(false);
  }
  useEffect(() => {
    load();
    supabase.from("asset_settings").select("value").eq("key", "fiscal_year").maybeSingle().then(({ data }: { data: { value: string } | null }) => data && setF((p) => ({ ...p, fy: p.fy || data.value })));
  }, []);

  const groups = useMemo(() => {
    const roomId = locs.find((l) => l.name === room)?.id;
    const supply = new Set(cats.filter((c) => c.kind === "supply").map((c) => c.code)); // วัสดุไม่อยู่ในทะเบียนคุมครุภัณฑ์
    const m = new Map<string, Row[]>();
    for (const r of assets) {
      if (supply.has(r.category_code)) continue;
      if (room && r.location_id !== roomId) continue;
      if (catF && r.category_code !== catF) continue;
      if (stat !== "all" && (stat === "disposed") !== !!r.disposed_at) continue;
      if (q && !`${r.name} ${r.asset_code} ${r.spec ?? ""}`.toLowerCase().includes(q.toLowerCase())) continue;
      const k = [r.location_id, r.category_code, r.name, r.spec, r.model, r.brand, r.unit, r.price, r.acquired_date, r.doc_no, r.vendor_name, r.fund_type, r.acquire_method, r.useful_life, r.disposed_at, r.disposed_reason, r.disposed_doc].join("|");
      const l = m.get(k); if (l) l.push(r); else m.set(k, [r]);
    }
    return [...m.values()];
  }, [assets, cats, locs, room, catF, q, stat]);

  const setAdd = (k: keyof F, v: string) => { setF((p) => ({ ...p, [k]: v })); setChecked(false); setMsg(null); };
  const setEdit = (k: keyof F, v: string) => setEf((p) => ({ ...p, [k]: v }));

  function buildRows(): Row[] | string {
    if (!f.location || !f.category || !f.name.trim()) return "กรอกห้อง หมวด และชื่อรายการให้ครบ";
    if (f.category === "__new__" && !f.newType) return "เลือกประเภทของหมวดใหม่";
    const category = f.category === "__new__" ? `${f.newType}:${f.name.trim()}` : f.category;
    const base = { location: f.location, category, name: f.name.trim(), spec: f.spec, model: f.model, brand: f.brand, serial: "", price: f.price.replace(/,/g, ""), acquired: f.acquired, source: FUNDS[f.fund_type] ?? "", status: "", condition: "", note: f.note, fy: f.fy, unit: f.unit, doc_no: f.doc_no, vendor_name: f.vendor_name, vendor_address: f.vendor_address, vendor_phone: f.vendor_phone, fund_type: f.fund_type, acquire_method: f.acquire_method, useful_life: f.useful_life };
    const list = expandCodes(f.codes); const total = Math.max(Number(f.qty) || 1, list.length);
    const rows: Row[] = list.map((c) => ({ ...base, code: c, qty: "1" }));
    for (let left = total - list.length; left > 0; left -= 200) rows.push({ ...base, code: "", qty: String(Math.min(200, left)) });
    return rows;
  }
  async function check() {
    const rows = buildRows(); if (typeof rows === "string") return setMsg({ ok: false, lines: [rows] });
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("import_assets", { p_rows: rows, p_dry: true });
    if (error?.message?.startsWith("DRY_RUN:")) {
      const res = JSON.parse(error.message.slice(8)) as { ok: boolean; msg: string }[];
      const bad = res.filter((r) => !r.ok);
      setMsg({ ok: !bad.length, lines: bad.length ? bad.map((b) => b.msg) : res.map((r) => r.msg) }); setChecked(!bad.length);
    } else setMsg({ ok: false, lines: [error?.message ?? "ตรวจสอบไม่สำเร็จ (ยังไม่ได้รัน register_fields.sql?)"] });
    setBusy(false);
  }
  async function save() {
    const rows = buildRows(); if (typeof rows === "string") return setMsg({ ok: false, lines: [rows] });
    setBusy(true); const lines: string[] = []; let ok = true;
    const { data: t0 } = await supabase.rpc("server_now");
    for (let i = 0; i < rows.length; i += 200) {
      const { data, error } = await supabase.rpc("import_assets", { p_rows: rows.slice(i, i + 200), p_dry: false });
      if (error) { lines.push(error.message); ok = false; break; }
      (data as { ok: boolean; msg: string }[]).forEach((r) => { lines.push(r.msg); if (!r.ok) ok = false; });
    }
    if (t0) await supabase.rpc("tag_source", { p_label: "เพิ่มผ่านหน้าทะเบียนคุม", p_since: t0 });
    setMsg({ ok, lines: ok ? ["บันทึกแล้ว", ...lines] : lines }); setBusy(false); setChecked(false);
    if (ok) { setF({ ...EMPTY, location: f.location, category: f.category, fy: f.fy, vendor_name: f.vendor_name, vendor_address: f.vendor_address, vendor_phone: f.vendor_phone, fund_type: f.fund_type, acquire_method: f.acquire_method, acquired: f.acquired }); load(); }
  }
  function openEdit(g: Row[]) {
    const a = g[0];
    setEf({ ...EMPTY, name: a.name ?? "", spec: a.spec ?? "", model: a.model ?? "", brand: a.brand ?? "", unit: a.unit ?? "", price: a.price != null ? String(a.price) : "", acquired: (a.acquired_date ?? "").slice(0, 10), doc_no: a.doc_no ?? "", vendor_name: a.vendor_name ?? "", vendor_address: a.vendor_address ?? "", vendor_phone: a.vendor_phone ?? "", fund_type: a.fund_type ?? "", acquire_method: a.acquire_method ?? "", useful_life: a.useful_life != null ? String(a.useful_life) : "", note: a.note ?? "" });
    setEditIds(g.map((r) => String(r.id))); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function saveDispose() {
    if (!disp) return; setBusy(true);
    const { error } = await supabase.rpc("dispose_assets", { p_ids: disp.ids, p_date: disp.date || null, p_reason: disp.reason, p_doc: disp.doc });
    setBusy(false); if (error) return alert(error.message);
    setDisp(null); load();
  }
  async function restore(g: Row[]) {
    if (!confirm(`ยกเลิกการตัดจำหน่าย ${g.length} ชิ้น?`)) return;
    const { error } = await supabase.rpc("restore_assets", { p_ids: g.map((r) => String(r.id)) });
    if (error) return alert(error.message); load();
  }
  async function saveEdit() {
    if (!editIds) return; setBusy(true);
    const { name, spec, model, brand, unit, price, acquired, doc_no, vendor_name, vendor_address, vendor_phone, fund_type, acquire_method, useful_life, note } = ef;
    const { error } = await supabase.rpc("update_asset_register", { p_ids: editIds, p_data: { name, spec, model, brand, unit, price, acquired, doc_no, vendor_name, vendor_address, vendor_phone, fund_type, acquire_method, useful_life, note } });
    setBusy(false); if (error) return alert(error.message);
    setEditIds(null); load();
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          body * { visibility: hidden !important; }
          #register-sheets, #register-sheets * { visibility: visible !important; }
          #register-sheets { position: absolute; left: 0; top: 0; width: 100%; }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="no-print">
        <Link href="/assets" className="text-sm text-slate-500">← ระบบครุภัณฑ์</Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-bold text-slate-800">ทะเบียนคุมทรัพย์สิน</h1>
          <div className="flex overflow-hidden rounded-xl border border-slate-300 text-sm font-bold">
            <button onClick={() => setTab("view")} className={`px-3 py-1.5 ${tab === "view" ? "bg-blue-600 text-white" : "bg-white text-slate-600"}`}>ดู/พิมพ์</button>
            {canEdit && <button onClick={() => setTab("add")} className={`px-3 py-1.5 ${tab === "add" ? "bg-blue-600 text-white" : "bg-white text-slate-600"}`}>+ เพิ่มรายการ</button>}
          </div>
          {canEdit && <Link href="/assets/register-import" className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-sm font-bold text-blue-700">นำเข้าจากไฟล์ทะเบียนคุม</Link>}
          <Link href="/assets/summary" className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-600">รายงานสรุป</Link>
        </div>

        {tab === "add" && canEdit && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
            <Fields f={f} set={setAdd} mode="add" locs={locs} cats={cats} />
            {msg && <div className={`mt-3 rounded-xl p-3 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>
              {msg.ok && checked && <p className="mb-1 font-bold">ตรวจแล้ว ไม่พบปัญหา เลขที่ระบบจะออก (ยังไม่ได้บันทึกจริง):</p>}
              <ul className="max-h-48 space-y-0.5 overflow-auto font-mono">{msg.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
            </div>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={check} disabled={busy} className="rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">ตรวจสอบและดูเลขที่จะออก</button>
              <button onClick={save} disabled={busy || !checked} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "กำลังทำงาน..." : "บันทึก"}</button>
            </div>
          </div>
        )}

        {editIds && (
          <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4">
            <p className="mb-3 text-sm font-bold text-slate-800">แก้ไขข้อมูล {editIds.length} ชิ้น (ใช้กับทุกชิ้นในใบนี้)</p>
            <Fields f={ef} set={setEdit} mode="edit" locs={locs} cats={cats} />
            <div className="mt-3 flex gap-2">
              <button onClick={saveEdit} disabled={busy} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">บันทึกการแก้ไข</button>
              <button onClick={() => setEditIds(null)} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-600">ยกเลิก</button>
            </div>
          </div>
        )}

        {disp && (
          <div className="mt-4 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm">
            <p className="mb-3 font-bold text-slate-800">ตัดจำหน่าย {disp.ids.length} ชิ้น</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Lab t="วันที่ตัดจำหน่าย"><input type="date" className={inputCls} value={disp.date} onChange={(e) => setDisp({ ...disp, date: e.target.value })} /></Lab>
              <Lab t="เหตุผล"><input className={inputCls} placeholder="เช่น ชำรุดใช้การไม่ได้ / สูญหาย" value={disp.reason} onChange={(e) => setDisp({ ...disp, reason: e.target.value })} /></Lab>
              <Lab t="ที่เอกสาร"><input className={inputCls} value={disp.doc} onChange={(e) => setDisp({ ...disp, doc: e.target.value })} /></Lab>
            </div>
            <div className="mt-3 flex gap-2">
              <button onClick={saveDispose} disabled={busy} className="rounded-xl bg-rose-600 px-4 py-2.5 font-bold text-white disabled:opacity-50">ยืนยันตัดจำหน่าย</button>
              <button onClick={() => setDisp(null)} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-bold text-slate-600">ยกเลิก</button>
            </div>
          </div>
        )}

        {tab === "view" && (
          <div className="mt-4 flex flex-wrap items-end gap-2 text-sm">
            <select className={`${inputCls} !w-auto`} value={room} onChange={(e) => setRoom(e.target.value)}><option value="">ทุกห้อง</option>{locs.map((l) => <option key={l.id}>{l.name}</option>)}</select>
            <select className={`${inputCls} !w-auto`} value={stat} onChange={(e) => setStat(e.target.value as "active" | "disposed" | "all")}><option value="active">ที่ใช้งานอยู่</option><option value="disposed">ตัดจำหน่ายแล้ว</option><option value="all">ทั้งหมด</option></select>
            <select className={`${inputCls} !w-auto`} value={catF} onChange={(e) => setCatF(e.target.value)}><option value="">ทุกหมวด</option>{cats.filter((c) => c.kind !== "supply").map((c) => <option key={c.code} value={c.code}>{c.code} {c.name ?? ""}</option>)}</select>
            <input className={`${inputCls} min-w-[160px] flex-1`} placeholder="ค้นหาชื่อ/รหัส" value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="text-xs font-bold text-slate-600">คำนวณค่าเสื่อม ณ วันที่ <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} className="ml-1 rounded-lg border border-slate-300 px-2 py-1 font-normal" /></label>
            <button onClick={() => window.print()} disabled={!groups.length} className="rounded-xl bg-slate-800 px-4 py-2 font-bold text-white disabled:opacity-50">พิมพ์ {groups.length} ใบ (A4 แนวนอน)</button>
          </div>
        )}
      </div>

      {tab === "view" && (
        <div id="register-sheets" className="mt-4">
          {loading && <p className="text-sm text-slate-400">กำลังโหลด...</p>}
          {!loading && !groups.length && <p className="text-sm text-slate-400">ไม่พบรายการ</p>}
          {groups.map((g, i) => (
            <div key={i} className="relative rounded-2xl border border-slate-200 bg-white print:border-0">
              {canEdit && (
                <div className="no-print absolute right-3 top-3 flex gap-1.5">
                  <button onClick={() => openEdit(g)} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-600">แก้ไข</button>
                  {g[0].disposed_at
                    ? <button onClick={() => restore(g)} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-600">ยกเลิกตัดจำหน่าย</button>
                    : <button onClick={() => { setDisp({ ids: g.map((r) => String(r.id)), date: new Date().toISOString().slice(0, 10), reason: "", doc: "" }); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="rounded-lg border border-rose-300 bg-white px-2 py-1 text-xs font-bold text-rose-600">ตัดจำหน่าย</button>}
                </div>
              )}
              <Card g={g} cats={cats} locs={locs} asOf={new Date(asOf)} />
              <p className="no-print px-3 pb-2 text-[11px] text-slate-400">
                เพิ่มโดย {[...new Set(g.map((r) => (r.created_by_email ? String(r.created_by_email).split("@")[0] : "")).filter(Boolean))].join(", ") || "ไม่ทราบ"}
                {" · "}ที่มา {[...new Set(g.map((r) => r.source_label).filter(Boolean))].join(", ") || "ไม่ระบุ"}
                {g[0].created_at ? ` · ${new Date(g[0].created_at).toLocaleDateString("th-TH")}` : ""}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}