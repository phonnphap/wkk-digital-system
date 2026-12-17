// app/students/roster/page.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Home, ArrowLeft, Printer, Plus, X, FileSpreadsheet, Save, Trash2, AlertTriangle, ArrowRightLeft,
} from "lucide-react";
import { getDisplayPrefix } from "@/lib/student-prefix";
import { fetchHolidayMap, isHoliday, HolidayMap } from "@/lib/holidays";
import { parseGrade } from "@/lib/meals/shared";
import { loadRooms, LEVEL_ORDER, LEVEL_LABEL, Room } from "@/lib/rooms";
import { useIsAdmin } from "@/lib/roles";

const supabase = createClient();

// ★ แก้ path ให้ตรงกับระบบจริง
const DASHBOARD_PATH = "/dashboard";
const STUDENTS_PATH = "/students";
const MOVEMENT_PATH = "/students/movement";
const SETTINGS_KEY = "roster-settings-v3";
// โลโก้โรงเรียน: ไฟล์ public/images1.jpg ของโปรเจกต์ (D:\WEB\school-app\public\images1.jpg) เรียกใช้ด้วย path /images1.jpg
const LOGO_SRC = "/images1.jpg";

/* ───────────────────────── types ───────────────────────── */

type Student = {
  id: string;
  classroom_id: string;
  seat_number: number | null;
  student_code: string | null;
  prefix: string | null;
  first_name: string;
  last_name: string;
  nick_name: string | null;
  birth_date: string | null;
  gender: string | null;
  guardian_name: string | null;
  guardian_relation: string | null;
  guardian_phone: string | null;
  address: string | null;
  moved_out_at: string | null;
};

const STUDENT_COLS =
  "id, classroom_id, seat_number, student_code, prefix, first_name, last_name, nick_name, birth_date, gender, guardian_name, guardian_relation, guardian_phone, address, moved_out_at";

type Scope = "room" | "grade" | "level" | "school";
type AttMode = "none" | "blank" | "data";
type AttStatus = "present" | "absent" | "leave" | "late";
type ColKey =
  | "student_code" | "nick_name" | "gender" | "birth_date" | "age"
  | "guardian_name" | "guardian_phone" | "address";
type CustomCol = { id: string; label: string; width: number };

const COLUMN_DEFS: { key: ColKey; label: string; width?: number; center?: boolean }[] = [
  { key: "student_code", label: "รหัสนักเรียน", width: 70, center: true },
  { key: "nick_name", label: "ชื่อเล่น", width: 60 },
  { key: "gender", label: "เพศ", width: 36, center: true },
  { key: "birth_date", label: "วันเกิด", width: 80 },
  { key: "age", label: "อายุ", width: 70, center: true },
  { key: "guardian_name", label: "ผู้ปกครอง" },
  { key: "guardian_phone", label: "เบอร์ติดต่อ", width: 90 },
  { key: "address", label: "ที่อยู่" },
];

const STATUS_SYMBOL: Record<AttStatus, string> = { present: "/", late: "ส", leave: "ล", absent: "ข" };

// ค่าที่บันทึกเป็นเทมเพลตได้ (ไม่รวมเดือน/ปีการศึกษา เพราะเปลี่ยนตามเวลา)
type Config = {
  scope: Scope;
  cols: ColKey[];
  customCols: CustomCol[];
  attMode: AttMode;
  skipWeekends: boolean;
  skipHolidays: boolean;
  showTeacher: boolean;
  showLogo: boolean;
  schoolName: string;
  title: string;
  orientation: "portrait" | "landscape";
  rowH: number;
  pageBreak: boolean;
  extraRows: number;
};

const DEFAULT_CONFIG: Config = {
  scope: "room",
  cols: ["nick_name"],
  customCols: [],
  attMode: "none",
  skipWeekends: true,
  skipHolidays: false, // false = คงคอลัมน์วันหยุดไว้ แล้วใส่ข้อความแนวตั้งรวมเป็นช่องเดียว
  showTeacher: true,
  showLogo: true,
  schoolName: "",
  title: "บัญชีรายชื่อนักเรียน",
  orientation: "portrait",
  rowH: 24,
  pageBreak: true,
  extraRows: 0,
};

type Template = { id: string; name: string; config: Partial<Config> };

/* ───────────────────────── helpers ───────────────────────── */

const TH_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];
const TH_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

const pad = (n: number) => String(n).padStart(2, "0");

function parseYMD(d: string): [number, number, number] | null {
  const [y, m, dd] = d.split("T")[0].split("-").map(Number);
  return y && m && dd ? [y, m, dd] : null;
}
function fmtThaiShort(d: string | null): string {
  if (!d) return "";
  const p = parseYMD(d);
  return p ? `${p[2]} ${TH_MONTHS_SHORT[p[1] - 1]} ${p[0] + 543}` : "";
}
function calcAge(d: string | null): string {
  if (!d) return "";
  const p = parseYMD(d);
  if (!p) return "";
  const now = new Date();
  let yrs = now.getFullYear() - p[0];
  let mos = now.getMonth() + 1 - p[1];
  if (now.getDate() < p[2]) mos--;
  if (mos < 0) { yrs--; mos += 12; }
  return yrs < 0 ? "" : `${yrs} ปี ${mos} ด.`;
}
function genderLabel(g: string | null) {
  return g === "male" ? "ชาย" : g === "female" ? "หญิง" : "";
}
function defaultAcademicYear() {
  const now = new Date();
  return String((now.getMonth() + 1 >= 5 ? now.getFullYear() : now.getFullYear() - 1) + 543);
}
function currentMonthValue() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}
function monthDays(ym: string): string[] {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return [];
  const last = new Date(y, m, 0).getDate();
  return Array.from({ length: last }, (_, i) => `${y}-${pad(m)}-${pad(i + 1)}`);
}
function nextMonthStart(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const e = new Date(y, m, 1);
  return `${e.getFullYear()}-${pad(e.getMonth() + 1)}-01`;
}
function dow(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}
const byName = (a: Student, b: Student) =>
  `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`, "th");

function sortStudents(a: Student, b: Student) {
  // ย้ายออกไปไว้ท้ายสุดเสมอ แล้วเรียงตามเลขที่ (ไม่มีเลขที่ไว้ท้าย) ตามด้วยรหัส
  const ma = a.moved_out_at ? 1 : 0;
  const mb = b.moved_out_at ? 1 : 0;
  if (ma !== mb) return ma - mb;
  const sa = a.seat_number ?? 9999;
  const sb = b.seat_number ?? 9999;
  if (sa !== sb) return sa - sb;
  return (a.student_code ?? "").localeCompare(b.student_code ?? "");
}

type SeatMode = "append" | "byName" | "gender";
// วางแผนเลขที่ใหม่ของห้อง → Map<studentId, เลขที่ใหม่> (เฉพาะคนที่เลขที่เปลี่ยน)
function planSeats(list: Student[], mode: SeatMode): Map<string, number> {
  const active = list.filter((s) => !s.moved_out_at);
  const plan = new Map<string, number>();
  if (mode === "append") {
    let next = Math.max(0, ...active.map((s) => s.seat_number ?? 0)) + 1;
    active.filter((s) => s.seat_number == null).sort(byName).forEach((s) => plan.set(s.id, next++));
    return plan;
  }
  const ordered =
    mode === "byName"
      ? [...active].sort(byName)
      : [
          ...active.filter((s) => s.gender === "male").sort(byName),
          ...active.filter((s) => s.gender === "female").sort(byName),
          ...active.filter((s) => s.gender !== "male" && s.gender !== "female").sort(byName),
        ];
  ordered.forEach((s, i) => { if (s.seat_number !== i + 1) plan.set(s.id, i + 1); });
  return plan;
}

type DayCol = { iso: string; kind: "normal" | "holiday" | "weekend"; label: string };
// กลุ่มคอลัมน์วัน: merged=true คือวันหยุดที่รวมเป็นช่องเดียว (วันหยุดติดกันชื่อเดียวกันรวมเป็นช่องเดียวกัน)
type Seg = { start: number; span: number; label: string; merged: boolean };
const WEEKDAY_SHORT = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

type Table = {
  dayStart: number;
  days: DayCol[];
  segOf: Seg[];
  head: string[];
  rows: string[][];
  widths: (number | undefined)[];
  center: boolean[];
  muted: boolean[];
  nameIdx: number;
};

/* ───────────────────────── page ───────────────────────── */

export default function RosterPage() {
  const router = useRouter();
  const isAdmin = useIsAdmin();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [myMain, setMyMain] = useState<Set<string>>(new Set()); // ห้องหลักที่ฉันเป็นครูประจำชั้น
  const [teachers, setTeachers] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [cfg, setCfg] = useState<Config>(DEFAULT_CONFIG);
  const patch = (p: Partial<Config>) => setCfg((c) => ({ ...c, ...p }));
  const [scopeValue, setScopeValue] = useState("");
  const [academicYear, setAcademicYear] = useState(defaultAcademicYear());
  const [attMonth, setAttMonth] = useState(currentMonthValue());
  const [newColLabel, setNewColLabel] = useState("");
  const [teacherOverride, setTeacherOverride] = useState(""); // ใช้เมื่อระบบไม่มีชื่อครูของห้องนั้น
  const [logoOk, setLogoOk] = useState(true);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [includeMoved, setIncludeMoved] = useState(false);
  const includeMovedEff = isAdmin === true && includeMoved;

  // เช็คชื่อ + วันหยุด
  const [attMap, setAttMap] = useState<Map<string, AttStatus>>(new Map());
  const [holidayMap, setHolidayMap] = useState<HolidayMap>(new Map());
  const [levelHols, setLevelHols] = useState<{ holiday_date: string; name: string; levels: string[] | null }[]>([]);

  // เทมเพลต
  const [templates, setTemplates] = useState<Template[]>([]);
  const [tplId, setTplId] = useState("");
  const [tplName, setTplName] = useState("");
  const [tplBusy, setTplBusy] = useState(false);

  // จัดเลขที่
  const [fixRoom, setFixRoom] = useState<Room | null>(null);
  const [fixMode, setFixMode] = useState<SeatMode>("gender");
  const [fixBusy, setFixBusy] = useState(false);
  const [fixError, setFixError] = useState("");

  /* ── จำค่าล่าสุดในเครื่อง ── */
  const settingsLoaded = useRef(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) setCfg({ ...DEFAULT_CONFIG, ...JSON.parse(raw) });
    } catch {}
    settingsLoaded.current = true;
  }, []);
  useEffect(() => {
    if (!settingsLoaded.current) return;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(cfg)); } catch {}
  }, [cfg]);

  /* ── โหลดห้อง / นักเรียน / ครู ── */
  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    const { rooms: rl, mainOf, error: rErr } = await loadRooms(supabase);
    if (rErr) { setLoadError("โหลดห้องเรียนไม่สำเร็จ: " + rErr); setLoading(false); return; }

    const [{ data: mine }, { data: tch }] = await Promise.all([
      supabase.rpc("get_my_classrooms"),
      supabase.rpc("get_homeroom_teachers"), // ถ้า error จะได้ data = null → พิมพ์เส้นประแทนชื่อครู
    ]);
    setMyMain(new Set(((mine ?? []) as { classroom_id: string }[]).map((c) => mainOf.get(c.classroom_id) ?? c.classroom_id)));
    setTeachers(new Map(((tch ?? []) as { main_id: string; teacher_name: string }[]).map((r) => [r.main_id, r.teacher_name])));

    const ids = rl.map((r) => r.id);
    const all: Student[] = [];
    const size = 1000;
    for (let from = 0; ; from += size) {
      let q = supabase
        .from("students")
        .select(STUDENT_COLS)
        .in("classroom_id", ids)
        .order("id")
        .range(from, from + size - 1);
      if (!includeMovedEff) q = q.is("moved_out_at", null);
      const { data, error } = await q;
      if (error) { setLoadError("โหลดนักเรียนไม่สำเร็จ: " + error.message); setLoading(false); return; }
      all.push(...((data ?? []) as Student[]));
      if (!data || data.length < size) break;
    }

    setRooms(rl);
    setStudents(all);
    setLoading(false);
  }, [includeMovedEff]);

  useEffect(() => { loadAll(); }, [loadAll]);

  /* ── ห้อง/นักเรียนที่เลือกได้ ── */
  const studentsByRoom = useMemo(() => {
    const m = new Map<string, Student[]>();
    for (const s of students) {
      const arr = m.get(s.classroom_id);
      if (arr) arr.push(s); else m.set(s.classroom_id, [s]);
    }
    for (const arr of m.values()) arr.sort(sortStudents);
    return m;
  }, [students]);

  const activeRooms = useMemo(() => rooms.filter((r) => studentsByRoom.has(r.id)), [rooms, studentsByRoom]);

  // โหมด "ข้อมูลเช็คชื่อจริง" เห็นเฉพาะห้องที่ตัวเองเป็นครูประจำชั้น
  const visibleRooms = useMemo(
    () => (cfg.attMode === "data" ? activeRooms.filter((r) => myMain.has(r.id)) : activeRooms),
    [cfg.attMode, activeRooms, myMain]
  );
  const canUseAttData = myMain.size > 0;

  // ถ้าไม่ใช่ครูประจำชั้น แต่ config/เทมเพลตตั้งเป็น data → ถอยเป็นช่องว่าง
  useEffect(() => {
    if (!loading && cfg.attMode === "data" && !canUseAttData) patch({ attMode: "blank" });
  }, [loading, cfg.attMode, canUseAttData]);

  const options = useMemo(() => {
    if (cfg.scope === "room") return visibleRooms.map((r) => ({ value: r.id, label: r.fullName }));
    if (cfg.scope === "grade") {
      const seen = new Set<string>();
      const out: { value: string; label: string }[] = [];
      for (const r of visibleRooms) {
        if (!seen.has(r.grade)) { seen.add(r.grade); out.push({ value: r.grade, label: `${r.grade} (ทุกห้อง)` }); }
      }
      return out;
    }
    if (cfg.scope === "level") {
      return LEVEL_ORDER.filter((l) => visibleRooms.some((r) => r.level === l)).map((l) => ({ value: l, label: LEVEL_LABEL[l] }));
    }
    return [];
  }, [cfg.scope, visibleRooms]);

  const effectiveValue = options.some((o) => o.value === scopeValue) ? scopeValue : options[0]?.value ?? "";

  const printRooms = useMemo(() => {
    if (cfg.scope === "school") return visibleRooms;
    if (cfg.scope === "room") return visibleRooms.filter((r) => r.id === effectiveValue);
    if (cfg.scope === "grade") return visibleRooms.filter((r) => r.grade === effectiveValue);
    return visibleRooms.filter((r) => r.level === effectiveValue);
  }, [cfg.scope, effectiveValue, visibleRooms]);

  const activeOf = (r: Room) => (studentsByRoom.get(r.id) ?? []).filter((s) => !s.moved_out_at);
  const totalStudents = printRooms.reduce((n, r) => n + (studentsByRoom.get(r.id)?.length ?? 0), 0);

  /* ── เตือนเลขที่ว่าง/ซ้ำ ── */
  const seatIssues = useMemo(
    () =>
      printRooms
        .map((r) => {
          const list = (studentsByRoom.get(r.id) ?? []).filter((s) => !s.moved_out_at);
          const missing = list.filter((s) => s.seat_number == null).length;
          const count = new Map<number, number>();
          list.forEach((s) => { if (s.seat_number != null) count.set(s.seat_number, (count.get(s.seat_number) ?? 0) + 1); });
          const dup = [...count.values()].filter((n) => n > 1).length;
          return { room: r, missing, dup };
        })
        .filter((x) => x.missing > 0 || x.dup > 0),
    [printRooms, studentsByRoom]
  );
  const canFix = (r: Room) => isAdmin === true || myMain.has(r.id);

  async function applyFix() {
    if (!fixRoom) return;
    const plan = planSeats(studentsByRoom.get(fixRoom.id) ?? [], fixMode);
    if (plan.size === 0) { setFixRoom(null); return; }
    setFixBusy(true);
    setFixError("");
    const entries = [...plan.entries()];
    let failed = 0;
    for (let i = 0; i < entries.length; i += 10) {
      const results = await Promise.all(
        entries.slice(i, i + 10).map(([id, seat]) =>
          supabase.from("students").update({ seat_number: seat }).eq("id", id).select("id")
        )
      );
      // RLS ที่ไม่อนุญาตจะ "สำเร็จ 0 แถว" แบบเงียบ → นับเป็นล้มเหลวด้วย
      failed += results.filter((r) => r.error || !r.data || r.data.length === 0).length;
    }
    setFixBusy(false);
    if (failed > 0) {
      setFixError(`บันทึกไม่สำเร็จ ${failed} จาก ${entries.length} คน — ตรวจสอบสิทธิ์ (RLS UPDATE) ของตาราง students`);
      await loadAll();
      return;
    }
    setFixRoom(null);
    await loadAll();
  }

  /* ── วันหยุด + ข้อมูลเช็คชื่อ ── */
  const days = useMemo(() => monthDays(attMonth), [attMonth]);

  useEffect(() => {
    if (cfg.attMode === "none" || days.length === 0) return;
    fetchHolidayMap(days[0], days[days.length - 1]).then(setHolidayMap);
    supabase
      .from("level_holidays")
      .select("holiday_date, name, levels")
      .gte("holiday_date", days[0])
      .lte("holiday_date", days[days.length - 1])
      .then(({ data }: { data: any }) => setLevelHols((data ?? []) as any));
  }, [cfg.attMode, days]);

  useEffect(() => {
    if (cfg.attMode !== "data") { setAttMap(new Map()); return; }
    const ids = printRooms.flatMap((r) => (studentsByRoom.get(r.id) ?? []).map((s) => s.id));
    if (ids.length === 0) { setAttMap(new Map()); return; }
    let cancelled = false;
    (async () => {
      const start = `${attMonth}-01`;
      const end = nextMonthStart(attMonth);
      const map = new Map<string, AttStatus>();
      for (let i = 0; i < ids.length; i += 30) {
        const chunk = ids.slice(i, i + 30);
        for (let from = 0; ; from += 1000) {
          const { data, error } = await supabase
            .from("attendance_records")
            .select("student_id, attendance_date, status")
            .in("student_id", chunk)
            .gte("attendance_date", start)
            .lt("attendance_date", end)
            .order("student_id")
            .order("attendance_date")
            .range(from, from + 999);
          if (error) { console.error("attendance load error:", error); break; }
          (data ?? []).forEach((r: any) => map.set(`${r.student_id}|${r.attendance_date}`, r.status));
          if (!data || data.length < 1000) break;
        }
      }
      if (!cancelled) setAttMap(map);
    })();
    return () => { cancelled = true; };
  }, [cfg.attMode, attMonth, printRooms, studentsByRoom]);

  const attLabel = useMemo(() => {
    const [y, m] = attMonth.split("-").map(Number);
    return y && m ? `${TH_MONTHS[m - 1]} ${y + 543}` : "";
  }, [attMonth]);

  // คอลัมน์วันของแต่ละห้อง: ปกติ / วันหยุด (มีชื่อ) / เสาร์-อาทิตย์ (ถ้าไม่ซ่อน)
  function dayColsFor(room: Room): DayCol[] {
    if (cfg.attMode === "none") return [];
    const lvl = parseGrade(room.name)?.level;
    const out: DayCol[] = [];
    for (const iso of days) {
      const w = dow(iso);
      const weekend = w === 0 || w === 6;
      if (weekend && cfg.skipWeekends) continue;
      const h = isHoliday(iso, holidayMap) as { name?: string } | null;
      const lh = lvl ? levelHols.find((x) => x.holiday_date === iso && (x.levels ?? []).includes(lvl)) : undefined;
      const holName = h ? h.name ?? "วันหยุด" : lh ? lh.name : "";
      if (holName) {
        if (cfg.skipHolidays) continue;
        out.push({ iso, kind: "holiday", label: holName });
      } else if (weekend) {
        out.push({ iso, kind: "weekend", label: "" });
      } else {
        out.push({ iso, kind: "normal", label: "" });
      }
    }
    return out;
  }

  function makeSegs(days: DayCol[]): Seg[] {
    const segOf: Seg[] = [];
    let i = 0;
    while (i < days.length) {
      if (days[i].kind === "normal") {
        segOf.push({ start: i, span: 1, label: "", merged: false });
        i++;
        continue;
      }
      let j = i;
      while (j + 1 < days.length && days[j + 1].kind !== "normal" && days[j + 1].label === days[i].label) j++;
      const seg: Seg = { start: i, span: j - i + 1, label: days[i].label, merged: true };
      for (let k = i; k <= j; k++) segOf.push(seg);
      i = j + 1;
    }
    return segOf;
  }

  /* ── สร้างตารางของห้อง (ใช้ร่วมกันทั้งหน้าจอ / Excel) ── */
  const selectedDefs = COLUMN_DEFS.filter((c) => cfg.cols.includes(c.key));

  function cellValue(s: Student, key: ColKey): string {
    switch (key) {
      case "student_code": return s.student_code ?? "";
      case "nick_name": return s.nick_name ?? "";
      case "gender": return genderLabel(s.gender);
      case "birth_date": return fmtThaiShort(s.birth_date);
      case "age": return calcAge(s.birth_date);
      case "guardian_name":
        return s.guardian_name ? `${s.guardian_name}${s.guardian_relation ? ` (${s.guardian_relation})` : ""}` : "";
      case "guardian_phone": return s.guardian_phone ?? "";
      case "address": return s.address ?? "";
    }
  }

  function buildTable(room: Room): Table {
    const list = studentsByRoom.get(room.id) ?? [];
    const dayCols = dayColsFor(room);
    const rDays = dayCols.map((d) => d.iso);
    const segOf = makeSegs(dayCols);
    const withData = cfg.attMode === "data";

    // รหัสนักเรียน (ถ้าเลือก) ต้องอยู่ถัดจากเลขที่เสมอ
    const codeDef = selectedDefs.find((c) => c.key === "student_code");
    const restDefs = selectedDefs.filter((c) => c.key !== "student_code");
    const head = [
      "เลขที่", ...(codeDef ? [codeDef.label] : []), "ชื่อ - สกุล",
      ...restDefs.map((c) => c.label),
      ...cfg.customCols.map((c) => c.label),
      ...rDays.map((d) => String(Number(d.slice(8)))),
      ...(withData ? ["มา", "สาย", "ลา", "ขาด"] : []),
    ];
    const widths: (number | undefined)[] = [
      34, ...(codeDef ? [codeDef.width] : []), undefined,
      ...restDefs.map((c) => c.width),
      ...cfg.customCols.map((c) => c.width),
      ...rDays.map(() => 22),
      ...(withData ? [28, 28, 28, 28] : []),
    ];
    const center: boolean[] = [
      true, ...(codeDef ? [true] : []), false,
      ...restDefs.map((c) => !!c.center),
      ...cfg.customCols.map(() => false),
      ...rDays.map(() => true),
      ...(withData ? [true, true, true, true] : []),
    ];

    const rows: string[][] = [];
    const muted: boolean[] = [];

    list.forEach((s) => {
      const prefix = getDisplayPrefix(s.gender, s.birth_date, s.prefix) ?? "";
      const moved = s.moved_out_at ? ` (ย้ายออก ${fmtThaiShort(s.moved_out_at)})` : "";
      const count = { present: 0, late: 0, leave: 0, absent: 0 };
      const dayCells = rDays.map((d) => {
        if (!withData || dayCols.find((x) => x.iso === d)?.kind !== "normal") return "";
        const st = attMap.get(`${s.id}|${d}`);
        if (!st) return "";
        count[st] += 1;
        return STATUS_SYMBOL[st];
      });
      rows.push([
        s.seat_number != null ? String(s.seat_number) : "",
        ...(codeDef ? [s.student_code ?? ""] : []),
        `${prefix}${s.first_name} ${s.last_name}${moved}`,
        ...restDefs.map((c) => cellValue(s, c.key)),
        ...cfg.customCols.map(() => ""),
        ...dayCells,
        ...(withData ? [String(count.present), String(count.late), String(count.leave), String(count.absent)] : []),
      ]);
      muted.push(!!s.moved_out_at);
    });

    for (let i = 0; i < cfg.extraRows; i++) {
      rows.push(head.map(() => ""));
      muted.push(false);
    }
    const nameIdx = codeDef ? 2 : 1;
    const dayStart = head.length - rDays.length - (withData ? 4 : 0);
    // ใส่ชื่อวันหยุดไว้ช่องบนซ้ายของกลุ่มที่รวม (ใช้ตอนส่งออก Excel)
    if (rows.length > 0) segOf.forEach((g, k) => { if (g.merged && k === g.start) rows[0][dayStart + k] = g.label; });
    return { dayStart, days: dayCols, segOf, head, rows, widths, center, muted, nameIdx };
  }

  /* ── ส่งออก Excel (1 ห้อง = 1 ชีต) ── */
  async function exportExcel() {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    const used = new Set<string>();

    for (const room of printRooms) {
      const t = buildTable(room);
      const act = activeOf(room);
      const teacher = teachers.get(room.id) || teacherOverride;
      const top: string[][] = [];
      if (cfg.schoolName) top.push([cfg.schoolName]);
      top.push([`${cfg.title} ชั้น${room.fullName}${academicYear ? ` ปีการศึกษา ${academicYear}` : ""}`]);
      if (cfg.attMode !== "none") top.push([`เดือน ${attLabel}`]);
      if (cfg.showTeacher) top.push([`ครูประจำชั้น ${teacher}`]);
      top.push([
        `ชาย ${act.filter((s) => s.gender === "male").length} คน  หญิง ${act.filter((s) => s.gender === "female").length} คน  รวม ${act.length} คน`,
      ]);
      top.push([]);

      const hasDays = t.days.length > 0;
      const inDays = (ci: number) => hasDays && ci >= t.dayStart && ci < t.dayStart + t.days.length;
      // แถวหัวตาราง 2 แถวเมื่อมีวันที่: แถวบน = วันในสัปดาห์ (จ. อ. พ. …), แถวล่าง = เลขวันที่
      const weekdayRow = t.head.map((h, ci) =>
        inDays(ci) ? WEEKDAY_SHORT[dow(t.days[ci - t.dayStart].iso)] : h
      );
      const dateRow = t.head.map((h, ci) => (inDays(ci) ? h : ""));
      const headRows = hasDays ? [weekdayRow, dateRow] : [t.head];
      const aoa = [...top, ...headRows, ...t.rows];
      const ws = XLSX.utils.aoa_to_sheet(aoa);

      const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
      const hr = top.length;
      const dr = hr + headRows.length;
      if (hasDays) {
        t.head.forEach((_, ci) => { if (!inDays(ci)) merges.push({ s: { r: hr, c: ci }, e: { r: hr + 1, c: ci } }); });
        const done = new Set<Seg>();
        t.segOf.forEach((g) => {
          if (!g.merged || done.has(g) || t.rows.length === 0) return;
          done.add(g);
          merges.push({ s: { r: dr, c: t.dayStart + g.start }, e: { r: dr + t.rows.length - 1, c: t.dayStart + g.start + g.span - 1 } });
        });
      }
      if (merges.length) ws["!merges"] = merges;

      ws["!cols"] = t.head.map((h, ci) => {
        if (inDays(ci)) return { wch: 4 };
        const longest = Math.max(h.length, ...t.rows.map((r) => (r[ci] ?? "").length));
        return { wch: Math.min(50, Math.max(4, Math.round(longest * 1.2) + 2)) };
      });

      let sheet = room.fullName.replace(/[\\/?*[\]:]/g, "-").slice(0, 31) || "Sheet";
      let k = 2;
      while (used.has(sheet)) sheet = `${sheet.slice(0, 28)}-${k++}`;
      used.add(sheet);
      XLSX.utils.book_append_sheet(wb, ws, sheet);
    }

    const label =
      cfg.scope === "school" ? "ทั้งโรงเรียน"
      : options.find((o) => o.value === effectiveValue)?.label.replace(/[\\/:*?"<>|]/g, "-") ?? "รายชื่อ";
    XLSX.writeFile(wb, `${cfg.title}_${label}.xlsx`);
  }

  /* ── เทมเพลตส่วนตัว ── */
  async function loadTemplates() {
    const { data } = await supabase.from("roster_templates").select("id, name, config").order("created_at");
    setTemplates((data ?? []) as Template[]);
  }
  useEffect(() => { loadTemplates(); }, []);

  async function saveTemplate() {
    const name = tplName.trim();
    if (!name) return;
    setTplBusy(true);
    const existing = templates.find((t) => t.name === name);
    const res = existing
      ? await supabase.from("roster_templates").update({ config: cfg }).eq("id", existing.id).select("id")
      : await supabase.from("roster_templates").insert({ name, config: cfg }).select("id");
    setTplBusy(false);
    if (res.error || !res.data || res.data.length === 0) {
      alert("บันทึกเทมเพลตไม่สำเร็จ: " + (res.error?.message ?? "ตรวจสอบ RLS ของตาราง roster_templates"));
      return;
    }
    setTplName("");
    await loadTemplates();
    setTplId(res.data[0].id);
  }

  async function deleteTemplate() {
    const t = templates.find((x) => x.id === tplId);
    if (!t || !confirm(`ลบเทมเพลต "${t.name}" ?`)) return;
    const { error } = await supabase.from("roster_templates").delete().eq("id", t.id);
    if (error) { alert("ลบไม่สำเร็จ: " + error.message); return; }
    setTplId("");
    await loadTemplates();
  }

  function applyTemplate(id: string) {
    setTplId(id);
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    setCfg({ ...DEFAULT_CONFIG, ...t.config });
    setTplName(t.name);
  }

  /* ── คอลัมน์ ── */
  function toggleCol(k: ColKey) {
    patch({ cols: cfg.cols.includes(k) ? cfg.cols.filter((x) => x !== k) : [...cfg.cols, k] });
  }
  function addCustomCol() {
    const label = newColLabel.trim();
    if (!label) return;
    patch({ customCols: [...cfg.customCols, { id: crypto.randomUUID(), label, width: 80 }] });
    setNewColLabel("");
  }
  function setAttMode(m: AttMode) {
    patch({ attMode: m, ...(m !== "none" ? { orientation: "landscape" as const } : {}) });
  }

  /* ───────────────────────── render ───────────────────────── */

  const inputCls =
    "w-full rounded-xl border-2 border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100";

  // วาดใบรายชื่อทุกห้อง: forPrint=true คือสำเนาที่ใช้พิมพ์จริง (ถูกย้ายไปไว้ที่ body)
  function renderSheets(forPrint: boolean) {
  return printRooms.map((room, idx) => {
              const t = buildTable(room);
              const act = activeOf(room);
              const male = act.filter((s) => s.gender === "male").length;
              const female = act.filter((s) => s.gender === "female").length;
              const teacher = teachers.get(room.id) || teacherOverride;
              const isLast = idx === printRooms.length - 1;

              return (
                <section key={room.id} className={forPrint ? "" : "rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100"} style={cfg.pageBreak && !isLast ? { breakAfter: "page" } : undefined}>
                  <div className="mb-3 text-center text-black">
                    {cfg.showLogo && logoOk && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={LOGO_SRC} alt="โลโก้โรงเรียน" onError={() => setLogoOk(false)} className="mx-auto mb-1 h-16 w-auto object-contain" />
                    )}
                    {cfg.schoolName && <p className="text-sm font-bold">{cfg.schoolName}</p>}
                    <p className="text-base font-bold">
                      {cfg.title} ชั้น{room.fullName}
                      {academicYear && ` ปีการศึกษา ${academicYear}`}
                    </p>
                    {cfg.attMode !== "none" && attLabel && <p className="text-sm">เดือน {attLabel}</p>}
                    {cfg.showTeacher && (
                      <p className="text-sm">ครูประจำชั้น {teacher || "...................................................."}</p>
                    )}
                    <p className="text-xs">ชาย {male} คน หญิง {female} คน รวม {act.length} คน</p>
                  </div>

                  <div className={forPrint ? "" : "overflow-x-auto"}>
                    <table className="roster-table w-full border-collapse text-[11px] text-black">
                      <thead>
                        <tr>
                          {t.head.map((h, i) => {
                            const isDay = t.days.length > 0 && i >= t.dayStart && i < t.dayStart + t.days.length;
                            const style = t.widths[i] ? { width: t.widths[i], ...(t.widths[i]! <= 28 ? { padding: 0 } : {}) } : undefined;
                            return isDay ? (
                              <Th key={i} style={{ ...style, fontSize: 9 }}>{WEEKDAY_SHORT[dow(t.days[i - t.dayStart].iso)]}</Th>
                            ) : (
                              <Th key={i} style={style} rowSpan={t.days.length > 0 ? 2 : 1}>{h}</Th>
                            );
                          })}
                        </tr>
                        {t.days.length > 0 && (
                          <tr>
                            {t.days.map((d) => (
                              <Th key={d.iso} style={{ width: 22, padding: 0 }}>{Number(d.iso.slice(8))}</Th>
                            ))}
                          </tr>
                        )}
                      </thead>
                      <tbody>
                        {t.rows.map((r, ri) => (
                          <tr key={ri} style={{ height: cfg.rowH }} className={t.muted[ri] ? "italic text-slate-400" : ""}>
                            {r.map((c, ci) => {
                              const k = ci - t.dayStart;
                              if (t.days.length > 0 && k >= 0 && k < t.days.length && t.segOf[k].merged) {
                                const g = t.segOf[k];
                                if (k !== g.start || ri !== 0) return null; // ช่องรวม วาดครั้งเดียวที่แถวแรก คลุมทุกแถว
                                return (
                                  <td
                                    key={ci}
                                    rowSpan={t.rows.length}
                                    colSpan={g.span}
                                    className="border border-black bg-slate-100 p-0 text-center align-middle text-[10px] font-semibold"
                                    style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}
                                  >
                                    {g.label}
                                  </td>
                                );
                              }
                              return <Td key={ci} center={t.center[ci]} nowrap={ci === t.nameIdx}>{c}</Td>;
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            });
  }

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-sky-50 via-white to-violet-50 print:bg-none">
      <style>{`
        @page { size: A4 ${cfg.orientation}; margin: 10mm; }
        @media print {
          /* ซ่อนทุกอย่างในระบบ เหลือเฉพาะใบรายชื่อ */
          body > *:not(#roster-print-root) { display: none !important; }
          html, body { height: auto !important; min-height: 0 !important; overflow: visible !important; background: #fff !important; }
          #roster-print-root { display: block !important; position: static !important; }
          #roster-print-root section { overflow: visible !important; }
          .roster-table thead { display: table-header-group; }
          .roster-table tr { break-inside: avoid; }
          .roster-table th { background: #f1f5f9 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div className="w-full px-4 py-6 sm:px-6 lg:px-8 print:p-0">
        <div className="print:hidden">
          <div className="flex items-center gap-2">
            <button onClick={() => router.push(DASHBOARD_PATH)} className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:text-indigo-600 hover:shadow-md">
              <Home className="h-4 w-4" />
            </button>
            <button onClick={() => router.push(STUDENTS_PATH)} className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:text-indigo-600 hover:shadow-md">
              <ArrowLeft className="h-4 w-4" />
            </button>
            {isAdmin && (
              <button onClick={() => router.push(MOVEMENT_PATH)} className="ml-auto flex items-center gap-1.5 rounded-2xl bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:text-indigo-600 hover:shadow-md">
                <ArrowRightLeft className="h-4 w-4" /> รายงานย้ายเข้า-ออก
              </button>
            )}
          </div>

          <div className="mt-6 flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-500">ระบบดูแลนักเรียน</p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-800 sm:text-3xl">พิมพ์บัญชีรายชื่อนักเรียน</h1>
              <p className="mt-1 text-sm text-slate-500">เลือกห้อง สายชั้น ระดับ หรือทั้งโรงเรียน แล้วเลือกคอลัมน์ที่ต้องการ</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={exportExcel}
                disabled={loading || printRooms.length === 0}
                className="flex items-center gap-1.5 rounded-2xl border-2 border-emerald-200 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-emerald-50 hover:shadow-md disabled:translate-y-0 disabled:opacity-40 disabled:shadow-none"
              >
                <FileSpreadsheet className="h-4 w-4" /> ส่งออก Excel
              </button>
              <button
                onClick={() => window.print()}
                disabled={loading || totalStudents === 0}
                title="ในหน้าต่างพิมพ์ เลือกเครื่องพิมพ์เป็น “บันทึกเป็น PDF” เพื่อได้ไฟล์ PDF"
                className="flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-200 transition hover:-translate-y-0.5 hover:shadow-xl disabled:translate-y-0 disabled:opacity-40 disabled:shadow-none"
              >
                <Printer className="h-4 w-4" /> พิมพ์ / PDF ({printRooms.length} ห้อง · {totalStudents} คน)
              </button>
            </div>
          </div>

          {loadError && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-600">⚠️ {loadError}</div>
          )}

          {/* เทมเพลตของฉัน */}
          <div className="mt-5 flex flex-wrap items-end gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
            <div className="min-w-[200px]">
              <label className="mb-1 block text-xs font-medium text-slate-500">เทมเพลตของฉัน (เห็นเฉพาะที่เราสร้าง)</label>
              <select value={tplId} onChange={(e) => applyTemplate(e.target.value)} className={inputCls}>
                <option value="">— เลือกเพื่อโหลดการตั้งค่า —</option>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div className="min-w-[200px] flex-1">
              <label className="mb-1 block text-xs font-medium text-slate-500">บันทึกการตั้งค่าปัจจุบันเป็นเทมเพลต</label>
              <input value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="ชื่อเทมเพลต เช่น ใบเช็คชื่อรายเดือน" className={inputCls} />
            </div>
            <button onClick={saveTemplate} disabled={!tplName.trim() || tplBusy} className="flex items-center gap-1.5 rounded-xl bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-600 transition hover:bg-indigo-100 disabled:opacity-40">
              <Save className="h-4 w-4" /> {templates.some((t) => t.name === tplName.trim()) ? "บันทึกทับ" : "บันทึกใหม่"}
            </button>
            <button onClick={deleteTemplate} disabled={!tplId} className="flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-500 transition hover:bg-rose-50 disabled:opacity-30">
              <Trash2 className="h-4 w-4" /> ลบ
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* 1) ขอบเขต */}
            <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <p className="mb-3 text-sm font-bold text-slate-700">1. พิมพ์รายชื่อของ</p>
              <div className="grid grid-cols-2 gap-2">
                {([["room", "ทีละห้อง"], ["grade", "ทั้งสายชั้น"], ["level", "ทั้งระดับ"], ["school", "ทั้งโรงเรียน"]] as [Scope, string][]).map(([k, label]) => (
                  <button key={k} onClick={() => patch({ scope: k })} className={`rounded-xl border-2 px-3 py-2 text-sm font-semibold transition ${cfg.scope === k ? "border-indigo-500 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-500 hover:bg-slate-50"}`}>
                    {label}
                  </button>
                ))}
              </div>
              {cfg.scope !== "school" && (
                <select value={effectiveValue} onChange={(e) => setScopeValue(e.target.value)} className={`${inputCls} mt-3`}>
                  {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              )}
              <p className="mt-3 text-xs text-slate-400">
                {cfg.scope === "grade" && "เช่น ประถมศึกษาปีที่ 1 รวมทุกห้อง"}
                {cfg.scope === "level" && "อนุบาล / ประถม / ม.ต้น / ม.ปลาย"}
                {cfg.scope === "school" && "ทุกห้องเรียงตามระดับชั้น"}
                {cfg.scope === "room" && "เลือกห้องเดียว"}
              </p>

              {isAdmin && (
                <label className="mt-3 flex cursor-pointer items-center gap-2 border-t border-slate-100 pt-3 text-sm text-slate-600">
                  <input type="checkbox" checked={includeMoved} onChange={(e) => setIncludeMoved(e.target.checked)} className="h-4 w-4 rounded accent-indigo-600" />
                  รวมนักเรียนที่ย้ายออก <span className="text-[11px] text-slate-400">(แอดมิน)</span>
                </label>
              )}
            </div>

            {/* 2) คอลัมน์ */}
            <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <p className="mb-1 text-sm font-bold text-slate-700">2. คอลัมน์หลังชื่อ-สกุล</p>
              <p className="mb-3 text-xs text-slate-400">เลขที่และชื่อ-สกุลแสดงเสมอ</p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                {COLUMN_DEFS.map((c) => (
                  <label key={c.key} className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                    <input type="checkbox" checked={cfg.cols.includes(c.key)} onChange={() => toggleCol(c.key)} className="h-4 w-4 rounded accent-indigo-600" />
                    {c.label}
                  </label>
                ))}
              </div>

              <div className="mt-3 border-t border-slate-100 pt-3">
                <p className="mb-2 text-sm font-semibold text-slate-700">การมาเรียนรายเดือน</p>
                <div className="space-y-1.5 text-sm text-slate-600">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input type="radio" name="att" checked={cfg.attMode === "none"} onChange={() => setAttMode("none")} className="accent-indigo-600" /> ไม่แสดง
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input type="radio" name="att" checked={cfg.attMode === "blank"} onChange={() => setAttMode("blank")} className="accent-indigo-600" /> ช่องว่างให้ติ๊กด้วยมือ
                  </label>
                  <label className={`flex items-center gap-2 ${canUseAttData ? "cursor-pointer" : "cursor-not-allowed opacity-50"}`}>
                    <input type="radio" name="att" disabled={!canUseAttData} checked={cfg.attMode === "data"} onChange={() => setAttMode("data")} className="accent-indigo-600" />
                    ข้อมูลเช็คชื่อจริง (มา / ส / ล / ข)
                  </label>
                  {!canUseAttData && !loading && (
                    <p className="pl-6 text-[11px] text-slate-400">เฉพาะครูประจำชั้น และพิมพ์ได้เฉพาะห้องที่ตนเองดูแล</p>
                  )}
                </div>
                {cfg.attMode !== "none" && (
                  <div className="mt-2 space-y-1.5 pl-1">
                    <input type="month" value={attMonth} onChange={(e) => setAttMonth(e.target.value)} className="rounded-xl border-2 border-slate-200 px-2 py-1 text-sm outline-none focus:border-indigo-400" />
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-500">
                      <input type="checkbox" checked={cfg.skipWeekends} onChange={(e) => patch({ skipWeekends: e.target.checked })} className="h-3.5 w-3.5 accent-indigo-600" /> ไม่รวมเสาร์-อาทิตย์
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-500">
                      <input type="checkbox" checked={cfg.skipHolidays} onChange={(e) => patch({ skipHolidays: e.target.checked })} className="h-3.5 w-3.5 accent-indigo-600" /> ซ่อนคอลัมน์วันหยุด (ถ้าไม่ติ๊ก จะแสดงชื่อวันหยุดเป็นข้อความแนวตั้ง)
                    </label>
                  </div>
                )}
              </div>

              <div className="mt-3 border-t border-slate-100 pt-3">
                <p className="mb-2 text-sm font-semibold text-slate-700">เพิ่มคอลัมน์เอง</p>
                <div className="flex gap-2">
                  <input value={newColLabel} onChange={(e) => setNewColLabel(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCustomCol()} placeholder="เช่น ลายเซ็น, หมายเหตุ" className={`${inputCls} min-w-0 flex-1 !py-1.5`} />
                  <button onClick={addCustomCol} className="flex items-center gap-1 rounded-xl bg-indigo-50 px-3 text-sm font-semibold text-indigo-600 transition hover:bg-indigo-100">
                    <Plus className="h-4 w-4" /> เพิ่ม
                  </button>
                </div>
                {cfg.customCols.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {cfg.customCols.map((c) => (
                      <li key={c.id} className="flex items-center gap-2 text-sm">
                        <input value={c.label} onChange={(e) => patch({ customCols: cfg.customCols.map((x) => (x.id === c.id ? { ...x, label: e.target.value } : x)) })} className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-1 text-sm outline-none focus:border-indigo-400" />
                        <input type="number" min={30} max={400} value={c.width} title="ความกว้าง (px)" onChange={(e) => patch({ customCols: cfg.customCols.map((x) => (x.id === c.id ? { ...x, width: Number(e.target.value) || 80 } : x)) })} className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-sm outline-none focus:border-indigo-400" />
                        <button onClick={() => patch({ customCols: cfg.customCols.filter((x) => x.id !== c.id) })} className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                          <X className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* 3) หัวเอกสาร */}
            <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <p className="mb-3 text-sm font-bold text-slate-700">3. หัวเอกสารและหน้ากระดาษ</p>
              <div className="space-y-2.5">
                <TextInput label="ชื่อโรงเรียน" value={cfg.schoolName} onChange={(v) => patch({ schoolName: v })} placeholder="โรงเรียน…" />
                <TextInput label="ชื่อเอกสาร" value={cfg.title} onChange={(v) => patch({ title: v })} />
                <TextInput label="ปีการศึกษา" value={academicYear} onChange={setAcademicYear} />
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" checked={cfg.showTeacher} onChange={(e) => patch({ showTeacher: e.target.checked })} className="h-4 w-4 rounded accent-indigo-600" />
                  แสดงชื่อครูประจำชั้นในหัวกระดาษ
                </label>
                {cfg.showTeacher && (
                  <TextInput label="ชื่อครูประจำชั้น (กรอกเอง ใช้เมื่อระบบไม่มีชื่อ)" value={teacherOverride} onChange={setTeacherOverride} placeholder="เว้นว่าง = พิมพ์เส้นประ" />
                )}
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" checked={cfg.showLogo} onChange={(e) => patch({ showLogo: e.target.checked })} className="h-4 w-4 rounded accent-indigo-600" />
                  แสดงโลโก้โรงเรียน
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">แนวกระดาษ</label>
                    <select value={cfg.orientation} onChange={(e) => patch({ orientation: e.target.value as Config["orientation"] })} className={inputCls}>
                      <option value="portrait">แนวตั้ง</option>
                      <option value="landscape">แนวนอน</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">ความสูงแถว</label>
                    <select value={cfg.rowH} onChange={(e) => patch({ rowH: Number(e.target.value) })} className={inputCls}>
                      <option value={20}>แน่น</option>
                      <option value={24}>ปกติ</option>
                      <option value={30}>โปร่ง</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 items-end gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">แถวว่างท้ายตาราง</label>
                    <input type="number" min={0} max={30} value={cfg.extraRows} onChange={(e) => patch({ extraRows: Math.max(0, Number(e.target.value) || 0) })} className={inputCls} />
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm text-slate-600">
                    <input type="checkbox" checked={cfg.pageBreak} onChange={(e) => patch({ pageBreak: e.target.checked })} className="h-4 w-4 rounded accent-indigo-600" />
                    ขึ้นหน้าใหม่ทุกห้อง
                  </label>
                </div>
              </div>
            </div>
          </div>

          {cfg.attMode === "data" && (
            <p className="mt-3 rounded-xl bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
              โหมดข้อมูลเช็คชื่อจริง: แสดงเฉพาะห้องที่คุณเป็นครูประจำชั้น ({visibleRooms.length} จาก {activeRooms.length} ห้อง)
            </p>
          )}

          {/* เตือนเลขที่ว่าง/ซ้ำ */}
          {seatIssues.length > 0 && (
            <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="flex items-center gap-1.5 text-sm font-bold text-amber-700">
                <AlertTriangle className="h-4 w-4" /> พบเลขที่ไม่สมบูรณ์ใน {seatIssues.length} ห้อง
              </p>
              <ul className="mt-2 space-y-1.5">
                {seatIssues.map(({ room, missing, dup }) => (
                  <li key={room.id} className="flex flex-wrap items-center gap-2 text-xs text-amber-800">
                    <span className="font-semibold">{room.fullName}</span>
                    {missing > 0 && <span>ไม่มีเลขที่ {missing} คน</span>}
                    {dup > 0 && <span>เลขที่ซ้ำ {dup} เลข</span>}
                    {canFix(room) ? (
                      <button onClick={() => { setFixRoom(room); setFixMode(dup > 0 ? "gender" : "append"); setFixError(""); }} className="rounded-lg bg-white px-2.5 py-1 font-semibold text-amber-700 ring-1 ring-amber-200 transition hover:bg-amber-100">
                        จัดเลขที่
                      </button>
                    ) : (
                      <span className="text-amber-600/70">แจ้งครูประจำชั้นหรือแอดมินให้จัดเลขที่</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mb-3 mt-6 text-sm font-semibold text-slate-500">ตัวอย่างก่อนพิมพ์</p>
        </div>

        {/* ───── เอกสาร ───── */}
        {loading ? (
          <p className="py-16 text-center text-sm text-slate-400 print:hidden">กำลังโหลดนักเรียนทั้งโรงเรียน...</p>
        ) : printRooms.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-400 print:hidden">ไม่พบนักเรียนในขอบเขตที่เลือก</p>
        ) : (
          <div className="space-y-6 print:hidden">{renderSheets(false)}</div>
        )}
      </div>

      {/* สำเนาสำหรับพิมพ์: อยู่ใต้ <body> โดยตรง เพื่อไม่ให้ติดเมนู/layout ของระบบ และไหลต่อหลายหน้าได้ */}
      {mounted && !loading && printRooms.length > 0 &&
        createPortal(<div id="roster-print-root" className="hidden print:block">{renderSheets(true)}</div>, document.body)}

      {/* modal จัดเลขที่ */}
      {fixRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 backdrop-blur-sm print:hidden" onClick={() => !fixBusy && setFixRoom(null)}>
          <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between bg-gradient-to-r from-amber-500 to-orange-400 px-6 py-4">
              <h2 className="text-base font-bold text-white">จัดเลขที่ — {fixRoom.fullName}</h2>
              <button onClick={() => !fixBusy && setFixRoom(null)} className="rounded-lg p-1 text-white/80 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-2.5 p-6 text-sm">
              {([
                ["append", "เติมเฉพาะคนที่ไม่มีเลขที่", "ต่อจากเลขที่สูงสุดในห้อง ไม่แตะเลขของคนอื่น (ไม่แก้เลขซ้ำ)"],
                ["gender", "เรียงใหม่ทั้งห้อง: ชายก่อนหญิง ตามชื่อ ก-ฮ", "เลขที่ทุกคนจะเปลี่ยนตามลำดับใหม่"],
                ["byName", "เรียงใหม่ทั้งห้อง: ตามชื่อ ก-ฮ (ไม่แยกเพศ)", "เลขที่ทุกคนจะเปลี่ยนตามลำดับใหม่"],
              ] as [SeatMode, string, string][]).map(([m, label, hint]) => (
                <label key={m} className={`flex cursor-pointer gap-2.5 rounded-xl border-2 p-3 transition ${fixMode === m ? "border-indigo-500 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"}`}>
                  <input type="radio" name="fixmode" checked={fixMode === m} onChange={() => setFixMode(m)} className="mt-0.5 accent-indigo-600" />
                  <span>
                    <span className="block font-semibold text-slate-700">{label}</span>
                    <span className="block text-xs text-slate-400">{hint}</span>
                  </span>
                </label>
              ))}
              <p className="text-xs text-slate-500">
                จะมีนักเรียน {planSeats(studentsByRoom.get(fixRoom.id) ?? [], fixMode).size} คนที่เลขที่เปลี่ยน
              </p>
              {fixError && <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-600">⚠️ {fixError}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setFixRoom(null)} disabled={fixBusy} className="rounded-xl border-2 border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">ยกเลิก</button>
                <button onClick={applyFix} disabled={fixBusy} className="rounded-xl bg-gradient-to-r from-indigo-600 to-blue-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-200 disabled:opacity-50">
                  {fixBusy ? "กำลังบันทึก..." : "ยืนยัน"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── small components ───────────────────────── */

function Th({ children, style, rowSpan }: { children?: React.ReactNode; style?: React.CSSProperties; rowSpan?: number }) {
  return <th rowSpan={rowSpan} className="border border-black bg-slate-100 px-1 py-1 text-center font-bold" style={style}>{children}</th>;
}

function Td({ children, center, nowrap }: { children?: React.ReactNode; center?: boolean; nowrap?: boolean }) {
  return (
    <td className={`border border-black px-1 ${center ? "text-center" : "text-left"} ${nowrap ? "whitespace-nowrap" : ""}`}>{children}</td>
  );
}

function TextInput({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-500">{label}</label>
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="w-full rounded-xl border-2 border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100" />
    </div>
  );
}