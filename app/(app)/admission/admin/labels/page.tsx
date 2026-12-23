// 📁 วางที่: app/admission/admin/labels/page.tsx  [ใหม่]
"use client";
export const dynamic = "force-dynamic";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LEVELS, PROGRAMS, type Level, type Program } from "@/lib/admission-config";

const sb = createClient();

/** ป้ายเลขที่นั่งสอบสำหรับติดโต๊ะ — เปิดจากหน้าจัดการ: /admission/admin/labels?year=2570&level=m1 */
export default function SeatLabels() {
  const [year, setYear] = useState(new Date().getFullYear() + 544);
  const [level, setLevel] = useState<Level>("m1");
  const [room, setRoom] = useState("all");
  const [showName, setShowName] = useState(true);
  const [apps, setApps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("year")) setYear(Number(q.get("year")));
    if (q.get("level") && (q.get("level") as string) in LEVELS) setLevel(q.get("level") as Level);
  }, []);

  useEffect(() => {
    setLoading(true);
    sb.from("admission_applications")
      .select("exam_no,exam_room,exam_seat,prefix,first_name,last_name,program")
      .eq("academic_year", year).eq("level", level).not("exam_no", "is", null)
      .order("exam_room", { ascending: true, nullsFirst: false }).order("exam_seat", { ascending: true })
      .then(({ data }: any) => { setApps(data ?? []); setLoading(false); });
  }, [year, level]);

  const rooms = useMemo(() => Array.from(new Set(apps.map((a) => a.exam_room).filter(Boolean))).sort((a: any, b: any) => a - b), [apps]);
  const list = apps.filter((a) => room === "all" || String(a.exam_room) === room);

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white" style={{ fontFamily: "'Sarabun','IBM Plex Sans Thai',sans-serif" }}>
      <style>{`@media print{@page{size:A4;margin:8mm}.noprint{display:none!important}.grid-l{gap:0!important}}`}</style>
      <div className="noprint bg-white border-b border-slate-200 px-4 py-3 flex items-center gap-3 flex-wrap">
        <a href="/admission/admin" className="text-sm font-black text-slate-500">← กลับหน้าจัดการ</a>
        <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-24 border-2 border-slate-200 rounded-xl px-2 py-1.5 text-sm font-bold" />
        <select value={level} onChange={(e) => { setLevel(e.target.value as Level); setRoom("all"); }} className="border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold">
          {(Object.keys(LEVELS) as Level[]).map((l) => <option key={l} value={l}>{LEVELS[l].label}</option>)}</select>
        <select value={room} onChange={(e) => setRoom(e.target.value)} className="border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold">
          <option value="all">ทุกห้องสอบ</option>{rooms.map((r: any) => <option key={r} value={r}>ห้องสอบ {r}</option>)}</select>
        <label className="text-sm font-bold text-slate-600 flex items-center gap-1.5"><input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} /> แสดงชื่อบนป้าย</label>
        <button onClick={() => window.print()} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-black">🖨️ พิมพ์ป้าย ({list.length} ป้าย)</button>
      </div>

      {loading ? <p className="p-6 text-slate-400">กำลังโหลด...</p> : list.length === 0
        ? <p className="p-10 text-center text-slate-400">ยังไม่มีเลขที่นั่งสอบ — ไปที่หน้าจัดการ แท็บ “คะแนนสอบ/ผล” กด “ออกเลขที่นั่งสอบ” แล้วแท็บ “ห้องสอบ/ส่งออก/ป้าย” กด “จัดห้องสอบ”</p>
        : (
          <div className="grid-l grid grid-cols-2 gap-2 p-3 max-w-[210mm] mx-auto bg-white print:p-0">
            {list.map((a) => (
              <div key={a.exam_no} style={{ breakInside: "avoid", height: "34mm", border: "1.5px dashed #64748b", borderRadius: 6, padding: "3mm 5mm", display: "flex", flexDirection: "column", justifyContent: "center", textAlign: "center" }}>
                <div style={{ fontSize: 12, color: "#475569", fontWeight: 700 }}>{LEVELS[level].label} · {PROGRAMS[a.program as Program]}{a.exam_room ? ` · ห้องสอบ ${a.exam_room} ที่นั่ง ${a.exam_seat}` : ""}</div>
                <div style={{ fontSize: 40, fontWeight: 900, lineHeight: 1.1, letterSpacing: 1 }}>{a.exam_no}</div>
                {showName && <div style={{ fontSize: 15, fontWeight: 700 }}>{a.prefix}{a.first_name} {a.last_name}</div>}
              </div>
            ))}
          </div>
        )}
    </div>
  );
}
