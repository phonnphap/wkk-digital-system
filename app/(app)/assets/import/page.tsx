"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { supabase, useAssetRole, STATUSES, CONDITIONS } from "@/lib/assets";

const COLS: Record<string, string> = { "รหัสเดิม": "code", "ชื่อครุภัณฑ์": "name", "รหัสหมวด": "category", "ห้อง/สถานที่": "location", "ยี่ห้อ": "brand", "รุ่น": "model", "เลขเครื่อง": "serial", "ราคา": "price", "วันที่ได้มา": "acquired", "แหล่งที่มา": "source", "จำนวน": "qty", "ปีงบ(2หลัก)": "fy", "สถานะ": "status", "สภาพ": "condition" };
const rev = (o: Record<string, { text: string } | string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [typeof v === "string" ? v : v.text, k]));
const STATUS_TH = rev(STATUSES); const COND_TH = rev(CONDITIONS);
const lbl = (v: unknown) => (typeof v === "string" ? v : (v as { text: string }).text);
const BLANK: Record<string, string> = Object.fromEntries([...Object.values(COLS), "note", "src"].map((k) => [k, ""]));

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

type Res = { row_no: number; ok: boolean; msg: string };
type Prev = { row_no: number; ok: boolean; msg: string; first?: string; last?: string; qty?: number };

export default function ImportPage() {
  const role = useAssetRole();
  const [files, setFiles] = useState<string[]>([]); const [fyDef, setFyDef] = useState("");
  useEffect(() => { supabase.from("asset_settings").select("value").eq("key", "fiscal_year").maybeSingle().then(({ data }: { data: { value: string } | null }) => data && setFyDef(data.value)); }, []);
  const [rows, setRows] = useState<Record<string, string>[]>([]); const [res, setRes] = useState<Res[]>([]); const [busy, setBusy] = useState(false);
  const [failIdx, setFailIdx] = useState<number[]>([]);
  const [prev, setPrev] = useState<Prev[] | null>(null); const [checking, setChecking] = useState(false); const [prevErr, setPrevErr] = useState("");

  const setCell = (i: number, k: string, v: string) => { setPrev(null); setRows((p) => p.map((r, j) => (j === i ? { ...r, [k]: v } : r))); };
  const delRow = (i: number) => { setPrev(null); setRows((p) => p.filter((_, j) => j !== i)); };
  const addRow = () => { setPrev(null); setRows((p) => [...p, { ...BLANK, fy: fyDef, qty: "1", location: p[p.length - 1]?.location ?? "" }]); };

  function template() {
    const ws = XLSX.utils.aoa_to_sheet([Object.keys(COLS), ["", "โต๊ะนักเรียน", "02-01", "ป.1/1", "", "", "", "850", "2024-05-20", "เงินอุดหนุน", "15", "", "ใช้งานอยู่", "ดี"]]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "นำเข้า"); XLSX.writeFile(wb, "แม่แบบนำเข้าครุภัณฑ์.xlsx");
  }
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return; setRes([]); setFailIdx([]); setFiles([]); setPrev(null);
    const wb = XLSX.read(await f.arrayBuffer()); const raw = XLSX.utils.sheet_to_json<Record<string, string>>(wb.Sheets[wb.SheetNames[0]], { raw: false, defval: "" });
    setRows(raw.map((r) => { const o: Record<string, string> = {}; for (const [th, k] of Object.entries(COLS)) o[k] = String(r[th] ?? "").trim(); o.status = STATUS_TH[o.status] ?? o.status; o.condition = COND_TH[o.condition] ?? o.condition; o.src = `นำเข้า Excel: ${f.name}`; return o; }).filter((o) => o.name));
  }
  // นำเข้าไฟล์เช็กลิสต์ประจำห้อง (เลือกได้หลายไฟล์): อ่านเฉพาะแถวที่เลือก "มี"
  async function onChecklists(e: React.ChangeEvent<HTMLInputElement>) {
    setRes([]); setFailIdx([]); setPrev(null); const all: Record<string, string>[] = []; const info: string[] = [];
    for (const f of Array.from(e.target.files ?? [])) {
      const ws = XLSX.read(await f.arrayBuffer()).Sheets["เช็กลิสต์"];
      if (!ws) { info.push(`${f.name}: ไม่ใช่ไฟล์เช็กลิสต์`); continue; }
      const a = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false, defval: "" });
      const room = String(a[3]?.[1] ?? "").trim(); let n = 0, bad = 0;
      for (const r of a.slice(7)) {
        const [, name, has, qty, codes, st, cond, note, typ, cat] = r.map((x) => String(x ?? "").trim());
        if (has !== "มี" || !name) continue;
        const category = cat || (typ ? `${typ.slice(0, 2)}:${name}` : "");
        if (!category) { bad++; continue; }
        const list = expandCodes(codes); const total = Math.max(Number(qty) || 0, list.length, 1);
        const yr = note.match(/(?<!\d)25(\d{2})(?!\d)/)?.[1]; // ถ้าหมายเหตุมีปี พ.ศ. เช่น 2566 ใช้ 66
        const base = { ...BLANK, src: `เช็กลิสต์: ${f.name}`, fy: yr ?? fyDef, name, category, location: room, status: STATUS_TH[st] ?? "", condition: COND_TH[cond] ?? "", note };
        list.forEach((c) => all.push({ ...base, code: c, qty: "1" }));
        if (total > list.length) all.push({ ...base, code: "", qty: String(total - list.length) });
        n += total;
      }
      info.push(`${room || f.name}: ${n} ชิ้น${bad ? ` (ข้าม ${bad} แถวที่ไม่ได้เลือกประเภท)` : ""}`);
    }
    setRows(all); setFiles(info);
  }
  // ตรวจสอบก่อน: ฟังก์ชันรันจริงแล้ว rollback ทั้งหมด ส่งผลกลับมาทาง error ที่ขึ้นต้นด้วย DRY_RUN:
  async function check() {
    setChecking(true); setPrevErr(""); setPrev(null);
    const { error } = await supabase.rpc("import_assets", { p_rows: rows, p_dry: true });
    if (error?.message?.startsWith("DRY_RUN:")) setPrev(JSON.parse(error.message.slice(8)) as Prev[]);
    else setPrevErr(error?.message ?? "ไม่ได้รับผลตรวจสอบ");
    setChecking(false);
  }
  async function run() {
    setBusy(true); const out: Res[] = []; const fails: number[] = [];
    // แบ่งเป็นช่วงตามไฟล์ที่มา เพื่อติดป้ายที่มาของแต่ละไฟล์ให้ถูก
    const runs: { s: number; e: number; label: string }[] = [];
    rows.forEach((r, i) => { const label = r.src || "นำเข้า (ไม่ระบุไฟล์)"; const last = runs[runs.length - 1]; if (last && last.label === label) last.e = i + 1; else runs.push({ s: i, e: i + 1, label }); });
    outer: for (const g of runs) {
      const { data: t0 } = await supabase.rpc("server_now"); // ถ้ายังไม่ได้รัน provenance.sql จะข้ามการติดป้าย
      for (let i = g.s; i < g.e; i += 200) {
        const { data, error } = await supabase.rpc("import_assets", { p_rows: rows.slice(i, Math.min(i + 200, g.e)), p_dry: false });
        if (error) {
          out.push({ row_no: i + 1, ok: false, msg: error.message });
          for (let j = i; j < rows.length; j++) fails.push(j);
          if (t0) await supabase.rpc("tag_source", { p_label: g.label, p_since: t0 });
          break outer;
        }
        // row_no จากฟังก์ชันนับจาก 1 ในแต่ละชุด
        (data as Res[]).forEach((r) => { out.push({ ...r, row_no: r.row_no + i }); if (!r.ok) fails.push(r.row_no - 1 + i); });
      }
      if (t0) await supabase.rpc("tag_source", { p_label: g.label, p_since: t0 });
    }
    setFailIdx(fails); setRes(out); setBusy(false);
  }
  if (role && role !== "admin" && role !== "manager") return <p className="p-6 text-sm text-slate-500">เฉพาะแอดมินและผู้ดูแลโครงการ</p>;
  const bad = res.filter((r) => !r.ok);

  const withCode = rows.filter((r) => r.code).length;
  const newCount = rows.filter((r) => !r.code).reduce((s, r) => s + (Number(r.qty) || 1), 0);
  const invalid = rows.some((r) => !r.name || !r.category || !r.location);
  const prevOf = (i: number) => prev?.find((p) => p.row_no === i + 1);
  const prevBad = prev ? prev.filter((p) => !p.ok).length : 0;
  const cell = "w-full rounded border border-slate-200 bg-white px-1.5 py-1";

  return (
    <div className={`mx-auto w-full px-4 py-6 ${rows.length ? "max-w-6xl" : "max-w-2xl"}`}>
      <Link href="/assets/admin" className="text-sm text-slate-500">← ภาพรวม</Link>
      <h1 className="mt-2 text-lg font-bold text-slate-800">นำเข้าครุภัณฑ์จาก Excel</h1>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-600">
        <li><button onClick={template} className="font-semibold text-blue-600">ดาวน์โหลดแม่แบบ</button> แล้วกรอกข้อมูล</li>
        <li>ชื่อห้องต้องตรงกับในระบบ เช่น ป.1/1 และรหัสหมวดต้องมีอยู่แล้ว (เพิ่มที่หน้าภาพรวม)</li>
        <li>ถ้ามี “รหัสเดิม” ระบบใช้รหัสนั้น ถ้าเว้นว่างระบบสร้างรหัสใหม่ให้ (ใส่ “จำนวน” ได้ เช่น 15 ชุดที่ยังไม่มีเลข) รับเลขเดิมหลายรูปแบบ เช่น ขข 010564/69</li>
        <li>วันที่ใช้รูปแบบ 2024-05-20 (ปี ค.ศ.-เดือน-วัน) สถานะ/สภาพเว้นว่างได้</li>
      </ol>
      <input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} className="mt-4 block text-sm" />
      <div className="mt-4 rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sm">
        <p className="font-bold text-slate-700">หรือ นำเข้าไฟล์เช็กลิสต์ประจำห้อง (เลือกได้หลายไฟล์พร้อมกัน)</p>
        <p className="text-xs text-slate-500">นำเข้าเฉพาะแถวที่เลือก “มี” — ห้ามนำเข้าไฟล์ห้องเดิมซ้ำ เพราะรายการที่ไม่มีเลขจะถูกสร้างซ้ำ</p>
        <label className="mt-2 block text-xs font-bold text-slate-600">ปีท้ายเลขที่ระบบออกให้ (เช่น 69 = ย้อนหลัง, 70 = ได้มาใหม่) <input inputMode="numeric" maxLength={2} value={fyDef} onChange={(e) => setFyDef(e.target.value.replace(/\D/g, ""))} className="ml-1 w-16 rounded-lg border border-slate-300 px-2 py-1" /></label>
        <input type="file" multiple accept=".xlsx" onChange={onChecklists} className="mt-2 block text-sm" />
        {files.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs text-slate-600">{files.map((f) => <li key={f}>{f}</li>)}</ul>}
      </div>

      {rows.length > 0 && !res.length && (
        <div className="mt-4">
          <p className="text-sm font-bold">พบ {rows.length} แถว · รวม {withCode + newCount} ชิ้น (มีเลขเดิม {withCode} · ออกเลขใหม่ {newCount})</p>
          <p className="text-xs text-slate-500">ตรวจและแก้ในตารางได้ก่อนยืนยัน ช่องรหัสว่าง = ระบบออกเลขใหม่ให้ตามจำนวนและปีท้ายเลข เลขที่ออกจริงจะเห็นหลังนำเข้า</p>
          <div className="mt-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full min-w-[1120px] text-xs">
              <thead className="bg-slate-50 text-left text-slate-500">
                <tr>{["#", "รหัสเดิม", "ชื่อครุภัณฑ์", "หมวด", "ห้อง", "จำนวน", "ปี", "สถานะ", "สภาพ", "เลขที่จะออก", ""].map((h) => <th key={h} className="px-2 py-2 font-bold">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const miss = !r.name || !r.category || !r.location || prevOf(i)?.ok === false;
                  return (
                    <tr key={i} className={miss ? "bg-rose-50" : i % 2 ? "bg-slate-50" : ""}>
                      <td className="px-2 py-1 text-slate-400">{i + 1}</td>
                      <td className="w-40 px-1 py-1"><input value={r.code} onChange={(e) => setCell(i, "code", e.target.value)} className={`${cell} font-mono`} />{!r.code && <span className="text-[10px] text-sky-600">ออกเลขใหม่ ×{Number(r.qty) || 1}</span>}</td>
                      <td className="px-1 py-1"><input value={r.name} onChange={(e) => setCell(i, "name", e.target.value)} className={cell} /></td>
                      <td className="w-24 px-1 py-1"><input value={r.category} onChange={(e) => setCell(i, "category", e.target.value)} className={cell} /></td>
                      <td className="w-24 px-1 py-1"><input value={r.location} onChange={(e) => setCell(i, "location", e.target.value)} className={cell} /></td>
                      <td className="w-16 px-1 py-1"><input type="number" min={1} disabled={!!r.code} value={r.qty} onChange={(e) => setCell(i, "qty", e.target.value)} className={`${cell} disabled:bg-slate-100`} /></td>
                      <td className="w-14 px-1 py-1"><input value={r.fy} maxLength={2} onChange={(e) => setCell(i, "fy", e.target.value.replace(/\D/g, ""))} className={cell} /></td>
                      <td className="w-28 px-1 py-1"><select value={r.status} onChange={(e) => setCell(i, "status", e.target.value)} className={cell}><option value="">-</option>{Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{lbl(v)}</option>)}</select></td>
                      <td className="w-28 px-1 py-1"><select value={r.condition} onChange={(e) => setCell(i, "condition", e.target.value)} className={cell}><option value="">-</option>{Object.entries(CONDITIONS).map(([k, v]) => <option key={k} value={k}>{lbl(v)}</option>)}</select></td>
                      <td className="w-48 px-2 py-1 font-mono text-[11px]">{(() => { const p = prevOf(i); if (!p) return <span className="text-slate-300">-</span>; if (!p.ok) return <span className="font-sans font-bold text-rose-600">{p.msg}</span>; return <span className="text-emerald-700">{(p.qty ?? 1) > 1 ? `${p.first} ถึง ${p.last} (${p.qty})` : p.last}</span>; })()}</td>
                      <td className="px-2 py-1"><button onClick={() => delRow(i)} className="font-bold text-rose-500">ลบ</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {prevErr && <p className="mt-2 text-xs font-bold text-rose-600">ตรวจสอบไม่สำเร็จ: {prevErr}</p>}
          {prev && <p className={`mt-2 text-xs font-bold ${prevBad ? "text-rose-600" : "text-emerald-700"}`}>{prevBad ? `ตรวจแล้ว พบ ${prevBad} แถวที่นำเข้าไม่ได้ (สีแดง) แก้แล้วกดตรวจสอบอีกครั้ง` : "ตรวจแล้ว ไม่พบปัญหา เลขที่ระบบจะออกอยู่ในคอลัมน์ขวา (ยังไม่ได้บันทึกจริง)"}</p>}
          {invalid && <p className="mt-2 text-xs font-bold text-rose-600">มีแถวสีแดงที่ยังไม่ใส่ชื่อ หมวด หรือห้อง</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={check} disabled={checking || invalid} className="rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{checking ? "กำลังตรวจสอบ..." : "ตรวจสอบและดูเลขที่จะออก"}</button>
            <button onClick={run} disabled={busy || invalid || !prev || prevBad > 0} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "กำลังนำเข้า..." : `ยืนยันนำเข้า ${withCode + newCount} ชิ้น`}</button>
            <button onClick={addRow} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-600">+ เพิ่มแถว</button>
            <button onClick={() => { setRows([]); setFiles([]); }} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-600">ล้างทั้งหมด</button>
          </div>
        </div>
      )}

      {res.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-bold text-emerald-700">สำเร็จ {res.length - bad.length} แถว</p>
          <details className="mt-1 text-xs text-slate-600">
            <summary className="cursor-pointer font-bold">ดูรายการที่นำเข้าสำเร็จ</summary>
            <ul className="mt-1 max-h-64 space-y-0.5 overflow-auto">
              {res.filter((r) => r.ok).map((r) => <li key={r.row_no}>{rows[r.row_no - 1]?.name} <span className="font-mono text-slate-500">{rows[r.row_no - 1]?.code || ""} {r.msg}</span></li>)}
            </ul>
          </details>
          {bad.length > 0 && (
            <>
              <p className="mt-2 text-sm font-bold text-rose-600">ไม่สำเร็จ {bad.length} แถว</p>
              <ul className="mt-1 space-y-1 text-sm">{bad.map((b) => <li key={b.row_no} className="rounded-lg bg-rose-50 px-3 py-1.5">แถวที่ {b.row_no}: {b.msg}</li>)}</ul>
              <button onClick={() => { setRows(rows.filter((_, i) => failIdx.includes(i))); setRes([]); setFailIdx([]); }} className="mt-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white">แก้เฉพาะแถวที่ไม่สำเร็จ</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}