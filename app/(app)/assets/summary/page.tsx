"use client";
// วางที่ app/(app)/assets/summary/page.tsx  (ต้องรัน register_fields.sql + improvements.sql ก่อน)
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase, inputCls } from "@/lib/assets";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const THRESHOLD = 5000; // ให้ตรงกับหน้า register
const TYPES: Record<string, string> = { "01": "สำนักงาน", "02": "การศึกษา", "03": "ยานพาหนะและขนส่ง", "04": "การเกษตร", "05": "ก่อสร้าง", "06": "ไฟฟ้าและวิทยุ", "07": "โฆษณาและเผยแพร่", "08": "วิทยาศาสตร์และการแพทย์", "09": "งานบ้านงานครัว", "10": "กีฬา", "11": "สำรวจ", "12": "ดนตรีและนาฏศิลป์", "13": "คอมพิวเตอร์", "14": "สนาม" };
const money = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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
function accumulated(price: number, life: number | null, acquired: string | null, asOf: Date) {
  if (!life || !acquired || price < THRESHOLD) return 0;
  const base = price - 1, a = new Date(acquired);
  const months = Math.max(0, (asOf.getFullYear() - a.getFullYear()) * 12 + asOf.getMonth() - a.getMonth() - (asOf.getDate() < a.getDate() ? 1 : 0));
  return Math.min(base, (base / life) * (months / 12));
}

export default function SummaryPage() {
  const [assets, setAssets] = useState<Row[]>([]); const [locs, setLocs] = useState<Row[]>([]); const [cats, setCats] = useState<Row[]>([]); const [loading, setLoading] = useState(true);
  const [by, setBy] = useState<"type" | "room">("type");
  const [asOf, setAsOf] = useState(new Date().toISOString().slice(0, 10));

  useEffect(() => { Promise.all([fetchAll("assets", "asset_code"), fetchAll("asset_locations", "name"), fetchAll("asset_categories", "code")]).then(([a, l, c]) => { setAssets(a); setLocs(l); setCats(c); setLoading(false); }); }, []);

  const { lines, total, disposed } = useMemo(() => {
    const d = new Date(asOf); const m = new Map<string, { label: string; n: number; below: number; cost: number; accum: number }>();
    let disposedN = 0; const supply = new Set(cats.filter((c) => c.kind === "supply").map((c) => c.code));
    for (const r of assets) {
      if (supply.has(r.category_code)) continue; // วัสดุไม่รวมในรายงานครุภัณฑ์
      if (r.disposed_at) { disposedN++; continue; }
      const key = by === "type" ? String(cats.find((c) => c.code === r.category_code)?.group_code ?? r.category_code ?? "").slice(0, 2) : String(r.location_id);
      const label = by === "type" ? `${key} ครุภัณฑ์${TYPES[key] ?? ""}` : locs.find((l) => l.id === r.location_id)?.name ?? "-";
      const price = Number(r.price) || 0;
      const e = m.get(key) ?? { label, n: 0, below: 0, cost: 0, accum: 0 };
      e.n++; if (price < THRESHOLD) e.below++; e.cost += price; e.accum += accumulated(price, r.useful_life ? Number(r.useful_life) : null, r.acquired_date, d);
      m.set(key, e);
    }
    const lines = [...m.entries()].sort((a, b) => a[1].label.localeCompare(b[1].label, "th", { numeric: true })).map(([, v]) => v);
    const total = lines.reduce((s, l) => ({ n: s.n + l.n, below: s.below + l.below, cost: s.cost + l.cost, accum: s.accum + l.accum }), { n: 0, below: 0, cost: 0, accum: 0 });
    return { lines, total, disposed: disposedN };
  }, [assets, locs, cats, by, asOf]);

  function csv() {
    const head = [by === "type" ? "ประเภท" : "ห้อง", "จำนวน(ชิ้น)", "ต่ำกว่าเกณฑ์(ชิ้น)", "มูลค่ารวม", "ค่าเสื่อมสะสม", "มูลค่าสุทธิ"];
    const body = lines.map((l) => [l.label, l.n, l.below, l.cost.toFixed(2), l.accum.toFixed(2), (l.cost - l.accum).toFixed(2)]);
    body.push(["รวม", total.n, total.below, total.cost.toFixed(2), total.accum.toFixed(2), (total.cost - total.accum).toFixed(2)]);
    const text = "\ufeff" + [head, ...body].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })); a.download = `สรุปครุภัณฑ์_${asOf}.csv`; a.click();
  }

  const th = "border border-slate-300 bg-slate-50 px-2 py-2 text-center font-bold";
  const td = "border border-slate-300 px-2 py-1.5 text-right";
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <style>{`@media print { @page { size: A4 portrait; margin: 12mm; } body * { visibility: hidden !important; } #summary, #summary * { visibility: visible !important; } #summary { position: absolute; left: 0; top: 0; width: 100%; } .no-print { display: none !important; } }`}</style>
      <div className="no-print">
        <Link href="/assets" className="text-sm text-slate-500">← ระบบครุภัณฑ์</Link>
        <h1 className="mt-2 text-lg font-bold text-slate-800">รายงานสรุปครุภัณฑ์ประจำปี</h1>
        <div className="mt-3 flex flex-wrap items-end gap-2 text-sm">
          <div className="flex overflow-hidden rounded-xl border border-slate-300 font-bold">
            <button onClick={() => setBy("type")} className={`px-3 py-1.5 ${by === "type" ? "bg-blue-600 text-white" : "bg-white text-slate-600"}`}>แยกตามประเภท</button>
            <button onClick={() => setBy("room")} className={`px-3 py-1.5 ${by === "room" ? "bg-blue-600 text-white" : "bg-white text-slate-600"}`}>แยกตามห้อง</button>
          </div>
          <label className="text-xs font-bold text-slate-600">ณ วันที่ <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} className={`${inputCls} ml-1 !w-auto font-normal`} /></label>
          <button onClick={() => window.print()} className="rounded-xl bg-slate-800 px-4 py-2 font-bold text-white">พิมพ์</button>
          <button onClick={csv} className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-bold text-slate-600">ดาวน์โหลด CSV</button>
        </div>
      </div>

      <div id="summary" className="mt-4 text-sm text-black">
        <p className="text-center font-bold">รายงานสรุปครุภัณฑ์ โรงเรียนวัดเขียนเขต</p>
        <p className="mb-2 text-center text-xs">ณ วันที่ {asOf.split("-").reverse().map((x, i) => (i === 2 ? +x + 543 : +x)).join("/")} · ไม่รวมที่ตัดจำหน่ายแล้ว {disposed} ชิ้น</p>
        {loading ? <p className="text-slate-400">กำลังโหลด...</p> : (
          <table className="w-full border-collapse text-xs">
            <thead><tr>{[by === "type" ? "ประเภท" : "ห้อง", "จำนวน (ชิ้น)", "ต่ำกว่าเกณฑ์ (ชิ้น)", "มูลค่ารวม", "ค่าเสื่อมสะสม", "มูลค่าสุทธิ"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.label}><td className="border border-slate-300 px-2 py-1.5">{l.label}</td><td className={td}>{l.n}</td><td className={td}>{l.below}</td><td className={td}>{money(l.cost)}</td><td className={td}>{money(l.accum)}</td><td className={td}>{money(l.cost - l.accum)}</td></tr>
              ))}
              <tr className="font-bold"><td className="border border-slate-300 bg-slate-50 px-2 py-1.5">รวม</td><td className={`${td} bg-slate-50`}>{total.n}</td><td className={`${td} bg-slate-50`}>{total.below}</td><td className={`${td} bg-slate-50`}>{money(total.cost)}</td><td className={`${td} bg-slate-50`}>{money(total.accum)}</td><td className={`${td} bg-slate-50`}>{money(total.cost - total.accum)}</td></tr>
            </tbody>
          </table>
        )}
        <p className="no-print mt-2 text-xs text-slate-500">ค่าเสื่อมคิดเส้นตรง ราคาซาก 1 บาท/หน่วย เฉพาะรายการที่ใส่อายุการใช้งานและราคาตั้งแต่ {THRESHOLD.toLocaleString()} บาท · รายการที่ยังไม่ใส่ราคาจะนับมูลค่าเป็น 0</p>
      </div>
    </div>
  );
}