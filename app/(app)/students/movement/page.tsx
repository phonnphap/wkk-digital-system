// app/students/movement/page.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Home, ArrowLeft, FileSpreadsheet, Undo2 } from "lucide-react";
import { getDisplayPrefix } from "@/lib/student-prefix";
import { loadRooms, Room } from "@/lib/rooms";
import { useIsAdmin } from "@/lib/roles";

const supabase = createClient();

// ★ แก้ path ให้ตรงกับระบบจริง
const DASHBOARD_PATH = "/dashboard";
const ROSTER_PATH = "/students/roster";

type Row = {
  id: string;
  classroom_id: string;
  seat_number: number | null;
  student_code: string | null;
  prefix: string | null;
  first_name: string;
  last_name: string;
  gender: string | null;
  birth_date: string | null;
  moved_out_at: string | null;
  moved_out_by_name: string | null;
  moved_in_at?: string | null;
};

type Event = { key: string; kind: "in" | "out"; date: string; student: Row };

const TH_MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const pad = (n: number) => String(n).padStart(2, "0");

function fmtThai(d: string) {
  const [y, m, dd] = d.split("T")[0].split("-").map(Number);
  return `${dd} ${TH_MONTHS_SHORT[m - 1]} ${y + 543}`;
}
function todayISO() {
  const n = new Date();
  return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
}
// วันเริ่มปีการศึกษาไทย (1 พ.ค.)
function academicYearStartISO() {
  const n = new Date();
  return `${n.getMonth() + 1 >= 5 ? n.getFullYear() : n.getFullYear() - 1}-05-01`;
}

export default function MovementPage() {
  const router = useRouter();
  const isAdmin = useIsAdmin();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [noMovedInCol, setNoMovedInCol] = useState(false);

  const [from, setFrom] = useState(academicYearStartISO());
  const [to, setTo] = useState(todayISO());
  const [kind, setKind] = useState<"all" | "out" | "in">("all");
  const [roomId, setRoomId] = useState("");

  const COLS_BASE =
    "id, classroom_id, seat_number, student_code, prefix, first_name, last_name, gender, birth_date, moved_out_at, moved_out_by_name";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setNoMovedInCol(false);

    const { rooms: rl, error: rErr } = await loadRooms(supabase);
    if (rErr) { setError("โหลดห้องเรียนไม่สำเร็จ: " + rErr); setLoading(false); return; }
    setRooms(rl);

    const evs: Event[] = [];

    if (kind !== "in") {
      const { data, error: e } = await supabase
        .from("students")
        .select(COLS_BASE)
        .not("moved_out_at", "is", null)
        .gte("moved_out_at", from)
        .lte("moved_out_at", to)
        .limit(1000);
      if (e) { setError("โหลดรายการย้ายออกไม่สำเร็จ: " + e.message); setLoading(false); return; }
      ((data ?? []) as Row[]).forEach((s) => evs.push({ key: `out-${s.id}`, kind: "out", date: s.moved_out_at!, student: s }));
    }

    if (kind !== "out") {
      const { data, error: e } = await supabase
        .from("students")
        .select(`${COLS_BASE}, moved_in_at`)
        .not("moved_in_at", "is", null)
        .gte("moved_in_at", from)
        .lte("moved_in_at", to)
        .limit(1000);
      if (e) setNoMovedInCol(true); // ยังไม่ได้ ALTER TABLE เพิ่ม moved_in_at
      else ((data ?? []) as Row[]).forEach((s) => evs.push({ key: `in-${s.id}`, kind: "in", date: s.moved_in_at!, student: s }));
    }

    evs.sort((a, b) => b.date.localeCompare(a.date));
    setEvents(evs);
    setLoading(false);
  }, [from, to, kind]);

  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);

  const roomOf = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const shown = useMemo(
    () => (roomId ? events.filter((e) => e.student.classroom_id === roomId) : events),
    [events, roomId]
  );
  const outCount = shown.filter((e) => e.kind === "out").length;
  const inCount = shown.filter((e) => e.kind === "in").length;

  const nameOf = (s: Row) => `${getDisplayPrefix(s.gender, s.birth_date, s.prefix) ?? ""}${s.first_name} ${s.last_name}`;

  async function restore(s: Row) {
    if (!confirm(`ย้าย ${nameOf(s)} กลับเข้าห้องเรียน?`)) return;
    const { data, error: e } = await supabase
      .from("students")
      .update({ moved_out_at: null, moved_out_by: null, moved_out_by_name: null })
      .eq("id", s.id)
      .select("id");
    if (e || !data || data.length === 0) {
      alert("ย้ายกลับไม่สำเร็จ: " + (e?.message ?? "ตรวจสอบสิทธิ์ (RLS UPDATE) ของตาราง students"));
      return;
    }
    load();
  }

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const aoa = [
      ["วันที่", "ประเภท", "เลขที่", "รหัสนักเรียน", "ชื่อ - สกุล", "ห้อง", "บันทึกโดย"],
      ...shown.map((e) => [
        fmtThai(e.date),
        e.kind === "out" ? "ย้ายออก" : "ย้ายเข้า",
        e.student.seat_number ?? "",
        e.student.student_code ?? "",
        nameOf(e.student),
        roomOf.get(e.student.classroom_id)?.fullName ?? "",
        e.kind === "out" ? e.student.moved_out_by_name ?? "" : "",
      ]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [{ wch: 14 }, { wch: 9 }, { wch: 7 }, { wch: 14 }, { wch: 30 }, { wch: 24 }, { wch: 24 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ย้ายเข้า-ออก");
    XLSX.writeFile(wb, `รายงานย้ายเข้า-ออก_${from}_${to}.xlsx`);
  }

  if (isAdmin === null) {
    return <div className="grid min-h-screen place-items-center text-sm text-slate-400">กำลังตรวจสอบสิทธิ์...</div>;
  }
  if (!isAdmin) {
    return (
      <div className="grid min-h-screen place-items-center px-4">
        <div className="rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-100">
          <p className="text-base font-bold text-slate-700">หน้านี้สำหรับแอดมินเท่านั้น</p>
          <button onClick={() => router.push(DASHBOARD_PATH)} className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">กลับแดชบอร์ด</button>
        </div>
      </div>
    );
  }

  const inputCls = "rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100";

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-sky-50 via-white to-violet-50">
      <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <button onClick={() => router.push(DASHBOARD_PATH)} className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:text-indigo-600 hover:shadow-md"><Home className="h-4 w-4" /></button>
          <button onClick={() => router.push(ROSTER_PATH)} className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:text-indigo-600 hover:shadow-md"><ArrowLeft className="h-4 w-4" /></button>
        </div>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-500">ระบบดูแลนักเรียน · แอดมิน</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-800 sm:text-3xl">รายงานย้ายเข้า-ออก</h1>
          </div>
          <button onClick={exportExcel} disabled={shown.length === 0} className="flex items-center gap-1.5 rounded-2xl border-2 border-emerald-200 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700 shadow-sm transition hover:bg-emerald-50 disabled:opacity-40">
            <FileSpreadsheet className="h-4 w-4" /> ส่งออก Excel
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div><label className="mb-1 block text-xs font-medium text-slate-500">ตั้งแต่วันที่</label><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} /></div>
          <div><label className="mb-1 block text-xs font-medium text-slate-500">ถึงวันที่</label><input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} /></div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">ประเภท</label>
            <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={inputCls}>
              <option value="all">ย้ายเข้า + ย้ายออก</option>
              <option value="out">ย้ายออก</option>
              <option value="in">ย้ายเข้า</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">ห้อง</label>
            <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className={inputCls}>
              <option value="">ทุกห้อง</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.fullName}</option>)}
            </select>
          </div>
          <div className="ml-auto flex gap-2 text-xs font-semibold">
            <span className="rounded-full bg-rose-50 px-3 py-1.5 text-rose-600">ย้ายออก {outCount} คน</span>
            <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-600">ย้ายเข้า {inCount} คน</span>
          </div>
        </div>

        {error && <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-600">⚠️ {error}</div>}
        {noMovedInCol && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-700">
            ยังไม่มีคอลัมน์ moved_in_at ในตาราง students จึงแสดงเฉพาะรายการย้ายออก — รัน sql/roster_setup.sql ก่อน
          </div>
        )}

        <div className="mt-4 overflow-x-auto rounded-3xl bg-white shadow-sm ring-1 ring-slate-100">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">วันที่</th>
                <th className="px-3 py-3 text-left font-semibold">ประเภท</th>
                <th className="px-3 py-3 text-center font-semibold">เลขที่</th>
                <th className="px-3 py-3 text-left font-semibold">รหัส</th>
                <th className="px-3 py-3 text-left font-semibold">ชื่อ - สกุล</th>
                <th className="px-3 py-3 text-left font-semibold">ห้อง</th>
                <th className="px-3 py-3 text-left font-semibold">บันทึกโดย</th>
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="py-12 text-center text-slate-400">กำลังโหลด...</td></tr>
              ) : shown.length === 0 ? (
                <tr><td colSpan={8} className="py-12 text-center text-slate-400">ไม่พบรายการในช่วงที่เลือก</td></tr>
              ) : (
                shown.map((e) => (
                  <tr key={e.key} className="border-t border-slate-100 hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{fmtThai(e.date)}</td>
                    <td className="px-3 py-2.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${e.kind === "out" ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"}`}>
                        {e.kind === "out" ? "ย้ายออก" : "ย้ายเข้า"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center text-slate-500">{e.student.seat_number ?? "-"}</td>
                    <td className="px-3 py-2.5 text-slate-500">{e.student.student_code ?? "-"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-800">{nameOf(e.student)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">{roomOf.get(e.student.classroom_id)?.fullName ?? "-"}</td>
                    <td className="px-3 py-2.5 text-slate-500">{e.kind === "out" ? e.student.moved_out_by_name ?? "-" : "-"}</td>
                    <td className="px-3 py-2.5 text-right">
                      {e.kind === "out" && e.student.moved_out_at && (
                        <button onClick={() => restore(e.student)} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50">
                          <Undo2 className="h-3.5 w-3.5" /> ย้ายกลับ
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-400">แสดงสูงสุด 1,000 รายการต่อประเภท — ถ้าช่วงวันที่กว้างมากให้แบ่งดูเป็นช่วง</p>
      </div>
    </div>
  );
}