"use client";

export const dynamic = "force-dynamic";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  User, Phone, MessageCircle, GraduationCap, Pencil, X, Check,
  CalendarDays, Trophy, FolderOpen, FileText, AlertCircle, Send, Loader2,
  ClipboardList, ArrowRight, Clock, CheckCircle2, XCircle, Inbox } from "lucide-react";
import { fetchHolidayMap, isHoliday, HolidayMap } from "@/lib/holidays";
import { useEffect, useState, useMemo, useRef } from "react";
import { fetchTrainingRecords } from "@/lib/training-records";

const ADMIN_ROLES = ["admin", "director", "deputy_director"];

const CATEGORY_LABEL: Record<string, string> = {
  edit_locked_field: "ขอแก้ไขข้อมูลที่ถูกล็อก",
  bug_report: "แจ้งปัญหาการใช้งาน",
  other: "อื่นๆ",
};
const REQUEST_STATUS: Record<string, { label: string; cls: string }> = {
  pending:  { label: "รอดำเนินการ", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  approved: { label: "อนุมัติแล้ว", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  rejected: { label: "ไม่อนุมัติ",  cls: "bg-rose-50 text-rose-700 border-rose-200" },
};

// ใช้ร่วมกันทั้ง อบรม / รางวัล / สื่อการสอน
type HistoryItem = { id: string; title: string; date: string | null; sub?: string | null };

type SupportRequest = {
  id: string;
  user_id: string;
  category: string;
  subject: string;
  message: string;
  status: "pending" | "approved" | "rejected";
  admin_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
  user?: { title: string | null; first_name: string | null; last_name: string | null } | null;
};

function thaiDateShort(s?: string | null) {
  if (!s) return "—";
  const d = new Date(s);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });
}
// ใหม่ → เก่า
function sortDesc<T extends { date: string | null }>(arr: T[]): T[] {
  return [...arr].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

function currentFiscalYear() {
  const now = new Date();
  const beYear = now.getFullYear() + 543;
  return now.getMonth() >= 9 ? beYear + 1 : beYear;
}

type Profile = {
  id: string;
  title: string;
  first_name: string;
  last_name: string;
  role: string;
  phone: string | null;
  line_id: string | null;
  avatar_url: string | null;
  signature_url: string | null; 
  education_level: string | null;
  education_major: string | null;
  education_school: string | null;
  subject_group: string | null;
  position: string | null;
  department_id: string | null;
  department?: { name: string } | null;
  homeroom?: { room_name: string }[] | null;
  homeroom_teacher_2?: { room_name: string }[] | null;
};

type LeaveSummaryRow = { leave_type: string; total_days: number; used_days: number; remaining_days: number };
type PendingTask = { id: string; label: string; path: string };

// ── แถวข้อมูลการลงเวลาที่ "รวมแล้ว" จาก 2 แหล่ง:
//    1) v_attendance_enriched  -> status, late/early minutes, note, leave
//    2) teacher_attendance_records -> check_in_time, check_out_time จริง
type AttendanceRow = {
  work_date: string;
  status: string | null;
  late_minutes: number;
  early_leave_minutes: number;
  eval_round: number;
  check_in_time: string | null;
  check_out_time: string | null;
  note: string | null;
  hasEnrichedRow: boolean; // ★ ใช้แยก "ยังไม่มีข้อมูลเข้ามาในระบบ (รอข้อมูล)" ออกจาก "มีข้อมูลแล้วและขาดจริง"
};

const LEAVE_LABEL: Record<string, string> = { sick: "ลาป่วย", personal: "ลากิจ", maternity: "ลาคลอด" };

// ═══════════════════════════════════════════════════════════════════════
// คำในหมายเหตุ (note) และเงื่อนไขพิเศษต่าง ๆ
// ═══════════════════════════════════════════════════════════════════════

// ── คำในหมายเหตุที่ "ไม่ถือว่าลา/ขาดงาน" (เช่น กิจกรรมของหน่วยงานภายนอก) — ปรับ/เพิ่มคำได้ตามจริง ──
const EXCUSED_NOTE_KEYWORDS = ["ฉีดพ่นหมอกควัน", "เทศบาล"];
function isExcusedNote(note: string | null | undefined): boolean {
  if (!note) return false;
  return EXCUSED_NOTE_KEYWORDS.some((kw) => note.includes(kw));
}

// ── คำในหมายเหตุที่บ่งชี้ว่า "มาทำงานจริงแต่ไม่ได้สแกนนิ้ว" (ลงชื่อในสมุด ฯลฯ) ──
const NO_SCAN_NOTE_KEYWORDS = ["ลงชื่อ", "ลงลายมือชื่อ", "ไม่สแกน", "ไม่ได้สแกน", "เครื่องสแกนเสีย", "เครื่องขัดข้อง"];
function isNoScanNote(note: string | null | undefined): boolean {
  if (!note) return false;
  return NO_SCAN_NOTE_KEYWORDS.some((kw) => note.includes(kw));
}

// ── คำในหมายเหตุที่บ่งชี้ว่าออกไปราชการ/ประชุม แล้วนับเป็น "กลับตรงเวลา" แม้ไม่ได้สแกนขาออก ──
const MEETING_EXCUSE_KEYWORDS = ["ประชุมครู", "ประชุม", "ราชการ"];
function isMeetingExcuseNote(note: string | null | undefined): boolean {
  if (!note) return false;
  return MEETING_EXCUSE_KEYWORDS.some((kw) => note.includes(kw));
}

// ── ★ ภารกิจนอกสถานที่ (ไปราชการ, ประชุมครู, เยี่ยมบ้านนักเรียน, ทัศนศึกษา, เข้าค่าย)
//    ใช้คำชุดเดียวกับเงื่อนไขที่กำหนดไว้ข้างต้น — เพิ่ม/ลดคำได้ที่นี่ที่เดียว ──
const OFFSITE_MISSION_KEYWORDS = ["ประชุมครู", "ประชุม", "ราชการ", "ทัศนศึกษา", "เข้าค่าย", "เยี่ยมบ้าน"];
function isOffsiteMissionNote(note: string | null | undefined): boolean {
  if (!note) return false;
  return OFFSITE_MISSION_KEYWORDS.some((kw) => note.includes(kw));
}

// ── ★ "ปฏิบัติงานตามภารกิจ" แยกฝั่งตามหมายเหตุ — ไม่ว่าจะสแกนนิ้วหรือไม่ก็ตาม ให้ขึ้นเป็นภารกิจ
//    และไม่นับเป็น มาสาย / กลับก่อน / ไม่สแกน / ขาดงาน ในฝั่งนั้น
//    • ภารกิจเต็มวัน (เช่น "ทัศนศึกษา", "เข้าค่าย")           → ฝั่งเข้า + ฝั่งออก
//    • "ประชุมครู"                                              → เฉพาะฝั่งออก/เวลากลับ (ฝั่งเข้าต้องสแกน/เช็คสายตามปกติ — ดู EVENING_ONLY_EXEMPT_KEYWORDS)
//    • "ไปราชการ (เช้า)" หรือ "ครึ่งเช้า"                         → เฉพาะฝั่งเข้า (ฝั่งออกต้องสแกนตามปกติ)
//    • "ครึ่งบ่าย" หรือ "ขออนุญาตเย็น(ฉุกเฉิน)"                  → เฉพาะฝั่งออก (ฝั่งเข้าต้องสแกนตามปกติ) ──
const MISSION_LABEL = "ปฏิบัติงานตามภารกิจ";
function isMissionInSide(note: string | null | undefined): boolean {
  if (!isOffsiteMissionNote(note)) return false;
  if (isHalfDayAfternoonLeave(note)) return false;
  if (isEveningOnlyExemptNote(note)) return false;
  return true;
}
function isMissionOutSide(note: string | null | undefined): boolean {
  if (!isOffsiteMissionNote(note)) return false;
  if (isHalfDayMorningLeave(note)) return false;
  if (isMorningOnlyExemptNote(note)) return false;
  return true;
}

// ── ★ หมายเหตุที่ระบุว่า "ลา"
//    ห้ามใช้ note.includes("ลา") ตรง ๆ เพราะจะไปชนคำอื่น เช่น "เวลา", "ปลาย", "กลาง", "ตลาด"
//    จึงใช้ (1) คำที่ขึ้นต้นด้วยลา/ใบลา/ขอลา  และ (2) คำว่า "ลา" เดี่ยว ๆ ที่มีช่องว่าง/วงเล็บ/เครื่องหมายคั่นล้อมรอบ ──
const LEAVE_NOTE_KEYWORDS = [
  "ลาป่วย", "ลากิจ", "ลาพัก", "ลาคลอด", "ลาบวช", "ลาอุปสมบท",
  "ลาครึ่ง", "ลาไป", "ลาหยุด", "ลาศึกษา", "ใบลา", "ขอลา",
];
const STANDALONE_LEAVE_REGEX = /(^|[\s()\[\]{}·,.;:\-\/])ลา($|[\s()\[\]{}·,.;:\-\/])/;
function isLeaveNote(note: string | null | undefined): boolean {
  if (!note) return false;
  if (LEAVE_NOTE_KEYWORDS.some((kw) => note.includes(kw))) return true;
  return STANDALONE_LEAVE_REGEX.test(note);
}

// ── ข้อความหมายเหตุที่ระบบเติมให้ เมื่อมีหมายเหตุว่าลา แต่ยังไม่มีการส่งใบลาในระบบ ──
const AWAITING_LEAVE_REMARK = "รอการส่งใบลาในระบบ";

// ── คำในหมายเหตุที่ "ไม่ต้องแสดงสถานะไม่สแกนนิ้ว" ทั้งฝั่งเข้า-ออก
//    เพราะเป็นภารกิจนอกโรงเรียน/มีเหตุสุดวิสัยที่ได้รับอนุญาตแล้ว (รวมผู้ยื่นขอไปและผู้ร่วมเดินทาง) ──
const NO_SCAN_EXEMPT_KEYWORDS = [
  "ประชุมครู",
  "ประชุม",
  "ราชการ",
  "ทัศนศึกษา",
  "เข้าค่าย",
  "ลากิจ",
  "ลาป่วย",
  "ไฟดับ",
  "เทศบาล",
  "ฉีดพ่นหมอกควัน",
];
function isNoScanExemptNote(note: string | null | undefined): boolean {
  if (!note) return false;
  return NO_SCAN_EXEMPT_KEYWORDS.some((kw) => note.includes(kw));
}

// ── ขออนุญาตออกก่อนเวลา ไม่เกิน 3 ชม. ก่อน 16.30 น. (คือตั้งแต่ 13.30 น. เป็นต้นไป) ไม่ถือว่า "กลับก่อน" ──
const EARLY_LEAVE_PERMIT_KEYWORDS = ["ขออนุญาตออกก่อน", "ขออนุญาต ออกก่อน", "ออกก่อนเวลา"];
function isEarlyLeavePermitNote(note: string | null | undefined): boolean {
  if (!note) return false;
  return EARLY_LEAVE_PERMIT_KEYWORDS.some((kw) => note.includes(kw));
}

// ── ขออนุญาต(เช้า): สแกนนิ้วช้ากว่า 07.45 น. แต่ไม่เกิน 08.45 น. ไม่ถือว่า "มาสาย" ──
const MORNING_LATE_PERMIT_KEYWORDS = ["ขออนุญาต(เช้า)", "ขออนุญาต (เช้า)", "ขออนุญาตเช้า"];
function isMorningLatePermitNote(note: string | null | undefined): boolean {
  if (!note) return false;
  return MORNING_LATE_PERMIT_KEYWORDS.some((kw) => note.includes(kw));
}

// ── เยี่ยมบ้าน: กลับก่อนเวลา 16.30 น. ไม่ถือว่า "กลับก่อนเวลา" ──
const HOME_VISIT_KEYWORDS = ["เยี่ยมบ้าน"];
function isHomeVisitNote(note: string | null | undefined): boolean {
  if (!note) return false;
  return HOME_VISIT_KEYWORDS.some((kw) => note.includes(kw));
}

// ── ลาครึ่งวัน: ใช้ร่วมกับ ไปราชการ/ลากิจ/ลาป่วย — ลาครึ่งเช้าต้องสแกน "กลับ" ตามปกติ (ไม่นับสแกนมา)
//    ลาครึ่งบ่ายต้องสแกน "เข้า" ตามปกติ (ไม่นับสแกนกลับ) ──
const HALF_DAY_MORNING_KEYWORDS = ["ครึ่งเช้า", "ครึ่งวันเช้า"];
const HALF_DAY_AFTERNOON_KEYWORDS = ["ครึ่งบ่าย", "ครึ่งวันบ่าย"];
function isHalfDayMorningLeave(note: string | null | undefined): boolean {
  if (!note) return false;
  return HALF_DAY_MORNING_KEYWORDS.some((kw) => note.includes(kw));
}
function isHalfDayAfternoonLeave(note: string | null | undefined): boolean {
  if (!note) return false;
  return HALF_DAY_AFTERNOON_KEYWORDS.some((kw) => note.includes(kw));
}

// ── ไปประกอบพิธีทางศาสนา: ต้องมีใบลากิจอนุมัติแล้วตรงวันที่ + ไม่มีเวลาเข้า-ออก ถึงจะนับเป็นสถานะนี้ ──
const RELIGIOUS_CEREMONY_KEYWORDS = ["ไปประกอบพิธีทางศาสนา", "ลาไปประกอบพิธี"];
function isReligiousCeremonyNote(note: string | null | undefined): boolean {
  if (!note) return false;
  return RELIGIOUS_CEREMONY_KEYWORDS.some((kw) => note.includes(kw));
}

// ── ยกเว้นเฉพาะฝั่งเข้า (เช้า) เท่านั้น — ฝั่งออก/บ่ายยังต้องสแกนออกตามปกติ (ไม่ยกเว้น)
//    ต้องเช็คคำเฉพาะเจาะจงเหล่านี้ "ก่อน" คำกว้างอย่าง "ราชการ"/"ประชุม" เสมอ ──
const MORNING_ONLY_EXEMPT_KEYWORDS = ["ไปราชการ (เช้า)", "ไปราชการ(เช้า)", "ขออนุญาตเช้า(ฉุกเฉิน)", "ขออนุญาตเช้า (ฉุกเฉิน)"];
function isMorningOnlyExemptNote(note: string | null | undefined): boolean {
  if (!note) return false;
  return MORNING_ONLY_EXEMPT_KEYWORDS.some((kw) => note.includes(kw));
}

// ── ยกเว้นเฉพาะฝั่งออก (เย็น) เท่านั้น — ฝั่งเข้า/เช้ายังต้องสแกนเข้าตามปกติ (ไม่ยกเว้น)
//    ★ "ประชุมครู" ตั้งใจให้ขึ้น "ปฏิบัติงานตามภารกิจ" เฉพาะฝั่งเวลากลับเท่านั้น ส่วนเวลามาให้เช็คตามปกติ (สาย/ไม่สแกนมา ตามจริง) ──
const EVENING_ONLY_EXEMPT_KEYWORDS = ["ขออนุญาตเย็น(ฉุกเฉิน)", "ขออนุญาตเย็น (ฉุกเฉิน)", "ประชุมครู"];
function isEveningOnlyExemptNote(note: string | null | undefined): boolean {
  if (!note) return false;
  return EVENING_ONLY_EXEMPT_KEYWORDS.some((kw) => note.includes(kw));
}

// ── แปลงเวลา "HH:mm[:ss]" เป็นจำนวนนาที เพื่อใช้เทียบช่วงเวลาที่ได้รับอนุญาตพิเศษ ──
function timeToMinutes(t: string | null | undefined): number | null {
  if (!t) return null;
  const parts = t.split(":");
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

const STANDARD_END_MINUTES = 16 * 60 + 30; // 16.30 น.
const MORNING_LATE_PERMIT_START_MINUTES = 7 * 60 + 45; // 07.45 น.
const MORNING_LATE_PERMIT_END_MINUTES = 8 * 60 + 45; // 08.45 น.
const EARLY_LEAVE_PERMIT_START_MINUTES = STANDARD_END_MINUTES - 3 * 60; // 13.30 น. (ก่อน 16.30 ไม่เกิน 3 ชม.)

// ── เช็คว่าเวลาเข้าอยู่ในช่วงที่ "ขออนุญาต(เช้า)" คุ้มครอง (ช้ากว่า 07.45 แต่ไม่เกิน 08.45) ──
function withinMorningLatePermitWindow(checkInTime: string | null | undefined): boolean {
  const mins = timeToMinutes(checkInTime);
  if (mins === null) return false;
  return mins > MORNING_LATE_PERMIT_START_MINUTES && mins <= MORNING_LATE_PERMIT_END_MINUTES;
}

// ── เช็คว่าเวลาออกอยู่ในช่วงที่ "ขออนุญาตออกก่อน" คุ้มครอง (13.30 - 16.30 น.) ──
function withinEarlyLeavePermitWindow(checkOutTime: string | null | undefined): boolean {
  const mins = timeToMinutes(checkOutTime);
  if (mins === null) return false;
  return mins >= EARLY_LEAVE_PERMIT_START_MINUTES && mins <= STANDARD_END_MINUTES;
}

// ── เช็คว่าเวลาออกอยู่ก่อนเวลาเลิกงานมาตรฐาน (16.30 น.) — ใช้กับกรณี "เยี่ยมบ้าน" ──
function isBeforeStandardEndTime(checkOutTime: string | null | undefined): boolean {
  const mins = timeToMinutes(checkOutTime);
  if (mins === null) return false;
  return mins <= STANDARD_END_MINUTES;
}

// ── รวมเป็นฟังก์ชันเดียว: เวลาออกนี้ควรนับเป็น "กลับตรงเวลา" (ไม่ใช่กลับก่อน) หรือไม่ ตามหมายเหตุ/เงื่อนไขที่กำหนดไว้เท่านั้น
//    ★ ภารกิจนอกสถานที่ที่ครอบคลุมฝั่งออก (ทัศนศึกษา/ราชการ/ประชุม/เข้าค่าย/เยี่ยมบ้าน) ⇒ ไม่นับกลับก่อน แม้สแกนนิ้วตอนกลับมาถึงโรงเรียน
//    ★ ขออนุญาตออกก่อน ⇒ ไม่นับกลับก่อนเมื่อออกช่วง 13.30–16.30 น. ── 
function isEarlyLeaveExempted(note: string | null | undefined, checkOutTime: string | null | undefined): boolean {
  if (isMissionOutSide(note)) return true;
  if (isEarlyLeavePermitNote(note) && withinEarlyLeavePermitWindow(checkOutTime)) return true;
  if (isHomeVisitNote(note) && isBeforeStandardEndTime(checkOutTime)) return true;
  return false;
}

// ── รวมเป็นฟังก์ชันเดียว: เวลาเข้านี้ควรนับว่า "มาปฏิบัติงาน" (ไม่ใช่มาสาย) หรือไม่ ตามเงื่อนไขที่ขออนุญาตไว้ ──
//    ★ ภารกิจนอกสถานที่ที่ครอบคลุมฝั่งเข้า ⇒ ไม่นับมาสาย แม้สแกนนิ้วเลยเวลา
function isMorningLateExempted(note: string | null | undefined, checkInTime: string | null | undefined): boolean {
  if (isMissionInSide(note)) return true;
  return isMorningLatePermitNote(note) && withinMorningLatePermitWindow(checkInTime);
}

// ── ไม่แสดง "ไม่สแกนมา" ฝั่งเข้า เมื่อหมายเหตุเข้าเงื่อนไขยกเว้น
//    ยกเว้น: ลาครึ่งบ่าย (ช่วงเช้ายังต้องสแกนเข้าปกติ) และ "ยกเว้นเฉพาะเย็น" (ฝั่งเช้ายังต้องสแกนเข้าปกติ) ──
function isNoScanInExempted(note: string | null | undefined): boolean {
  if (!note) return false;
  if (isHalfDayAfternoonLeave(note)) return false;
  if (isEveningOnlyExemptNote(note)) return false;
  return isNoScanExemptNote(note) || isMorningOnlyExemptNote(note);
}

// ── ไม่แสดง "ไม่สแกนกลับ" ฝั่งออก เมื่อหมายเหตุเข้าเงื่อนไขยกเว้น
//    ยกเว้น: ลาครึ่งเช้า (ช่วงบ่ายยังต้องสแกนออกปกติ) และ "ยกเว้นเฉพาะเช้า" (ฝั่งบ่ายยังต้องสแกนออกปกติ) ──
function isNoScanOutExempted(note: string | null | undefined): boolean {
  if (!note) return false;
  if (isHalfDayMorningLeave(note)) return false;
  if (isMorningOnlyExemptNote(note)) return false;
  return isNoScanExemptNote(note) || isEveningOnlyExemptNote(note);
}

// ── ตัดสินว่า "ไม่สแกนมา" (checkIn ขาดหาย) — เข้าเงื่อนไขนี้เมื่อไม่มีเวลาเข้า, ไม่ได้ลา,
//    ไม่เข้าเงื่อนไขยกเว้น และไม่มีหมายเหตุเลย หรือมีหมายเหตุที่บ่งชี้ว่ามาทำงานจริงแต่ไม่ได้สแกน ──
function isNoScanIn(row: { check_in_time: string | null; note: string | null; status: string | null }, onLeave: boolean): boolean {
  if (row.check_in_time) return false;
  if (onLeave || row.status === "leave") return false;
  if (isMissionInSide(row.note)) return false;
  if (isNoScanInExempted(row.note)) return false;
  if (!row.note) return true;
  return isNoScanNote(row.note);
}

// ── ตัดสินว่า "ไม่สแกนกลับ" (checkOut ขาดหาย) — เงื่อนไขเดียวกันฝั่งขาออก (ยกเว้นกรณีหมายเหตุประชุม/ราชการ ฯลฯ) ──
function isNoScanOut(row: { check_out_time: string | null; note: string | null; status: string | null }, onLeave: boolean): boolean {
  if (row.check_out_time) return false;
  if (onLeave || row.status === "leave") return false;
  if (isMissionOutSide(row.note)) return false; // ภารกิจนอกสถานที่ ไม่ใช่ไม่สแกน
  if (isNoScanOutExempted(row.note)) return false;
  if (!row.note) return true;
  return isNoScanNote(row.note);
}

// ── ตัดสินว่าวันนี้เป็น "ไปประกอบพิธีทางศาสนา" หรือไม่ — ต้องไม่มีเวลาเข้า-ออกทั้งคู่, ไม่ได้ลาในระบบทั่วไป (จะถูก override เป็นสถานะนี้แทน),
//    note ตรงคำที่กำหนด และวันนั้นต้องมีใบลากิจ (personal) ที่อนุมัติแล้วครอบคลุมวันที่นี้ ──
function isReligiousCeremonyDay(
  row: { check_in_time: string | null; check_out_time: string | null; note: string | null },
  hasApprovedPersonalLeave: boolean
): boolean {
  if (row.check_in_time || row.check_out_time) return false;
  if (!isReligiousCeremonyNote(row.note)) return false;
  return hasApprovedPersonalLeave;
}

// ═══════════════════════════════════════════════════════════════════════
// ★ ตัวตัดสินสถานะรายวันกลาง — ใช้ร่วมกันทั้งมุมมองรายวัน / ตารางรายเดือน / สถิติรายเดือน-เทอม-ปีงบ
//   เพื่อให้ตัวเลขสถิติตรงกับสิ่งที่แสดงในตารางเสมอ
// ═══════════════════════════════════════════════════════════════════════
type DayCtx = {
  onLeave: boolean; // มีใบลา "อนุมัติแล้ว" ครอบคลุมวันนี้
  hasPendingLeave: boolean; // มีใบลาที่ยื่นแล้วแต่ยัง "รออนุมัติ" ครอบคลุมวันนี้
  isReligious: boolean; // เป็นวัน "ไปประกอบพิธีทางศาสนา"
};
type DayRowLike = {
  note: string | null;
  status: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  hasEnrichedRow: boolean;
};

// ── หมายเหตุ/สถานะบอกว่า "ลา" แต่ยังไม่มีใบลาในระบบเลย (ทั้งอนุมัติแล้วและรออนุมัติ) ──
//    ภารกิจนอกสถานที่ (ราชการ/ประชุม/ทัศนศึกษา ฯลฯ) ไม่ใช่การลา จึงไม่เข้าเงื่อนไขนี้
function needsLeaveDocument(row: DayRowLike, ctx: DayCtx): boolean {
  if (!row.hasEnrichedRow) return false;
  if (ctx.onLeave || ctx.hasPendingLeave || ctx.isReligious) return false;
  if (isOffsiteMissionNote(row.note)) return false;
  return isLeaveNote(row.note) || row.status === "leave";
}

// ── วันนี้เป็น "ลาที่ยังไม่ได้ส่งใบลา" (ไม่มีเวลาเข้า-ออกเลย) ⇒ นับเป็นขาดงาน + หมายเหตุรอการส่งใบลาในระบบ ──
function isUnfiledLeaveDay(row: DayRowLike, ctx: DayCtx): boolean {
  if (row.check_in_time || row.check_out_time) return false;
  return needsLeaveDocument(row, ctx);
}

// ── "ขาดงาน" — ไม่มีเวลาเข้า-ออกเลย ไม่ได้ลา ไม่ใช่ไปประกอบพิธี ไม่ใช่ภารกิจนอกสถานที่/ยกเว้น/ไม่สแกน
//    (ไม่รวมวันหยุดเสาร์-อาทิตย์/วันหยุดราชการ — ผู้เรียกต้องกรองเอง) ──
function isAbsentDay(row: DayRowLike, ctx: DayCtx): boolean {
  if (!row.hasEnrichedRow) return false;
  if (ctx.onLeave || ctx.isReligious) return false;
  if (row.check_in_time || row.check_out_time) return false;
  if (isUnfiledLeaveDay(row, ctx)) return true; // หมายเหตุว่าลา แต่ไม่มีใบลา ⇒ ขาดงาน
  if (row.status === "leave") return false; // มีใบลาที่รออนุมัติอยู่ ⇒ ไม่นับขาด
  if (!row.note) return false; // ไม่มีหมายเหตุเลย ⇒ ถือเป็นไม่สแกน ต้องรอการยืนยัน
  if (isOffsiteMissionNote(row.note)) return false; // ภารกิจนอกสถานที่ ⇒ ไม่ใช่ขาดงาน
  if (isNoScanNote(row.note)) return false;
  if (isMeetingExcuseNote(row.note) && !isHalfDayMorningLeave(row.note) && !isMorningOnlyExemptNote(row.note)) return false;
  if (isNoScanInExempted(row.note) || isNoScanOutExempted(row.note)) return false;
  return true;
}

// ── สถานะ "ที่มีผลจริง" หลังหักข้อยกเว้นจากหมายเหตุแล้ว — ใช้นับสถิติ มาสาย/กลับก่อน/กลับตรงเวลา ──
function effectiveStatus(r: { status: string | null; note: string | null; check_in_time: string | null; check_out_time: string | null }): string | null {
  const s = r.status;
  if (s !== "present" && s !== "late" && s !== "left_early" && s !== "late_and_left_early") return s;
  const late = (s === "late" || s === "late_and_left_early") && !isMorningLateExempted(r.note, r.check_in_time);
  const early = (s === "left_early" || s === "late_and_left_early") && !isEarlyLeaveExempted(r.note, r.check_out_time);
  if (late && early) return "late_and_left_early";
  if (late) return "late";
  if (early) return "left_early";
  return "present";
}

const MONTH_LABEL: Record<number, string> = {
  1: "ม.ค.", 2: "ก.พ.", 3: "มี.ค.", 4: "เม.ย.", 5: "พ.ค.", 6: "มิ.ย.",
  7: "ก.ค.", 8: "ส.ค.", 9: "ก.ย.", 10: "ต.ค.", 11: "พ.ย.", 12: "ธ.ค.",
};
const FY_MONTHS = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9];

// คำนวณปี ค.ศ. ของ "เดือนปีงบ" (10-12 อยู่ปีก่อนหน้าของ Jan-Sep) โดยอิงจากปีงบปัจจุบัน
function calendarYearForFiscalMonth(month: number) {
  const fy = currentFiscalYear();
  const baseYear = fy - 543; // ปี ค.ศ. ของช่วง ม.ค.-ก.ย. ของปีงบนี้
  return month >= 10 ? baseYear - 1 : baseYear;
}

// ช่วงวันที่ (ค.ศ.) ของปีงบ ต.ค. ปีก่อนหน้า -> ก.ย. ปีปัจจุบัน — ใช้ query ตารางที่ไม่มีคอลัมน์ fiscal_year
function fiscalYearDateRange(fy: number) {
  const baseYear = fy - 543;
  const start = `${baseYear - 1}-10-01`;
  const end = `${baseYear}-09-30`;
  return { start, end };
}

// แปลงเวลาแบบ "07:42:00" หรือ "07:42" -> "07.42"
function formatTimeHHmm(t?: string | null): string | null {
  if (!t) return null;
  const parts = t.split(":");
  if (parts.length < 2) return t;
  return `${parts[0].padStart(2, "0")}.${parts[1].padStart(2, "0")}`;
}

function toDateInputValue(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// ── เสาร์-อาทิตย์ ("YYYY-MM-DD") ──
function isWeekendDateStr(dateStr: string): boolean {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return dow === 0 || dow === 6;
}

// ── ★ สถิติตามปฏิทินของเดือนที่กำหนด:
//    workingDays = จำนวนวันทำงานรวมทั้งเดือน (ไม่รวมเสาร์-อาทิตย์และวันหยุดราชการ)
//    pendingDays = จำนวนวันทำงานที่ผ่านมาแล้ว (รวมวันนี้) ที่ยังไม่มีข้อมูลเข้าระบบ และไม่ได้ลาอนุมัติแล้ว ──
function calcMonthCalendarStats(
  m: number,
  holidayMap: HolidayMap,
  attendanceByDate: Map<string, AttendanceRow>,
  onLeaveDates: Set<string>,
  todayStr: string
) {
  const year = calendarYearForFiscalMonth(m);
  const daysInMonth = new Date(year, m, 0).getDate();
  let workingDays = 0;
  let pendingDays = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, m - 1, day);
    const dow = date.getDay();
    if (dow === 0 || dow === 6) continue;
    const dateStr = toDateInputValue(date);
    if (isHoliday(dateStr, holidayMap)) continue;
    workingDays++;
    if (dateStr > todayStr) continue;
    if (onLeaveDates.has(dateStr)) continue;
    if (!attendanceByDate.get(dateStr)?.hasEnrichedRow) pendingDays++;
  }
  return { workingDays, pendingDays };
}

// สีตามสถานะ: เขียว = ปกติ, ส้ม = สาย/กลับก่อน, แดง = ไม่ได้ลงเวลา/ขาด, เทา = เป็นกลาง/รอข้อมูล, ม่วง = ไม่สแกน, ฟ้า = ลา
type Tone = "green" | "orange" | "red" | "slate" | "purple" | "blue";
const TONE_CLASSES: Record<Tone, { bg: string; text: string; iconBg: string }> = {
  green: { bg: "bg-emerald-50", text: "text-emerald-600", iconBg: "bg-emerald-100 text-emerald-600" },
  orange: { bg: "bg-orange-50", text: "text-orange-600", iconBg: "bg-orange-100 text-orange-600" },
  red: { bg: "bg-rose-50", text: "text-rose-600", iconBg: "bg-rose-100 text-rose-600" },
  slate: { bg: "bg-slate-50", text: "text-slate-500", iconBg: "bg-slate-100 text-slate-500" },
  purple: { bg: "bg-violet-50", text: "text-violet-600", iconBg: "bg-violet-100 text-violet-600" },
  blue: { bg: "bg-blue-50", text: "text-blue-600", iconBg: "bg-blue-100 text-blue-600" },
};

// ── ดึง "สถานะ" รายวันจาก view (status, late/early minutes, note, leave) ──
async function fetchEnrichedAttendance(supabase: any, userId: string, fy: number): Promise<Map<string, any>> {
  const { data, error } = await supabase
    .from("v_attendance_enriched")
    .select("work_date,status,late_minutes,early_leave_minutes,eval_round,note,leave_type,leave_reason")
    .eq("user_id", userId)
    .eq("fiscal_year", fy);
  const map = new Map<string, any>();
  if (error || !data) return map;
  data.forEach((r: any) => map.set(String(r.work_date).slice(0, 10), r));
  return map;
}

// ── ดึงเวลาเข้า-ออกจริงจาก teacher_attendance_records ──
async function fetchAttendanceTimes(supabase: any, userId: string, fy: number): Promise<Map<string, any>> {
  const { start, end } = fiscalYearDateRange(fy);
  const { data, error } = await supabase
    .from("teacher_attendance_records")
    .select("work_date,check_in_time,check_out_time,note,device_code")
    .eq("user_id", userId)
    .gte("work_date", start)
    .lte("work_date", end);
  const map = new Map<string, any>();
  if (error || !data) return map;
  data.forEach((r: any) => map.set(String(r.work_date).slice(0, 10), r));
  return map;
}

// ── เทียบข้อความหมายเหตุแบบ "ตัดช่องว่างหัวท้าย + ไม่สนตัวพิมพ์เล็กใหญ่" เพื่อใช้ตัดข้อความซ้ำ ──
function normalizeNoteText(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

// ── รวมชิ้นส่วนหมายเหตุจากหลายแหล่ง (leave_reason, note ของ enriched, note ของเครื่องสแกน)
//    โดยตัดข้อความที่ซ้ำกัน (คำเดียวกันเป๊ะ หรือชิ้นหนึ่งเป็นส่วนหนึ่งของอีกชิ้น) ออก ไม่ให้ขึ้นซ้ำ ──
function dedupeNoteParts(parts: (string | null | undefined)[]): string[] {
  const cleaned = parts.map((p) => (p ?? "").trim()).filter(Boolean);
  const result: string[] = [];
  const seen: string[] = []; // เก็บ normalized text ของสิ่งที่เก็บไว้แล้ว
  for (const part of cleaned) {
    const norm = normalizeNoteText(part);
    const isDuplicate = seen.some((s) => s === norm || s.includes(norm) || norm.includes(s));
    if (isDuplicate) continue;
    result.push(part);
    seen.push(norm);
  }
  return result;
}

// ── รวม 2 แหล่งข้อมูลเป็น AttendanceRow เดียว โดยยึด union ของวันที่ทั้งสองฝั่ง ──
function mergeAttendance(enrichedMap: Map<string, any>, timesMap: Map<string, any>): AttendanceRow[] {
  const allDates = new Set<string>([...enrichedMap.keys(), ...timesMap.keys()]);
  return Array.from(allDates).map((date) => {
    const e = enrichedMap.get(date);
    const t = timesMap.get(date);
    // ★ ตัดหมายเหตุที่ซ้ำกันออก ป้องกันข้อความ "ขึ้น 2 รอบ" เมื่อ leave_reason/note/note เครื่องสแกน มีข้อความเดียวกัน
    const noteParts = dedupeNoteParts([e?.leave_reason, e?.note, t?.note]);
    return {
      work_date: date,
      status: e?.status ?? null,
      late_minutes: e?.late_minutes ?? 0,
      early_leave_minutes: e?.early_leave_minutes ?? 0,
      eval_round: e?.eval_round ?? 0,
      check_in_time: t?.check_in_time ?? null,
      check_out_time: t?.check_out_time ?? null,
      note: noteParts.length ? noteParts.join(" · ") : null,
      hasEnrichedRow: !!e,
    };
  });
}

// ── ดึงวันที่ที่มีใบลาอนุมัติแล้ว เพื่อใช้ตัดสินว่าวันที่ไม่ลงเวลาเป็น "ลาในระบบแล้ว" ไม่ใช่ "ขาดงาน"
async function fetchApprovedLeaveDates(supabase: any, userId: string): Promise<Set<string>> {
  try {
    const { data, error } = await supabase
      .from("leave_requests")
      .select("start_date,end_date,status")
      .eq("user_id", userId)
      .eq("status", "approved");
    if (error || !data) return new Set();
    const set = new Set<string>();
    data.forEach((r: any) => {
      if (!r.start_date || !r.end_date) return;
      const cursor = new Date(r.start_date);
      const end = new Date(r.end_date);
      while (cursor <= end) {
        set.add(toDateInputValue(cursor));
        cursor.setDate(cursor.getDate() + 1);
      }
    });
    return set;
  } catch {
    return new Set();
  }
}

async function fetchMyAwards(supabase: any, me: { id: string; first_name: string; last_name: string }) {
  const sel = "recipient_user_id, recipient_name, award:awards(id,title,award_level,date_received)";

  const byId = await supabase.from("award_recipients").select(sel).eq("recipient_user_id", me.id);
  if (byId.error) console.error("awards by id:", byId.error.message);

  const fn = (me.first_name || "").trim();
  const ln = (me.last_name || "").trim();
  let byName: any = { data: [] };
  if (fn && ln) {
    byName = await supabase.from("award_recipients").select(sel).ilike("recipient_name", `%${fn}%${ln}%`);
    if (byName.error) console.error("awards by name:", byName.error.message);
  }

  const seen = new Set<string>();
  return [...(byId.data || []), ...(byName.data || [])].filter((r: any) => {
    const aid = r.award?.id;
    if (!aid || seen.has(aid)) return false;
    seen.add(aid);
    return true;
  });
}

// ── ★ ดึงวันที่ที่มีใบลา "ยื่นแล้วแต่ยังรออนุมัติ" — ใช้แยกออกจากกรณี "ไม่มีการส่งใบลาในระบบเลย"
//    (ถ้ายื่นแล้วแต่ยังไม่อนุมัติ จะไม่ขึ้น "รอการส่งใบลาในระบบ") ──
async function fetchPendingLeaveDates(supabase: any, userId: string): Promise<Set<string>> {
  try {
    const { data, error } = await supabase
      .from("leave_requests")
      .select("start_date,end_date,status")
      .eq("user_id", userId)
      .eq("status", "pending");
    if (error || !data) return new Set();
    const set = new Set<string>();
    data.forEach((r: any) => {
      if (!r.start_date || !r.end_date) return;
      const cursor = new Date(r.start_date);
      const end = new Date(r.end_date);
      while (cursor <= end) {
        set.add(toDateInputValue(cursor));
        cursor.setDate(cursor.getDate() + 1);
      }
    });
    return set;
  } catch {
    return new Set();
  }
}

// ── ดึงวันที่ที่มี "ใบลากิจ" (personal) อนุมัติแล้วโดยเฉพาะ — ใช้เช็คเงื่อนไข "ไปประกอบพิธีทางศาสนา" ──
async function fetchApprovedPersonalLeaveDates(supabase: any, userId: string): Promise<Set<string>> {
  try {
    const { data, error } = await supabase
      .from("leave_requests")
      .select("start_date,end_date,status,leave_type")
      .eq("user_id", userId)
      .eq("status", "approved")
      .eq("leave_type", "personal");
    if (error || !data) return new Set();
    const set = new Set<string>();
    data.forEach((r: any) => {
      if (!r.start_date || !r.end_date) return;
      const cursor = new Date(r.start_date);
      const end = new Date(r.end_date);
      while (cursor <= end) {
        set.add(toDateInputValue(cursor));
        cursor.setDate(cursor.getDate() + 1);
      }
    });
    return set;
  } catch {
    return new Set();
  }
}

// ── รวมข้อความหมายเหตุ + สถานะการลาในระบบ (ตัดข้อความซ้ำอีกชั้น กันกรณี note มีคำว่า "ลาในระบบแล้ว" ติดมาแล้ว)
//    ★ awaitingLeaveDoc = true ⇒ เติม "รอการส่งใบลาในระบบ" (เติมหลังตัดซ้ำ เพราะคำว่า "ลา" ใน note
//      อาจไปเป็นส่วนหนึ่งของข้อความนี้แล้วถูกตัดทิ้งโดยไม่ตั้งใจ) ──
function buildRemark(note: string | null | undefined, onLeave: boolean, awaitingLeaveDoc: boolean = false): string | null {
  const parts = dedupeNoteParts([note]);
  if (onLeave && !parts.some((p) => p.includes("ลาในระบบแล้ว"))) parts.push("ลาในระบบแล้ว");
  if (awaitingLeaveDoc && !parts.some((p) => p.includes(AWAITING_LEAVE_REMARK))) parts.push(AWAITING_LEAVE_REMARK);
  return parts.length ? parts.join(" · ") : null;
}

// ── สถานะกล่อง "มา" มุมมองรายวัน ──
function dayCheckInInfo(row: AttendanceRow | null | undefined, onLeave: boolean, isReligiousCeremony: boolean) {
  // ★ ภารกิจนอกสถานที่ (ฝั่งเข้า): ไม่ว่าจะสแกนนิ้วหรือไม่ ขึ้น "ปฏิบัติงานตามภารกิจ" เสมอ (ถ้ามีเวลาสแกนก็แสดงเวลาไว้ แต่ไม่นับสาย)
  if (row?.check_in_time && isMissionInSide(row.note)) {
    return { time: formatTimeHHmm(row.check_in_time), label: MISSION_LABEL, tone: "green" as Tone };
  }
  if (!row?.check_in_time) {
    // ลำดับความสำคัญ: ไปประกอบพิธีทางศาสนา > ลา > ยกเว้นเฉพาะเช้า > ยกเว้นตามภารกิจ (เต็มวัน) > ไม่สแกน > ไม่ได้ลงเวลา
    if (isReligiousCeremony) {
      return { time: null as string | null, label: "ไปประกอบพิธีทางศาสนา", tone: "blue" as Tone };
    }
    if (onLeave || row?.status === "leave") {
      return { time: null as string | null, label: "ลา", tone: "blue" as Tone };
    }
    if (isMorningOnlyExemptNote(row?.note) || isMissionInSide(row?.note)) {
      return { time: null as string | null, label: MISSION_LABEL, tone: "green" as Tone };
    }
    if (isNoScanInExempted(row?.note)) {
      return { time: null as string | null, label: MISSION_LABEL, tone: "green" as Tone };
    }
    if (isNoScanIn({ check_in_time: row?.check_in_time ?? null, note: row?.note ?? null, status: row?.status ?? null }, onLeave)) {
      return { time: null as string | null, label: "ไม่สแกนมา", tone: "purple" as Tone };
    }
    return { time: null as string | null, label: "ไม่ได้ลงเวลาเข้า", tone: "red" as Tone };
  }
  const isLateRaw = row.status === "late" || row.status === "late_and_left_early";
  const isLate = isLateRaw && !isMorningLateExempted(row.note, row.check_in_time);
  return {
    time: formatTimeHHmm(row.check_in_time),
    label: isLate ? `มาปฏิบัติงานสาย${row.late_minutes ? ` (${row.late_minutes} นาที)` : ""}` : "มาปฏิบัติงาน",
    tone: (isLate ? "orange" : "green") as Tone,
  };
}

// ── สถานะกล่อง "กลับ" มุมมองรายวัน ──
function dayCheckOutInfo(row: AttendanceRow | null | undefined, onLeave: boolean, isReligiousCeremony: boolean) {
  // ★ ภารกิจนอกสถานที่ (ฝั่งออก): ไม่ว่าจะสแกนนิ้วหรือไม่ ขึ้น "ปฏิบัติงานตามภารกิจ" เสมอ (ถ้ามีเวลาสแกนก็แสดงเวลาไว้ แต่ไม่นับกลับก่อน)
  if (row?.check_out_time && isMissionOutSide(row.note)) {
    return { time: formatTimeHHmm(row.check_out_time), label: MISSION_LABEL, tone: "green" as Tone };
  }
  if (!row?.check_out_time) {
    // ลำดับความสำคัญ: ไปประกอบพิธีทางศาสนา > ลา > ประชุม/ราชการ (กลับตรงเวลา) > ยกเว้นเฉพาะเย็น > ยกเว้นตามภารกิจ (เต็มวัน) > ไม่สแกน > ไม่ได้ลงเวลา
    if (isReligiousCeremony) {
      return { time: null as string | null, label: "ไปประกอบพิธีทางศาสนา", tone: "blue" as Tone };
    }
    if (onLeave || row?.status === "leave") {
      return { time: null as string | null, label: "ลา", tone: "blue" as Tone };
    }
    if (isMissionOutSide(row?.note)) {
      return { time: null as string | null, label: MISSION_LABEL, tone: "green" as Tone };
    }
    if (isEveningOnlyExemptNote(row?.note)) {
      return { time: null as string | null, label: MISSION_LABEL, tone: "green" as Tone };
    }
    if (isNoScanOutExempted(row?.note)) {
      return { time: null as string | null, label: MISSION_LABEL, tone: "green" as Tone };
    }
    if (isNoScanOut({ check_out_time: row?.check_out_time ?? null, note: row?.note ?? null, status: row?.status ?? null }, onLeave)) {
      return { time: null as string | null, label: "ไม่สแกนกลับ", tone: "purple" as Tone };
    }
    return { time: null as string | null, label: "ไม่ได้ลงเวลากลับ", tone: "red" as Tone };
  }
  const isEarlyRaw = row.status === "left_early" || row.status === "late_and_left_early";
  const isEarly = isEarlyRaw && !isEarlyLeaveExempted(row.note, row.check_out_time);
  return {
    time: formatTimeHHmm(row.check_out_time),
    label: isEarly ? `กลับก่อนเวลา${row.early_leave_minutes ? ` (${row.early_leave_minutes} นาที)` : ""}` : "กลับตรงเวลา",
    tone: (isEarly ? "orange" : "green") as Tone,
  };
}

// ── สถานะ "เวลาเข้า" มุมมองรายเดือน ──
function monthlyCheckInStatus(
  row: { check_in_time: string | null; status: string | null; late_minutes: number; note: string | null },
  onLeave: boolean,
  isReligiousCeremony: boolean
) {
  if (row.check_in_time && isMissionInSide(row.note)) return { text: "ตามภารกิจ", tone: "green" as Tone };
  if (!row.check_in_time) {
    if (isReligiousCeremony) return { text: "ไปประกอบพิธี", tone: "blue" as Tone };
    if (onLeave || row.status === "leave") return { text: "ลา", tone: "blue" as Tone };
    if (isMorningOnlyExemptNote(row.note) || isMissionInSide(row.note)) return { text: "ตามภารกิจ", tone: "green" as Tone };
    if (isNoScanInExempted(row.note)) return { text: "ตามภารกิจ", tone: "green" as Tone };
    if (isNoScanIn(row, onLeave)) return { text: "ไม่สแกนมา", tone: "purple" as Tone };
    return { text: "ไม่ลงเวลา", tone: "red" as Tone };
  }
  const isLateRaw = row.status === "late" || row.status === "late_and_left_early";
  const isLate = isLateRaw && !isMorningLateExempted(row.note, row.check_in_time);
  if (isLate) return { text: `สาย${row.late_minutes ? ` ${row.late_minutes} นาที` : ""}`, tone: "orange" as Tone };
  return { text: "มาปฏิบัติงาน", tone: "green" as Tone };
}

// ── สถานะ "เวลาออก" มุมมองรายเดือน ──
function monthlyCheckOutStatus(
  row: { check_out_time: string | null; status: string | null; note: string | null },
  onLeave: boolean,
  isReligiousCeremony: boolean
) {
  if (row.check_out_time && isMissionOutSide(row.note)) return { text: "ตามภารกิจ", tone: "green" as Tone };
  if (!row.check_out_time) {
    if (isReligiousCeremony) return { text: "ไปประกอบพิธี", tone: "blue" as Tone };
    if (onLeave || row.status === "leave") return { text: "ลา", tone: "blue" as Tone };
    if (isMissionOutSide(row.note)) return { text: "ตามภารกิจ", tone: "green" as Tone };
    if (isEveningOnlyExemptNote(row.note)) return { text: "ตามภารกิจ", tone: "green" as Tone };
    if (isNoScanOutExempted(row.note)) return { text: "ตามภารกิจ", tone: "green" as Tone };
    if (isNoScanOut(row, onLeave)) return { text: "ไม่สแกนกลับ", tone: "purple" as Tone };
    return { text: "ยังไม่ออกงาน", tone: "slate" as Tone };
  }
  const isEarlyRaw = row.status === "left_early" || row.status === "late_and_left_early";
  const isEarly = isEarlyRaw && !isEarlyLeaveExempted(row.note, row.check_out_time);
  if (isEarly) return { text: "กลับก่อนเวลา", tone: "orange" as Tone };
  return { text: "ออกงานแล้ว", tone: "green" as Tone };
}

export default function TeacherPortfolioPage() {
  const router = useRouter();
  const supabase = createClient();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Partial<Profile>>({});

  const [period, setPeriod] = useState<"day" | "month" | "term" | "year">("month");
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth() + 1);
  const [selectedDay, setSelectedDay] = useState<string>(() => toDateInputValue(new Date()));
  const [leaveSummary, setLeaveSummary] = useState<LeaveSummaryRow[]>([]);
  const [leaveCount, setLeaveCount] = useState<{ used_count: number; remaining_count: number } | null>(null);
  const [trainings, setTrainings] = useState<HistoryItem[]>([]);
const [awards, setAwards] = useState<HistoryItem[]>([]);
const [materials, setMaterials] = useState<HistoryItem[]>([]);
  const [pendingTasks, setPendingTasks] = useState<PendingTask[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [onLeaveDates, setOnLeaveDates] = useState<Set<string>>(new Set());
  const [pendingLeaveDates, setPendingLeaveDates] = useState<Set<string>>(new Set());
  const [approvedPersonalLeaveDates, setApprovedPersonalLeaveDates] = useState<Set<string>>(new Set());
  // ★ ตัวเลือก "นับจำนวนวันที่รอข้อมูล" — เปิดไว้เป็นค่าเริ่มต้น (คอลัมน์รอข้อมูลแสดงเหมือนเดิม)
  const [countPending, setCountPending] = useState(true);

  const [supportOpen, setSupportOpen] = useState(false);
  const [supportForm, setSupportForm] = useState({ category: "edit_locked_field", subject: "", message: "" });
  const [supportSending, setSupportSending] = useState(false);
  const [supportSent, setSupportSent] = useState(false);
  const [holidayMap, setHolidayMap] = useState<HolidayMap>(new Map());
  const todayStr = useMemo(() => toDateInputValue(new Date()), []);
  const [showSigPad, setShowSigPad] = useState(false);
  const [sigUrl, setSigUrl] = useState("");
  const [savingSig, setSavingSig] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
const [myRequests, setMyRequests] = useState<SupportRequest[]>([]);
const [adminRequests, setAdminRequests] = useState<SupportRequest[]>([]);

  useEffect(() => {
    loadAll();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadMyRequests(userId: string) {
  const { data } = await supabase
    .from("support_requests")
    .select("id,user_id,category,subject,message,status,admin_reason,created_at,reviewed_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  setMyRequests((data || []) as SupportRequest[]);
}

async function loadAdminRequests() {
  const { data } = await supabase
    .from("support_requests")
    .select("id,user_id,category,subject,message,status,admin_reason,created_at,reviewed_at,user:users!user_id(title,first_name,last_name)")
    .order("created_at", { ascending: false });
  setAdminRequests((data || []) as unknown as SupportRequest[]);
}

async function reviewRequest(id: string, status: "approved" | "rejected", reason: string): Promise<boolean> {
  if (!profile) return false;
  if (status === "rejected" && !reason.trim()) {
    alert("กรุณาระบุเหตุผลที่ไม่อนุมัติ");
    return false;
  }
  const { error } = await supabase
    .from("support_requests")
    .update({
      status,
      admin_reason: reason.trim() || null,
      reviewed_by: profile.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) { alert("บันทึกผลไม่สำเร็จ: " + error.message); return false; }
  await loadAdminRequests();
  return true;
}

  // ── แถวข้อมูลของ "วันที่เลือก" สำหรับมุมมองรายวัน ──
  const selectedDayRow = useMemo(() => {
    return attendance.find((r) => r.work_date === selectedDay) ?? null;
  }, [attendance, selectedDay]);

  const selectedOnLeave = onLeaveDates.has(selectedDay);
  const selectedHasPendingLeave = pendingLeaveDates.has(selectedDay);
  const selectedHasEnrichedRow = selectedDayRow?.hasEnrichedRow ?? false;
  const selectedHasApprovedPersonalLeave = approvedPersonalLeaveDates.has(selectedDay);
  const selectedIsReligiousCeremony = isReligiousCeremonyDay(
    { check_in_time: selectedDayRow?.check_in_time ?? null, check_out_time: selectedDayRow?.check_out_time ?? null, note: selectedDayRow?.note ?? null },
    selectedHasApprovedPersonalLeave
  );
  const selectedIsHoliday = !!isHoliday(selectedDay, holidayMap);
  const selectedIsWeekend = isWeekendDateStr(selectedDay);

  const selectedRowLike: DayRowLike = {
    note: selectedDayRow?.note ?? null,
    status: selectedDayRow?.status ?? null,
    check_in_time: selectedDayRow?.check_in_time ?? null,
    check_out_time: selectedDayRow?.check_out_time ?? null,
    hasEnrichedRow: selectedHasEnrichedRow,
  };
  const selectedCtx: DayCtx = {
    onLeave: selectedOnLeave,
    hasPendingLeave: selectedHasPendingLeave,
    isReligious: selectedIsReligiousCeremony,
  };
  // ★ "ขาดงาน" เฉพาะกรณีที่ระบบประมวลผลวันนั้นแล้ว ไม่มีเวลาเข้า-ออก ไม่ได้ลา ไม่ใช่ไปประกอบพิธีทางศาสนา ไม่ใช่ภารกิจนอกสถานที่
  //    และ "มีหมายเหตุที่ไม่ใช่กรณีไม่สแกน/ประชุม/ยกเว้นตามภารกิจ" — รวมถึงหมายเหตุว่า "ลา" แต่ยังไม่มีใบลาในระบบ
  //    (ถ้าไม่มีหมายเหตุเลย ให้ถือเป็น "ไม่สแกนมา/ไม่สแกนกลับ" ไม่ใช่ขาดงาน — ต้องรอการยืนยัน)
  const selectedDayIsAbsent = !selectedIsHoliday && !selectedIsWeekend && isAbsentDay(selectedRowLike, selectedCtx);
  const selectedIsUnfiledLeave = !selectedIsHoliday && !selectedIsWeekend && isUnfiledLeaveDay(selectedRowLike, selectedCtx);
  // ★ ขึ้นหมายเหตุ "รอการส่งใบลาในระบบ" เมื่อหมายเหตุระบุว่าลา แต่ยังไม่มีใบลาในระบบ (รวมกรณีลาครึ่งวันที่มีสแกนอีกฝั่ง)
  const selectedNeedsLeaveDoc = !selectedIsHoliday && !selectedIsWeekend && needsLeaveDocument(selectedRowLike, selectedCtx);
  // ★ "รอข้อมูล" คือยังไม่มี enriched row เข้ามาเลยสำหรับวันนั้น (ระบบยังไม่ประมวลผล/ยังไม่ sync) — ไม่นับเสาร์-อาทิตย์/วันหยุด
  const selectedDayIsPending = !selectedIsHoliday && !selectedIsWeekend && !selectedHasEnrichedRow && !selectedOnLeave && selectedDay <= todayStr;
  const selectedRemark = buildRemark(selectedDayRow?.note, selectedOnLeave, selectedNeedsLeaveDoc);

  const attendanceByDate = useMemo(() => {
    const map = new Map<string, AttendanceRow>();
    attendance.forEach((r) => map.set(r.work_date, r));
    return map;
  }, [attendance]);

  // ── สถิติตามปฏิทินของ "เดือนที่เลือก" (มุมมองรายเดือน): วันทำงานรวม + วันที่รอข้อมูล ──
  const selectedMonthStats = useMemo(
    () => calcMonthCalendarStats(selectedMonth, holidayMap, attendanceByDate, onLeaveDates, todayStr),
    [selectedMonth, holidayMap, attendanceByDate, onLeaveDates, todayStr]
  );

  const monthlyAttendance = useMemo(() => {
    const now = new Date();
    let months: number[];
    if (period === "month") months = [now.getMonth() + 1];
    else if (period === "term") {
      const round = now.getMonth() >= 9 || now.getMonth() <= 2 ? 1 : 2;
      months = round === 1 ? [10, 11, 12, 1, 2, 3] : [4, 5, 6, 7, 8, 9];
    } else {
      months = FY_MONTHS;
    }
    return months.map((m) => {
      const rows = attendance.filter((r) => new Date(r.work_date).getMonth() + 1 === m);
      // ★ ใช้ "สถานะที่มีผลจริง" หลังหักข้อยกเว้นตามหมายเหตุ/เงื่อนไขที่กำหนดไว้แล้ว (ภารกิจ/ขออนุญาต ⇒ ไม่นับสาย-กลับก่อน)
      const cnt = (s: string) => rows.filter((r) => effectiveStatus(r) === s).length;
      // ★ ไม่นับหมายเหตุที่เข้าข่าย "ยกเว้น" (เช่น เทศบาลฉีดพ่นหมอกควัน) เป็นวันที่ถูกลา/มีปัญหา
      const noteCount = rows.filter((r) => (r.note && !isExcusedNote(r.note)) || onLeaveDates.has(r.work_date)).length;
      // ★ นับ "ไม่สแกนมา" / "ไม่สแกนกลับ" แยกฝั่งเข้า-ออก จากทุกแถวที่ประมวลผลแล้ว (ไม่ผูกกับ status field)
      const noScanInCount = rows.filter((r) => r.hasEnrichedRow && isNoScanIn(r, onLeaveDates.has(r.work_date))).length;
      const noScanOutCount = rows.filter((r) => r.hasEnrichedRow && isNoScanOut(r, onLeaveDates.has(r.work_date))).length;
      // ★ นับ "ไปประกอบพิธีทางศาสนา" แยกต่างหาก
      const religiousCeremonyCount = rows.filter((r) =>
        isReligiousCeremonyDay(
          { check_in_time: r.check_in_time, check_out_time: r.check_out_time, note: r.note },
          approvedPersonalLeaveDates.has(r.work_date)
        )
      ).length;
      // ★ ขาดงาน = ไม่มีเวลาเข้า-ออกเลย ไม่ได้ลา ไม่ใช่ไปประกอบพิธี ไม่ใช่ภารกิจนอกสถานที่ และมีหมายเหตุที่ไม่ใช่กรณีไม่สแกน/ประชุม/ยกเว้นตามภารกิจ
      //    + หมายเหตุว่า "ลา" ที่ยังไม่มีใบลาในระบบ — ตัดสินด้วยฟังก์ชันเดียวกับตารางรายวัน/รายเดือน
      const absentCount = rows.filter((r) => {
        if (isWeekendDateStr(r.work_date) || isHoliday(r.work_date, holidayMap)) return false;
        const isReligious = isReligiousCeremonyDay(
          { check_in_time: r.check_in_time, check_out_time: r.check_out_time, note: r.note },
          approvedPersonalLeaveDates.has(r.work_date)
        );
        return isAbsentDay(r, {
          onLeave: onLeaveDates.has(r.work_date),
          hasPendingLeave: pendingLeaveDates.has(r.work_date),
          isReligious,
        });
      }).length;

      // ★ นับจำนวนวันลาในเดือนนี้ — อิงจากช่วงวันจริงของเดือนปีงบ ไม่ใช่แค่วันที่มีแถว attendance
      //    (เผื่อวันลาไม่มีแถวเข้ามาในระบบลงเวลาเลย)
      const year = calendarYearForFiscalMonth(m);
      const daysInMonth = new Date(year, m, 0).getDate();
      let leaveCountForMonth = 0;
      for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = toDateInputValue(new Date(year, m - 1, day));
        if (onLeaveDates.has(dateStr)) leaveCountForMonth++;
      }

      // ★ วันทำงานรวมทั้งเดือน + วันที่รอข้อมูล (นับตามปฏิทิน: วันทำงานที่ผ่านมาแล้วแต่ยังไม่มีข้อมูลเข้าระบบ)
      const { workingDays, pendingDays } = calcMonthCalendarStats(m, holidayMap, attendanceByDate, onLeaveDates, todayStr);

      return {
        month: m,
        label: MONTH_LABEL[m],
        workingDays,
        present: cnt("present"),
        late: cnt("late") + cnt("late_and_left_early"),
        onTimeReturn: cnt("present") + cnt("late"),
        leftEarly: cnt("left_early") + cnt("late_and_left_early"),
        absent: absentCount,
        noScanIn: noScanInCount,
        noScanOut: noScanOutCount,
        religiousCeremony: religiousCeremonyCount,
        leaveCount: leaveCountForMonth,
        noteCount,
        pendingCount: pendingDays,
      };
    });
  }, [attendance, period, onLeaveDates, pendingLeaveDates, approvedPersonalLeaveDates, holidayMap, attendanceByDate, todayStr]);

  // ── ตารางรายวันของเดือนที่เลือก (ใช้ตอน period === "month") ──
  const dailyAttendance = useMemo(() => {
    const year = calendarYearForFiscalMonth(selectedMonth);
    const daysInMonth = new Date(year, selectedMonth, 0).getDate();

    const rowsByDay = new Map<number, AttendanceRow>();
    attendance.forEach((r) => {
      const d = new Date(r.work_date);
      if (d.getFullYear() === year && d.getMonth() + 1 === selectedMonth) {
        rowsByDay.set(d.getDate(), r);
      }
    });

    return Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const row = rowsByDay.get(day);
      return {
        day,
        date: new Date(year, selectedMonth - 1, day),
        hasEnrichedRow: row?.hasEnrichedRow ?? false, // ★ ใช้ตัดสิน รอข้อมูล vs ขาดงาน
        status: row?.status ?? null,
        late_minutes: row?.late_minutes ?? 0,
        early_leave_minutes: row?.early_leave_minutes ?? 0,
        check_in_time: row?.check_in_time ?? null,
        check_out_time: row?.check_out_time ?? null,
        note: row?.note ?? null,
      };
    });
  }, [attendance, selectedMonth]);

  const WEEKDAY_LABEL = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

  async function loadAll() {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      router.push("/login");
      return;
    }

    const { data: me, error: meError } = await supabase
      .from("users")
      .select(`
        id, title, first_name, last_name, role, phone, line_id, avatar_url, signature_url,
        education_level, education_major, education_school, subject_group, position, department_id,
        department:departments!users_department_id_fkey(name),
        homeroom:classrooms!classrooms_homeroom_teacher_id_fkey(room_name), homeroom_teacher_2:classrooms!classrooms_homeroom_teacher_2_id_fkey(room_name)
      `)
      .eq("auth_id", user.id)
      .maybeSingle();

    if (meError) console.error("load profile:", meError);

    if (me) {
      setProfile(me as unknown as Profile);
      setForm(me as unknown as Profile);
      setSigUrl((me as any).signature_url ?? "");

      const admin = ADMIN_ROLES.includes(me.role);
setIsAdmin(admin);
if (admin) {
  await loadAdminRequests();
  setLoading(false);
  return;
}
await loadMyRequests(me.id);

supabase
  .channel(`support-${me.id}`)
  .on("postgres_changes",
    { event: "UPDATE", schema: "public", table: "support_requests", filter: `user_id=eq.${me.id}` },
    () => loadMyRequests(me.id))
  .subscribe();

      const fy = currentFiscalYear();
      const [
        { data: quotaRows },
        { data: countRow },
        trainingRecs,
        aw,
        { data: mat },
        enrichedMap,
        timesMap,
        onLeaveSet,
        approvedPersonalLeaveSet,
        pendingLeaveSet,
        fetchedHolidayMap,
      ] = await Promise.all([
        supabase.from("v_leave_summary").select("leave_type,total_days,used_days,remaining_days").eq("user_id", me.id).eq("fiscal_year", fy),
        supabase.from("v_leave_count_summary").select("used_count,remaining_count").eq("user_id", me.id).eq("fiscal_year", fy).maybeSingle(),
        fetchTrainingRecords(),
          fetchMyAwards(supabase, me as any),
       supabase.from("media_items")
  .select("id,title,subject,registered_date")
  .eq("owner_id", me.id)
  .order("registered_date", { ascending: false }),
        fetchEnrichedAttendance(supabase, me.id, fy),
        fetchAttendanceTimes(supabase, me.id, fy),
        fetchApprovedLeaveDates(supabase, me.id),
        fetchApprovedPersonalLeaveDates(supabase, me.id),
        fetchPendingLeaveDates(supabase, me.id),
        fetchHolidayMap(fiscalYearDateRange(fy).start, fiscalYearDateRange(fy).end),
      ]);
      setLeaveSummary(quotaRows || []);
      setLeaveCount(countRow || null);
      setTrainings(sortDesc(
  ((trainingRecs || []) as any[])
    .filter((r) => r.user_id === me.id)
    .map((r) => ({
      id: r.id,
      title: r.course_name,
      date: r.start_date ?? null,
      sub: [r.organizer, r.hours ? `${r.hours} ชม.` : null].filter(Boolean).join(" · ") || null,
    }))
));
      setAwards(sortDesc(
  ((aw || []) as any[]).map((r) => r.award).filter(Boolean)
    .map((a: any) => ({ id: a.id, title: a.title, date: a.date_received ?? null, sub: a.award_level ?? null }))
));
      setMaterials(sortDesc(
  ((mat || []) as any[]).map((m) => ({
    id: m.id, title: m.title, date: m.registered_date ?? null, sub: m.subject ?? null,
  }))
));
      setAttendance(mergeAttendance(enrichedMap, timesMap));
      setOnLeaveDates(onLeaveSet || new Set());
      setApprovedPersonalLeaveDates(approvedPersonalLeaveSet || new Set());
      setPendingLeaveDates(pendingLeaveSet || new Set());
      // ★ เดิมผลลัพธ์ fetchHolidayMap ไม่ได้ถูกรับมาเก็บเลย ทำให้ holidayMap ว่างเสมอ (วันหยุดไม่ถูกนำมาคิด)
      setHolidayMap((fetchedHolidayMap as HolidayMap) || new Map());

      const tasks: PendingTask[] = [];
      const { count: myPendingLeave } = await supabase
        .from("leave_requests")
        .select("id", { count: "exact", head: true })
        .eq("user_id", me.id)
        .eq("status", "pending");
      if ((myPendingLeave ?? 0) > 0) tasks.push({ id: "t-leave", label: "มีใบลาที่ยังรออนุมัติ", path: "/leave" });

      const { count: myPendingSupport } = await supabase
        .from("support_requests")
        .select("id", { count: "exact", head: true })
        .eq("user_id", me.id)
        .eq("status", "pending");
      if ((myPendingSupport ?? 0) > 0) tasks.push({ id: "t-support", label: "คำร้องถึงแอดมินยังรอดำเนินการ", path: "/portfolio" });

      setPendingTasks(tasks);
    }
    setLoading(false);
  }

  async function saveProfile() {
    if (!profile) return;
    setSaving(true);
    const { error } = await supabase
      .from("users")
      .update({
        phone: form.phone ?? null,
        line_id: form.line_id ?? null,
        avatar_url: form.avatar_url ?? null,
        education_level: form.education_level ?? null,
        education_major: form.education_major ?? null,
        education_school: form.education_school ?? null,
      })
      .eq("id", profile.id);
    setSaving(false);
    if (!error) setEditing(false);
    else alert("บันทึกไม่สำเร็จ: " + error.message);
  }

  // ตำแหน่ง — บันทึกทันทีที่แก้ ไม่ต้องรอกดปุ่มบันทึกรวม
  async function savePositionNow(value: string) {
    if (!profile) return;
    setForm((f) => ({ ...f, position: value }));
    const { error } = await supabase.from("users").update({ position: value }).eq("id", profile.id);
    if (error) alert("บันทึกตำแหน่งไม่สำเร็จ: " + error.message);
  }

  async function saveSignature(dataUrl: string) {
    if (!profile) return;
    setSavingSig(true);
    const { error } = await supabase.from("users").update({ signature_url: dataUrl }).eq("id", profile.id);
    setSavingSig(false);
    if (error) { alert("บันทึกลายเซ็นไม่สำเร็จ: " + error.message); return; }
    setSigUrl(dataUrl);
    setShowSigPad(false);
  }

  async function sendSupportRequest() {
    if (!profile || !supportForm.subject.trim() || !supportForm.message.trim()) return;
    setSupportSending(true);
    const { error } = await supabase.from("support_requests").insert({
  user_id: profile.id,
  category: supportForm.category,
  subject: supportForm.subject,
  message: supportForm.message,
  status: "pending",
});
    setSupportSending(false);
    if (!error) {
      await loadMyRequests(profile.id);
      setSupportSent(true);
      setSupportForm({ category: "edit_locked_field", subject: "", message: "" });
      setTimeout(() => {
        setSupportOpen(false);
        setSupportSent(false);
      }, 1500);
    } else {
      alert("ส่งคำร้องไม่สำเร็จ: " + error.message);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-slate-50 to-slate-100 text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }
    if (!profile) {
    return (
      <div className="p-8 text-center text-sm font-bold text-rose-600">
        โหลดข้อมูลผู้ใช้ไม่สำเร็จ กรุณารีเฟรชหรือแจ้งแอดมิน
      </div>
    );
  }

if (isAdmin) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 text-slate-800 font-sans antialiased">
      <main className="w-full px-4 py-6 md:px-8 md:py-8 lg:px-12 lg:py-10 space-y-6 max-w-[1600px] mx-auto">
        <div className="flex items-center gap-2">
          <button onClick={() => router.push("/dashboard")}
            className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-lg shadow-sm">🏠</button>
          <span className="text-slate-300">/</span>
          <span className="text-sm text-slate-800 font-extrabold">แจ้งเรื่อง / ขอแก้ไขข้อมูลถึงแอดมิน</span>
        </div>
        <AdminSupportInbox requests={adminRequests} onReview={reviewRequest} />
      </main>
    </div>
  );
}

  const checkInInfo = dayCheckInInfo(selectedDayRow, selectedOnLeave, selectedIsReligiousCeremony);
  const checkOutInfo = dayCheckOutInfo(selectedDayRow, selectedOnLeave, selectedIsReligiousCeremony);

  return (
  <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 text-slate-800 font-sans antialiased">
    {showSigPad && (
      <SignaturePad
        initialUrl={sigUrl}
        onSave={saveSignature}
        onClose={() => setShowSigPad(false)}
      />
    )}
    <main className="w-full px-4 py-6 md:px-8 md:py-8 lg:px-12 lg:py-10 space-y-6 max-w-[1600px] mx-auto">
        {/* Header */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push("/dashboard")}
            className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-600 font-bold text-lg transition-colors shadow-sm"
            title="ไปหน้าแดชบอร์ด"
          >
            🏠
          </button>
          <span className="text-slate-300">/</span>
          <span className="text-sm text-slate-800 font-extrabold">ประวัติส่วนตัวและสถิติการปฏิบัติงาน</span>
        </div>

        {/* Pending tasks */}
        {pendingTasks.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-amber-700 font-black text-sm">
              <AlertCircle className="w-4 h-4" /> งานที่ยังค้างอยู่ ({pendingTasks.length})
            </div>
            {pendingTasks.map((t) => (
              <button key={t.id} onClick={() => router.push(t.path)} className="text-left text-sm font-bold text-amber-800 hover:underline">
                • {t.label}
              </button>
            ))}
          </div>
        )}

        {/* Profile card */}
        <div className="relative bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
          <div className="h-20 bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-500" />
          <div className="px-6 pb-6 -mt-10 space-y-5">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-blue-600 text-white flex items-center justify-center overflow-hidden shrink-0 ring-4 ring-white shadow-md">
                  {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" /> : <User className="w-8 h-8" />}
                </div>
                <div className="pt-9">
                  <h1 className="text-xl font-black text-slate-900">
                    {profile.title}
                    {profile.first_name} {profile.last_name}
                  </h1>
                  <p className="text-sm text-slate-400 font-bold">{profile.position || "ยังไม่ระบุตำแหน่ง"}</p>
                </div>
              </div>
              <div className="pt-9">
                {!editing ? (
                  <button
                    onClick={() => setEditing(true)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold text-blue-600 hover:bg-blue-50 border border-blue-100 transition-colors"
                  >
                    <Pencil className="w-4 h-4" /> แก้ไขข้อมูลส่วนตัว
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      onClick={saveProfile}
                      disabled={saving}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 shadow-sm"
                    >
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} บันทึก
                    </button>
                    <button
                      onClick={() => {
                        setEditing(false);
                        setForm(profile);
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold text-slate-500 hover:bg-slate-50 border border-slate-200"
                    >
                      <X className="w-4 h-4" /> ยกเลิก
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* ตำแหน่ง — บันทึกทันทีตอนออกจากช่อง ไม่ผูกปุ่มบันทึกรวม */}
              <div>
                <p className="text-xs font-bold text-slate-400 flex items-center gap-1.5 mb-1">
                  <User className="w-4 h-4" /> ตำแหน่ง
                </p>
                {editing ? (
                  <input
                    defaultValue={profile.position ?? ""}
                    onBlur={(e) => savePositionNow(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-300"
                  />
                ) : (
                  <p className="text-sm font-bold text-slate-700">{profile.position ?? "—"}</p>
                )}
              </div>

              <Field
                icon={<Phone className="w-4 h-4" />}
                label="เบอร์โทร"
                editing={editing}
                value={editing ? form.phone ?? "" : profile.phone ?? "—"}
                onChange={(v) => setForm((f) => ({ ...f, phone: v }))}
              />
              <Field
                icon={<MessageCircle className="w-4 h-4" />}
                label="ไลน์ไอดี"
                editing={editing}
                value={editing ? form.line_id ?? "" : profile.line_id ?? "—"}
                onChange={(v) => setForm((f) => ({ ...f, line_id: v }))}
              />
              <Field
                icon={<GraduationCap className="w-4 h-4" />}
                label="วุฒิการศึกษา"
                editing={editing}
                value={editing ? form.education_level ?? "" : profile.education_level ?? "—"}
                onChange={(v) => setForm((f) => ({ ...f, education_level: v }))}
              />
              <Field
                icon={<GraduationCap className="w-4 h-4" />}
                label="สาขา / สถาบัน"
                editing={editing}
                value={editing ? form.education_major ?? "" : [profile.education_major, profile.education_school].filter(Boolean).join(" · ") || "—"}
                onChange={(v) => setForm((f) => ({ ...f, education_major: v }))}
              />

              {/* อ่านอย่างเดียว — ครูแก้ไม่ได้ */}
              <div>
                <p className="text-xs font-bold text-slate-400 flex items-center gap-1.5 mb-1">
                  <GraduationCap className="w-4 h-4" /> กลุ่มสาระการเรียนรู้
                </p>
                <p className="text-sm font-bold text-slate-700">{profile.department?.name ?? profile.subject_group ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs font-bold text-slate-400 flex items-center gap-1.5 mb-1">
                  <CalendarDays className="w-4 h-4" /> ประจำชั้น
                </p>
                <p className="text-sm font-bold text-slate-700">
                  {[...(profile.homeroom ?? []), ...(profile.homeroom_teacher_2 ?? [])].map((h) => h.room_name).join(", ") || "—"}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              ต้องการแก้ไขข้อมูลที่ถูกล็อก (เช่น ชื่อ-สกุล, บทบาท, กลุ่มสาระ, ประจำชั้น) ให้ส่งคำร้องด้านล่างถึงแอดมิน
            </p>
          </div>
        </div>

        {/* Quick links: การลา / การสอนแทน — พร้อมเลขสรุป */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={() => router.push("/leave")}
            className="bg-white border border-slate-200 rounded-3xl p-4 text-left hover:border-blue-300 hover:shadow-md transition-all flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <CalendarDays className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-800">ข้อมูลการลา</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {leaveCount
                    ? `สิทธิ์การลารวมทุกประเภท (ปีงบ ${currentFiscalYear()}) ใช้ไปแล้ว ${leaveCount.used_count} / 6 ครั้ง เหลือ ${leaveCount.remaining_count} ครั้ง`
                    : "ดูสิทธิ์ / ยื่นใบลา"}
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-300 shrink-0" />
          </button>

          <button
            onClick={() => router.push("/substitution")}
            className="bg-white border border-slate-200 rounded-3xl p-4 text-left hover:border-purple-300 hover:shadow-md transition-all flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-800">ข้อมูลการสอนแทน</p>
                <p className="text-xs text-slate-400 mt-0.5">ดูประวัติ / ตารางสอนแทน</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-300 shrink-0" />
          </button>
        </div>
        {/* Signature settings — สไตล์เดียวกับกล่องลายเซ็นในหน้าใบลา */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <p className="font-bold text-slate-700">✍️ ลายเซ็น</p>
              <p className="text-xs text-slate-400">{sigUrl ? "พร้อมแล้ว — ใช้กับใบลาและเอกสารอื่นๆ" : "ยังไม่มีลายเซ็น — ตั้งค่าไว้ที่นี่ ใช้ได้ทันทีตอนยื่นใบลา"}</p>
            </div>
            <div className="flex items-center gap-3">
              {sigUrl && <img src={sigUrl} alt="sig" className="h-10 max-w-[100px] object-contain border border-slate-200 rounded" />}
              <button
                onClick={() => setShowSigPad(true)}
                disabled={savingSig}
                className="px-4 py-2.5 rounded-xl border-2 border-blue-200 bg-blue-50 text-blue-600 text-sm font-black hover:bg-blue-100 disabled:opacity-50"
              >
                {sigUrl ? "✏️ เซ็นใหม่" : "✍️ เพิ่มลายเซ็น"}
              </button>
            </div>
          </div>
        </div>

        {/* Performance period + leave + attendance summary */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h3 className="text-sm font-extrabold text-slate-800">📊 สถิติการปฏิบัติงาน</h3>
            <div className="flex gap-1.5 bg-slate-100 rounded-xl p-1">
              {(
                [
                  ["day", "รายวัน"],
                  ["month", "รายเดือน"],
                  ["term", "รายเทอม"],
                  ["year", "ปีงบประมาณ"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setPeriod(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    period === key ? "bg-white shadow-sm text-blue-600" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* การลงเวลาปฏิบัติงาน */}
          <div>
            <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
              <p className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5" /> การลงเวลาปฏิบัติงาน
              </p>
              <div className="flex items-center gap-3 flex-wrap">
                {/* ★ ตัวเลือกนับจำนวนวันที่รอข้อมูล (ใช้กับมุมมองรายเดือน/รายเทอม/ปีงบประมาณ) */}
                {period !== "day" && (
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-500 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={countPending}
                      onChange={(e) => setCountPending(e.target.checked)}
                      className="accent-blue-600"
                    />
                    นับจำนวนวันที่รอข้อมูล
                  </label>
                )}
                {period === "month" && (
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                    className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-600 bg-white focus:outline-none focus:ring-2 focus:ring-blue-200"
                  >
                    {FY_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {MONTH_LABEL[m]} {calendarYearForFiscalMonth(m) + 543}
                      </option>
                    ))}
                  </select>
                )}
                {period === "day" && (
                  <input
                    type="date"
                    value={selectedDay}
                    onChange={(e) => setSelectedDay(e.target.value)}
                    className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-600 bg-white focus:outline-none focus:ring-2 focus:ring-blue-200"
                  />
                )}
              </div>
            </div>

            {period === "day" ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-400 font-bold">
                  {new Date(selectedDay + "T00:00:00").toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                </p>

                {selectedDayIsPending ? (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-black text-slate-500">รอข้อมูล</p>
                      <p className="text-xs text-slate-400 font-bold mt-0.5">ยังไม่มีข้อมูลการลงเวลาสำหรับวันนี้เข้าสู่ระบบ</p>
                    </div>
                  </div>
                ) : selectedDayIsAbsent ? (
                  <div className="rounded-2xl bg-rose-50 border border-rose-100 p-5 flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                        <AlertCircle className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-rose-600">ขาดงาน</p>
                        <p className="text-xs text-rose-400 font-bold mt-0.5">
                          {selectedIsUnfiledLeave ? "มีหมายเหตุระบุว่าลา แต่ยังไม่พบใบลาที่ยื่นในระบบ" : "ไม่มีการลงเวลาเข้า-ออกในวันนี้"}
                        </p>
                      </div>
                    </div>
                    {selectedRemark && (
                      <div className="text-xs font-bold text-rose-600 bg-white rounded-lg px-3 py-2 border border-rose-100">หมายเหตุ: {selectedRemark}</div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className={`rounded-2xl p-4 flex items-center gap-3 ${TONE_CLASSES[checkInInfo.tone].bg}`}>
                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${TONE_CLASSES[checkInInfo.tone].iconBg}`}>
                          <Clock className="w-5 h-5" />
                        </div>
                        <div>
                          <p className={`text-2xl font-black ${TONE_CLASSES[checkInInfo.tone].text}`}>{checkInInfo.time ?? "-"}</p>
                          <p className={`text-xs font-bold ${TONE_CLASSES[checkInInfo.tone].text}`}>{checkInInfo.label}</p>
                        </div>
                      </div>
                      <div className={`rounded-2xl p-4 flex items-center gap-3 ${TONE_CLASSES[checkOutInfo.tone].bg}`}>
                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${TONE_CLASSES[checkOutInfo.tone].iconBg}`}>
                          <Clock className="w-5 h-5" />
                        </div>
                        <div>
                          <p className={`text-2xl font-black ${TONE_CLASSES[checkOutInfo.tone].text}`}>{checkOutInfo.time ?? "-"}</p>
                          <p className={`text-xs font-bold ${TONE_CLASSES[checkOutInfo.tone].text}`}>{checkOutInfo.label}</p>
                        </div>
                      </div>
                    </div>
                    {selectedRemark && <div className="text-xs font-bold text-slate-500 bg-slate-50 rounded-xl px-3 py-2.5">หมายเหตุ: {selectedRemark}</div>}
                  </div>
                )}
              </div>
            ) : period === "month" ? (
              <div className="space-y-2">
                {/* ★ สรุปวันทำงานรวมทั้งเดือน + วันที่รอข้อมูล ของเดือนที่เลือก */}
                <div className="flex flex-wrap gap-2 text-xs font-bold">
                  <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-600">
                    วันทำงานรวมทั้งเดือน {selectedMonthStats.workingDays} วัน
                  </span>
                  {countPending && (
                    <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-500">
                      รอข้อมูล {selectedMonthStats.pendingDays} วัน
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto rounded-2xl border border-slate-100 max-h-[480px] overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-slate-50">
                      <tr className="border-b border-slate-100">
                        <th className="text-left px-3 py-2 font-bold text-slate-500 text-xs">วันที่</th>
                        <th className="text-center px-3 py-2 font-bold text-slate-500 text-xs">เวลาเข้า</th>
                        <th className="text-center px-3 py-2 font-bold text-slate-500 text-xs">เวลาออก</th>
                        <th className="text-left px-3 py-2 font-bold text-slate-500 text-xs">หมายเหตุ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {dailyAttendance.map((d) => {
                        const dow = d.date.getDay();
                        const isWeekend = dow === 0 || dow === 6;
                        const dateStr = toDateInputValue(d.date);
                        const isFuture = dateStr > todayStr;
                        const onLeave = onLeaveDates.has(dateStr);
                        const dayHoliday = isHoliday(dateStr, holidayMap);
                        const isReligiousRow = isReligiousCeremonyDay(
                          { check_in_time: d.check_in_time, check_out_time: d.check_out_time, note: d.note },
                          approvedPersonalLeaveDates.has(dateStr)
                        );
                        const dayCtx: DayCtx = {
                          onLeave,
                          hasPendingLeave: pendingLeaveDates.has(dateStr),
                          isReligious: isReligiousRow,
                        };
                        const isWorkday = !isWeekend && !isFuture && !dayHoliday;
                        // ★ แยก "รอข้อมูล" / "ขาดงาน" ออกจากการแสดงเวลาแบบปกติ — ตัดสินด้วยฟังก์ชันกลางชุดเดียวกับสถิติ
                        //    "ขาดงาน" รวมกรณีหมายเหตุว่าลาแต่ยังไม่มีใบลาในระบบ (หมายเหตุจะขึ้น "รอการส่งใบลาในระบบ")
                        //    ภารกิจนอกสถานที่ (ราชการ/ประชุม/ทัศนศึกษา/เยี่ยมบ้าน ฯลฯ) ไม่ถูกนับเป็นขาดงาน
                        const isPendingRow = isWorkday && !d.hasEnrichedRow && !onLeave;
                        const isAbsentRow = isWorkday && isAbsentDay(d, dayCtx);
                        const needsLeaveDoc = isWorkday && needsLeaveDocument(d, dayCtx);
                        const remark = buildRemark(d.note, onLeave, needsLeaveDoc);
                        const inStatus = monthlyCheckInStatus(d, onLeave, isReligiousRow);
                        const outStatus = monthlyCheckOutStatus(d, onLeave, isReligiousRow);

                        return (
                          <tr key={d.day} className={isWeekend ? "bg-slate-50/60" : "hover:bg-slate-50/60"}>
                            <td className="px-3 py-2 font-bold text-slate-700 whitespace-nowrap">
                              {d.day} {WEEKDAY_LABEL[dow]}
                            </td>
                            {isWeekend || isFuture || dayHoliday ? (
                              <td colSpan={2} className="px-3 py-2 text-center text-xs text-slate-300 font-bold">
                                {dayHoliday ? `หยุด: ${dayHoliday.name}` : isWeekend ? "วันหยุด" : "—"}
                              </td>
                            ) : isPendingRow ? (
                              <td colSpan={2} className="px-3 py-2 text-center">
                                <span className="inline-block px-2.5 py-1 rounded-md text-xs font-bold text-slate-400 bg-slate-100">รอข้อมูล</span>
                              </td>
                            ) : isAbsentRow ? (
                              <td colSpan={2} className="px-3 py-2 text-center">
                                <span className="inline-block px-2.5 py-1 rounded-md text-xs font-bold text-rose-600 bg-rose-50">ขาดงาน</span>
                              </td>
                            ) : (
                              <>
                                <td className="px-3 py-2 text-center">
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="font-black text-slate-700">{formatTimeHHmm(d.check_in_time) ?? "-"}</span>
                                    <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${TONE_CLASSES[inStatus.tone].bg} ${TONE_CLASSES[inStatus.tone].text}`}>
                                      {inStatus.text}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-3 py-2 text-center">
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="font-black text-slate-700">{formatTimeHHmm(d.check_out_time) ?? "-"}</span>
                                    <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${TONE_CLASSES[outStatus.tone].bg} ${TONE_CLASSES[outStatus.tone].text}`}>
                                      {outStatus.text}
                                    </span>
                                  </div>
                                </td>
                              </>
                            )}
                            <td className="px-3 py-2 text-xs text-slate-500 font-bold">{remark || "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-100">
                <table className="w-full text-sm">
                  <thead>
                    {/* ★ แถวหัวตารางกลุ่ม: "เวลามาปฏิบัติงาน" ครอบ มาตรงเวลา/มาสาย/ไม่สแกนมา และ "เวลากลับ" ครอบ กลับตรงเวลา/กลับก่อน/ไม่สแกนกลับ */}
                    <tr className="bg-slate-50">
                      <th rowSpan={2} className="text-left px-3 py-2 font-bold text-slate-500 text-xs align-bottom border-b border-slate-100">เดือน</th>
                      <th rowSpan={2} className="text-center px-3 py-2 font-bold text-slate-600 text-xs align-bottom border-b border-slate-100">วันทำงานรวม/เดือน</th>
                      <th colSpan={3} className="text-center px-3 py-1.5 font-black text-emerald-700 text-xs bg-emerald-50/70 border-b border-x border-emerald-100">🕗 เวลามาปฏิบัติงาน</th>
                      <th colSpan={3} className="text-center px-3 py-1.5 font-black text-orange-700 text-xs bg-orange-50/70 border-b border-x border-orange-100">🚪 เวลากลับ</th>
                      <th rowSpan={2} className="text-center px-3 py-2 font-bold text-rose-600 text-xs align-bottom border-b border-slate-100">ขาด</th>
                      <th rowSpan={2} className="text-center px-3 py-2 font-bold text-blue-600 text-xs align-bottom border-b border-slate-100">ลา</th>
                      <th rowSpan={2} className="text-center px-3 py-2 font-bold text-blue-600 text-xs align-bottom border-b border-slate-100">ไปประกอบพิธี</th>
                      {countPending && <th rowSpan={2} className="text-center px-3 py-2 font-bold text-slate-400 text-xs align-bottom border-b border-slate-100">รอข้อมูล</th>}
                      <th rowSpan={2} className="text-left px-3 py-2 font-bold text-slate-500 text-xs align-bottom border-b border-slate-100">หมายเหตุ</th>
                    </tr>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      <th className="text-center px-3 py-2 font-bold text-emerald-600 text-xs bg-emerald-50/40 border-x border-emerald-100">มาตรงเวลา</th>
                      <th className="text-center px-3 py-2 font-bold text-amber-600 text-xs bg-emerald-50/40">มาสาย</th>
                      <th className="text-center px-3 py-2 font-bold text-violet-600 text-xs bg-emerald-50/40 border-r border-emerald-100">ไม่สแกนมา</th>
                      <th className="text-center px-3 py-2 font-bold text-emerald-600 text-xs bg-orange-50/40 border-l border-orange-100">กลับตรงเวลา</th>
                      <th className="text-center px-3 py-2 font-bold text-orange-600 text-xs bg-orange-50/40">กลับก่อน</th>
                      <th className="text-center px-3 py-2 font-bold text-violet-600 text-xs bg-orange-50/40 border-r border-orange-100">ไม่สแกนกลับ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {monthlyAttendance.map((m) => (
                      <tr key={m.month} className="hover:bg-slate-50/60">
                        <td className="px-3 py-2 font-bold text-slate-700">{m.label}</td>
                        <td className="px-3 py-2 text-center font-black text-slate-600">{m.workingDays || "-"}</td>
                        <td className="px-3 py-2 text-center font-black text-emerald-600 border-l border-emerald-50">{m.present || "-"}</td>
                        <td className="px-3 py-2 text-center font-black text-amber-600">{m.late || "-"}</td>
                        <td className="px-3 py-2 text-center font-black text-violet-600 border-r border-emerald-50">{m.noScanIn || "-"}</td>
                        <td className="px-3 py-2 text-center font-black text-emerald-600 border-l border-orange-50">{m.onTimeReturn || "-"}</td>
                        <td className="px-3 py-2 text-center font-black text-orange-600">{m.leftEarly || "-"}</td>
                        <td className="px-3 py-2 text-center font-black text-violet-600 border-r border-orange-50">{m.noScanOut || "-"}</td>
                        <td className="px-3 py-2 text-center font-black text-rose-600">{m.absent || "-"}</td>
                        <td className="px-3 py-2 text-center font-black text-blue-600">{m.leaveCount || "-"}</td>
                        <td className="px-3 py-2 text-center font-black text-blue-600">{m.religiousCeremony || "-"}</td>
                        {countPending && <td className="px-3 py-2 text-center font-black text-slate-400">{m.pendingCount || "-"}</td>}
                        <td className="px-3 py-2 text-xs text-slate-500 font-bold">{m.noteCount > 0 ? `${m.noteCount} วัน` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            มุมมองที่เลือก: {{ day: "รายวัน", month: `รายเดือน (${MONTH_LABEL[selectedMonth]})`, term: "รายเทอม", year: "ปีงบประมาณ" }[period]} — ปีงบประมาณ{" "}
            {currentFiscalYear()}
          </p>
        </div>

        {/* Trainings */}
        <SectionList
  title="🎓 ประวัติการอบรม (ล่าสุด → เก่า)"
  emptyText="ยังไม่มีประวัติการอบรม"
  items={trainings}
  renderItem={(t: HistoryItem) => <HistoryRow key={t.id} item={t} tone="blue" />}
/>

        {/* Awards */}
        <SectionList
  title="🏆 รางวัลและความภาคภูมิใจ (ล่าสุด → เก่า)"
  emptyText="ยังไม่มีรางวัลที่บันทึกไว้"
  items={awards}
  renderItem={(a: HistoryItem) => <HistoryRow key={a.id} item={a} tone="yellow" />}
/>

        {/* Teaching materials */}
        <SectionList
  title="📁 สื่อการสอนที่นำส่ง (ล่าสุด → เก่า)"
  emptyText="ยังไม่มีสื่อการสอนที่นำส่ง"
  items={materials}
  renderItem={(m: HistoryItem) => <HistoryRow key={m.id} item={m} tone="cyan" />}
/>

        {/* Support request to admin */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
              <FileText className="w-4 h-4" /> แจ้งเรื่อง / ขอแก้ไขข้อมูลถึงแอดมิน
            </h3>
            {!supportOpen && (
              <button onClick={() => setSupportOpen(true)} className="text-sm font-bold text-blue-600 hover:underline">
                + สร้างคำร้องใหม่
              </button>
            )}
          </div>
          {supportOpen && (
            <div className="space-y-3">
              <select
                value={supportForm.category}
                onChange={(e) => setSupportForm((f) => ({ ...f, category: e.target.value }))}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-200"
              >
                <option value="edit_locked_field">ขอแก้ไขข้อมูลที่ถูกล็อก</option>
                <option value="bug_report">แจ้งปัญหาการใช้งาน</option>
                <option value="other">อื่นๆ</option>
              </select>
              <input
                value={supportForm.subject}
                onChange={(e) => setSupportForm((f) => ({ ...f, subject: e.target.value }))}
                placeholder="หัวข้อ"
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
              />
              <textarea
                value={supportForm.message}
                onChange={(e) => setSupportForm((f) => ({ ...f, message: e.target.value }))}
                placeholder="รายละเอียด"
                rows={3}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
              />
              <div className="flex justify-end gap-2">
                <button onClick={() => setSupportOpen(false)} className="px-4 py-2 rounded-xl text-sm font-bold text-slate-500">
                  ยกเลิก
                </button>
                <button
                  onClick={sendSupportRequest}
                  disabled={supportSending}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 shadow-sm"
                >
                  {supportSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {supportSent ? "ส่งแล้ว ✓" : "ส่งคำร้อง"}
                </button>
              </div>
            </div>
          )}
<div className="space-y-2 pt-2 border-t border-slate-100">
  <p className="text-xs font-bold text-slate-500">คำร้องของฉัน ({myRequests.length})</p>
  {myRequests.length === 0 ? (
    <p className="text-sm text-slate-400 text-center py-3">ยังไม่เคยส่งคำร้อง</p>
  ) : (
    myRequests.map((r) => {
      const st = REQUEST_STATUS[r.status] ?? REQUEST_STATUS.pending;
      return (
        <div key={r.id} className="rounded-xl border border-slate-100 p-3 space-y-1.5">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <p className="text-sm font-bold text-slate-800">{r.subject}</p>
              <p className="text-[11px] text-slate-400 font-bold">
                {CATEGORY_LABEL[r.category] ?? r.category} · ส่งเมื่อ {thaiDateShort(r.created_at)}
              </p>
            </div>
            <span className={`text-[11px] font-black px-2 py-1 rounded-lg border ${st.cls}`}>{st.label}</span>
          </div>
          <p className="text-xs text-slate-500 whitespace-pre-wrap">{r.message}</p>
          {r.status !== "pending" && (
            <div className={`text-xs font-bold rounded-lg px-3 py-2 ${r.status === "rejected" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
              {r.status === "rejected" ? "เหตุผลที่ไม่อนุมัติ" : "หมายเหตุจากแอดมิน"}: {r.admin_reason || "—"}
              {r.reviewed_at && <span className="opacity-70"> · {thaiDateShort(r.reviewed_at)}</span>}
            </div>
          )}
        </div>
      );
    })
  )}
</div>
        </div>
      </main>
    </div>
  );
}

function SignaturePad({ initialUrl, onSave, onClose, title = "✍️ ลายเซ็น" }: { initialUrl: string; onSave: (d: string) => void; onClose: () => void; title?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [drawing, setDrawing] = useState(false);
  const [isEmpty, setIsEmpty] = useState(!initialUrl);
  const [mode, setMode] = useState<"draw" | "upload">("draw");
  const [preview, setPreview] = useState(initialUrl || "");

  useEffect(() => {
    if (mode !== "draw") return;
    const c = canvasRef.current; if (!c) return;
    const ctx = c.getContext("2d")!;
    c.width = c.offsetWidth * devicePixelRatio; c.height = c.offsetHeight * devicePixelRatio;
    ctx.scale(devicePixelRatio, devicePixelRatio);
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 9999, 9999);
    ctx.strokeStyle = "#1e3a8a"; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.lineJoin = "round";
  }, [mode]);

  function getXY(e: React.MouseEvent | React.TouchEvent, c: HTMLCanvasElement) {
    const r = c.getBoundingClientRect();
    if ("touches" in e) return { x: e.touches[0].clientX - r.left, y: e.touches[0].clientY - r.top };
    return { x: (e as React.MouseEvent).clientX - r.left, y: (e as React.MouseEvent).clientY - r.top };
  }
  function onStart(e: React.MouseEvent | React.TouchEvent) { e.preventDefault(); const c = canvasRef.current!; const ctx = c.getContext("2d")!; const p = getXY(e, c); ctx.beginPath(); ctx.moveTo(p.x, p.y); setDrawing(true); setIsEmpty(false); }
  function onMove(e: React.MouseEvent | React.TouchEvent) { e.preventDefault(); if (!drawing) return; const c = canvasRef.current!; const ctx = c.getContext("2d")!; const p = getXY(e, c); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.beginPath(); ctx.moveTo(p.x, p.y); }
  function onEnd(e: React.MouseEvent | React.TouchEvent) { e.preventDefault(); setDrawing(false); }
  function clear() { const c = canvasRef.current!; const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.offsetWidth, c.offsetHeight); setIsEmpty(true); setPreview(""); }
  function save() { if (mode === "upload") { if (!preview) { alert("กรุณาเลือกรูป"); return; } onSave(preview); return; } if (isEmpty) { alert("กรุณาวาดลายเซ็น"); return; } onSave(canvasRef.current!.toDataURL("image/png")); }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div><h3 className="font-black text-slate-800">{title}</h3><p className="text-xs text-slate-400">วาดเอง หรือแนบไฟล์ PNG พื้นหลังโปร่งใส</p></div>
          <button onClick={onClose} className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 text-lg font-bold">✕</button>
        </div>
        <div className="flex border-b border-slate-100">
          {[["draw", "✏️ วาดเอง"], ["upload", "📁 แนบไฟล์ PNG"]].map(([m, l]) => (
            <button key={m} onClick={() => setMode(m as any)} className={`flex-1 py-3 text-sm font-black border-b-2 ${mode === m ? "border-blue-500 text-blue-600" : "border-transparent text-slate-400"}`}>{l}</button>
          ))}
        </div>
        <div className="p-4">
          {mode === "draw" ? (
            <div className="border-2 border-dashed border-slate-300 rounded-xl overflow-hidden bg-white" style={{ touchAction: "none" }}>
              <canvas ref={canvasRef} style={{ width: "100%", height: 200, display: "block", cursor: "crosshair" }}
                onMouseDown={onStart} onMouseMove={onMove} onMouseUp={onEnd} onMouseLeave={onEnd}
                onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd} />
            </div>
          ) : (
            <div onClick={() => fileRef.current?.click()} className="border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-6 text-center cursor-pointer hover:bg-blue-50">
              {preview ? <img src={preview} alt="sig" className="max-h-28 mx-auto object-contain" /> : <><div className="text-4xl mb-2">📁</div><p className="text-sm font-bold text-slate-500">คลิกเพื่อเลือก PNG</p><p className="text-xs text-slate-400">พื้นหลังโปร่งใสเท่านั้น</p></>}
              <input ref={fileRef} type="file" accept="image/png" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = ev => { setPreview(ev.target?.result as string); setIsEmpty(false); }; r.readAsDataURL(f); }} />
            </div>
          )}
        </div>
        <div className="px-4 pb-4 flex gap-3">
          {mode === "draw" && <button onClick={clear} className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 bg-white text-slate-600 font-bold text-sm">🗑️ ล้าง</button>}
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-bold text-sm">ยกเลิก</button>
          <button onClick={save} className="flex-[2] py-2.5 rounded-xl bg-blue-600 text-white font-black text-sm">💾 บันทึก</button>
        </div>
      </div>
    </div>
  );
}

function Field({
  icon,
  label,
  value,
  editing,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  editing: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <p className="text-xs font-bold text-slate-400 flex items-center gap-1.5 mb-1">
        {icon} {label}
      </p>
      {editing ? (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-300"
        />
      ) : (
        <p className="text-sm font-bold text-slate-700">{value}</p>
      )}
    </div>
  );
}

function SectionList<T>({
  title,
  emptyText,
  items,
  renderItem,
}: {
  title: string;
  emptyText: string;
  items: T[];
  renderItem: (item: T) => React.ReactNode;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
      <h3 className="text-sm font-extrabold text-slate-800 mb-2">{title}</h3>
      {items.length === 0 ? <p className="text-sm text-slate-400 py-4 text-center">{emptyText}</p> : <div>{items.map(renderItem)}</div>}
    </div>
  );
}

const TONE_ICON = {
  blue: "bg-blue-100 text-blue-600",
  yellow: "bg-yellow-100 text-yellow-600",
  cyan: "bg-cyan-100 text-cyan-600",
} as const;

function HistoryRow({ item, tone }: { item: HistoryItem; tone: keyof typeof TONE_ICON }) {
  return (
    <div className="flex items-center gap-3 py-3 border-b border-slate-50 last:border-0">
      <div className={`shrink-0 w-24 text-center text-[11px] font-black rounded-lg py-1.5 ${TONE_ICON[tone]}`}>
        {thaiDateShort(item.date)}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-bold text-slate-800">{item.title}</p>
        {item.sub && <p className="text-xs text-slate-400">{item.sub}</p>}
      </div>
    </div>
  );
}

function AdminSupportInbox({
  requests,
  onReview,
}: {
  requests: SupportRequest[];
  onReview: (id: string, status: "approved" | "rejected", reason: string) => Promise<boolean>;
}) {
  const [tab, setTab] = useState<"pending" | "all">("pending");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingCount = requests.filter((r) => r.status === "pending").length;
  const list = tab === "pending" ? requests.filter((r) => r.status === "pending") : requests;

  async function act(id: string, status: "approved" | "rejected") {
    setBusyId(id);
    const ok = await onReview(id, status, reasons[id] ?? "");
    if (ok) setReasons((m) => { const n = { ...m }; delete n[id]; return n; });
    setBusyId(null);
  }

  return (
    <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
          <Inbox className="w-4 h-4" /> แจ้งเรื่อง / ขอแก้ไขข้อมูลถึงแอดมิน
        </h3>
        <div className="flex gap-1.5 bg-slate-100 rounded-xl p-1">
          {([["pending", `รอดำเนินการ (${pendingCount})`], ["all", `ทั้งหมด (${requests.length})`]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${tab === k ? "bg-white shadow-sm text-blue-600" : "text-slate-500"}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <p className="text-sm text-slate-400 text-center py-8">ไม่มีรายการ</p>
      ) : (
        <div className="space-y-3">
          {list.map((r) => {
            const st = REQUEST_STATUS[r.status] ?? REQUEST_STATUS.pending;
            const who = r.user ? `${r.user.title ?? ""}${r.user.first_name ?? ""} ${r.user.last_name ?? ""}`.trim() : "—";
            return (
              <div key={r.id} className="rounded-2xl border border-slate-100 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div>
                    <p className="text-sm font-black text-slate-800">{r.subject}</p>
                    <p className="text-[11px] text-slate-400 font-bold">
                      👤 {who} · {CATEGORY_LABEL[r.category] ?? r.category} · {thaiDateShort(r.created_at)}
                    </p>
                  </div>
                  <span className={`text-[11px] font-black px-2 py-1 rounded-lg border ${st.cls}`}>{st.label}</span>
                </div>
                <p className="text-sm text-slate-600 whitespace-pre-wrap bg-slate-50 rounded-xl px-3 py-2">{r.message}</p>

                {r.status === "pending" ? (
                  <div className="space-y-2">
                    <textarea
                      value={reasons[r.id] ?? ""}
                      onChange={(e) => setReasons((m) => ({ ...m, [r.id]: e.target.value }))}
                      placeholder="เหตุผล / หมายเหตุถึงครู (จำเป็นเมื่อไม่อนุมัติ)"
                      rows={2}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                    />
                    <div className="flex justify-end gap-2">
                      <button onClick={() => act(r.id, "rejected")} disabled={busyId === r.id}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-rose-600 border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50">
                        <XCircle className="w-4 h-4" /> ไม่อนุมัติ
                      </button>
                      <button onClick={() => act(r.id, "approved")} disabled={busyId === r.id}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">
                        {busyId === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} อนุมัติ
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className={`text-xs font-bold rounded-lg px-3 py-2 ${r.status === "rejected" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
                    เหตุผล: {r.admin_reason || "—"}
                    {r.reviewed_at && <span className="opacity-70"> · {thaiDateShort(r.reviewed_at)}</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
