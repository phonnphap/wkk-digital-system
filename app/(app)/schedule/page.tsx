"use client";

export const dynamic = 'force-dynamic';

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { notifyTeams } from "@/lib/notify-teams";
import { isYearlyRoom } from "@/lib/smartclass/yearly";
import { createPortal } from "react-dom";


const supabase = createClient();

const DAYS = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์"];
const DAY_SHORT = ["จ.", "อ.", "พ.", "พฤ.", "ศ."];
const DAY_COLORS = [
  { bg: "bg-yellow-50", border: "border-yellow-300", text: "text-yellow-700", header: "bg-yellow-400" },
  { bg: "bg-pink-50",   border: "border-pink-300",   text: "text-pink-700",   header: "bg-pink-400"   },
  { bg: "bg-green-50",  border: "border-green-300",  text: "text-green-700",  header: "bg-green-500"  },
  { bg: "bg-orange-50", border: "border-orange-300", text: "text-orange-700", header: "bg-orange-400" },
  { bg: "bg-blue-50",   border: "border-blue-300",   text: "text-blue-700",   header: "bg-blue-500"   },
];
const SUBJECT_COLORS = [
  { bg: "bg-red-100",    border: "border-red-300",    text: "text-red-800"    },
  { bg: "bg-blue-100",   border: "border-blue-300",   text: "text-blue-800"   },
  { bg: "bg-green-100",  border: "border-green-300",  text: "text-green-800"  },
  { bg: "bg-yellow-100", border: "border-yellow-300", text: "text-yellow-800" },
  { bg: "bg-purple-100", border: "border-purple-300", text: "text-purple-800" },
  { bg: "bg-pink-100",   border: "border-pink-300",   text: "text-pink-800"   },
  { bg: "bg-indigo-100", border: "border-indigo-300", text: "text-indigo-800" },
  { bg: "bg-orange-100", border: "border-orange-300", text: "text-orange-800" },
  { bg: "bg-teal-100",   border: "border-teal-300",   text: "text-teal-800"   },
  { bg: "bg-cyan-100",   border: "border-cyan-300",   text: "text-cyan-800"   },
];

const SCHEDULE_TEMPLATES = [
  {
    key: "kindergarten", label: "อนุบาล (อ.2–อ.3)",
    slots: [
      { slot_number: 0, start_time: "08:00", end_time: "08:30", slot_label: "คาบ 0", is_break: false },
      { slot_number: 1, start_time: "08:30", end_time: "09:30", slot_label: "คาบ 1", is_break: false },
      { slot_number: 2, start_time: "09:30", end_time: "09:50", slot_label: "คาบ 2", is_break: false },
      { slot_number: 3, start_time: "09:50", end_time: "11:00", slot_label: "คาบ 3", is_break: false },
      { slot_number: 4, start_time: "11:00", end_time: "11:40", slot_label: "คาบ 4", is_break: false },
      { slot_number: 0, start_time: "11:40", end_time: "12:30", slot_label: "พักกลางวัน", is_break: true },
      { slot_number: 0, start_time: "12:30", end_time: "14:00", slot_label: "นอนกลางวัน", is_break: true },
      { slot_number: 5, start_time: "14:00", end_time: "14:30", slot_label: "คาบ 5", is_break: false },
      { slot_number: 0, start_time: "14:30", end_time: "15:00", slot_label: "คาบ 6", is_break: false },
    ],
  },
  {
    key: "primary", label: "ประถม (ป.1–ป.6)",
    slots: [
      { slot_number: 1, start_time: "08:30", end_time: "09:30", slot_label: "คาบ 1", is_break: false },
      { slot_number: 2, start_time: "09:30", end_time: "10:30", slot_label: "คาบ 2", is_break: false },
      { slot_number: 3, start_time: "10:30", end_time: "11:30", slot_label: "คาบ 3", is_break: false },
      { slot_number: 0, start_time: "11:30", end_time: "12:30", slot_label: "พักกลางวัน", is_break: true },
      { slot_number: 4, start_time: "12:30", end_time: "13:30", slot_label: "คาบ 4", is_break: false },
      { slot_number: 5, start_time: "13:30", end_time: "14:30", slot_label: "คาบ 5", is_break: false },
      { slot_number: 6, start_time: "14:30", end_time: "15:30", slot_label: "คาบ 6", is_break: false },
    ],
  },
  {
    key: "junior", label: "มัธยมต้น (ม.1–ม.2)",
    slots: [
      { slot_number: 1, start_time: "08:30", end_time: "09:20", slot_label: "คาบ 1", is_break: false },
      { slot_number: 2, start_time: "09:20", end_time: "10:10", slot_label: "คาบ 2", is_break: false },
      { slot_number: 3, start_time: "10:10", end_time: "11:00", slot_label: "คาบ 3", is_break: false },
      { slot_number: 0, start_time: "11:00", end_time: "12:00", slot_label: "พักกลางวัน", is_break: true },
      { slot_number: 4, start_time: "12:00", end_time: "12:50", slot_label: "คาบ 4", is_break: false },
      { slot_number: 5, start_time: "12:50", end_time: "13:40", slot_label: "คาบ 5", is_break: false },
      { slot_number: 0, start_time: "13:40", end_time: "13:50", slot_label: "พักย่อย", is_break: true },
      { slot_number: 6, start_time: "13:50", end_time: "14:40", slot_label: "คาบ 6", is_break: false },
      { slot_number: 7, start_time: "14:40", end_time: "15:30", slot_label: "คาบ 7", is_break: false },
    ],
  },
  {
    key: "senior", label: "ม.3 และ ม.ปลาย (ม.3–ม.6)",
    slots: [
      { slot_number: 1, start_time: "08:30", end_time: "09:20", slot_label: "คาบ 1", is_break: false },
      { slot_number: 2, start_time: "09:20", end_time: "10:10", slot_label: "คาบ 2", is_break: false },
      { slot_number: 0, start_time: "10:10", end_time: "10:20", slot_label: "พักย่อย", is_break: true },
      { slot_number: 3, start_time: "10:20", end_time: "11:10", slot_label: "คาบ 3", is_break: false },
      { slot_number: 4, start_time: "11:10", end_time: "12:00", slot_label: "คาบ 4", is_break: false },
      { slot_number: 0, start_time: "12:00", end_time: "13:00", slot_label: "พักกลางวัน", is_break: true },
      { slot_number: 5, start_time: "13:00", end_time: "13:50", slot_label: "คาบ 5", is_break: false },
      { slot_number: 6, start_time: "13:50", end_time: "14:40", slot_label: "คาบ 6", is_break: false },
      { slot_number: 7, start_time: "14:40", end_time: "15:30", slot_label: "คาบ 7", is_break: false },
    ],
  },
];

const ADMIN_ROLES    = ["admin", "director", "deputy_director"];
const ADMIN_NOTIFY_EMAIL = "admin@khienkhet.ac.th";
const APPROVER_ROLES = ["admin", "director", "deputy_director", "dept_head", "grade_head", "subject_head"];
const NON_TEACHING_ROLES = ["admin", "director", "deputy_director", "staff", "subject_teacher"];

// ★ โรลที่ถือว่าเป็น "แอดมิน" (แก้ตารางสอนได้ทุกวิชาโดยตรง ไม่ต้องรออนุมัติ เหมือน admin@khienkhet.ac.th)
// นับ director/deputy_director เป็นแอดมินเสมอ และนับทุกโรลที่ "มีคำว่า admin" อยู่ในชื่อ (เช่น admin, subject_admin, it_admin ฯลฯ)
function isAdminRole(role?: string | null): boolean {
  if (!role) return false;
  if (role === "director" || role === "deputy_director") return true;
  return role.toLowerCase().includes("admin");
}
// ★ นิสิตฝึกประสบการณ์วิชาชีพครู → ครูคนที่ 2 ในคาบนั้นคือ "ครูพี่เลี้ยง"
const TRAINEE_KEYWORD = "นิสิตฝึกประสบการณ์";
function isMentorEntry(
  e: { teacher_id?: string; teacher_id_2?: string | null } | undefined | null,
  traineeIds: Set<string>
): boolean {
  return !!e && !!e.teacher_id && !!e.teacher_id_2 && traineeIds.has(e.teacher_id);
}

// ★ อีเมลที่ให้สิทธิ์เทียบเท่า หน.สายชั้น (ไม่ต้องแก้ role ใน DB)
// gradeLabel = ชั้นที่จัดตารางได้ · gradeLevelId (ไม่บังคับ) = id ของสายใน grade_levels
// ถ้าไม่ใส่ gradeLevelId ระบบจะหาจากชื่อสายที่มี gradeLabel อยู่ในชื่อ
const GRADE_HEAD_OVERRIDES: Record<string, { gradeLabel: string; gradeLevelId?: string }> = {
  "kanda@khienkhet.ac.th": { gradeLabel: "ป.6" },
};
function getGradeHeadOverride(email?: string | null) {
  return GRADE_HEAD_OVERRIDES[(email ?? "").toLowerCase()];
}

type TimeSlot   = { id: string; slot_number: number; start_time: string; end_time: string; slot_label?: string; is_break: boolean; schedule_type?: string };
type Subject = { id: string; subject_code: string; name_th: string; subject_group?: string; periods_per_week?: number };
type Teacher = {
  id: string; title?: string; first_name?: string; last_name?: string; full_name?: string; position?: string;
  role?: string; grade_level?: string; department_id?: string; extra_roles?: string[]; can_arrange_schedule?: boolean; is_active?: boolean;
};
type UserProfile = {
  id: string; title?: string; first_name?: string; last_name?: string; full_name?: string;
  email: string; role: string; position?: string; grade_level?: string;
  extra_roles?: string[]; department_id?: string; can_arrange_schedule?: boolean; is_active?: boolean;
};
type Classroom  = { id: string; room_number: number; room_name?: string; grade_group?: string; academic_year_id?: string; schedule_type?: string; homeroom_teacher_id?: string; homeroom_teacher_2_id?: string; split_by_semester?: boolean };
type TimetableEntry = {
  id: string; classroom_id: string; subject_id: string; teacher_id: string;
  teacher_id_2?: string; day_of_week: number; time_slot_id: string; academic_year_id: string;
  subject?: Subject; teacher?: Teacher; teacher2?: Teacher;
};
type AcademicYearRaw = { id: string; year_name: string; semester?: number; is_current?: boolean };
type ChangeRequest = {
  id: string; requester_id: string; classroom_id: string; time_slot_id: string;
  day_of_week: number; academic_year_id: string;
  old_subject_id?: string; old_teacher_id?: string; old_teacher_id_2?: string;
  new_subject_id: string; new_teacher_id: string; new_teacher_id_2?: string;
  status: "pending" | "approved" | "rejected";
  note?: string; reject_reason?: string; reviewed_by?: string; reviewed_at?: string; created_at: string;
  requester?: any;
};
type ClubPeriod = { id: string; grade_label: string; day_of_week: number; slot_label: string; academic_year_id: string };
type Club = { id: string; name: string; teacher_id: string; grade_label: string; room_note?: string; academic_year_id: string; teacher?: Teacher };
type SubjectAdditionRequest = {
  id: string; requester_id: string; subject_code: string; name_th: string;
  grade_level: string; subject_group?: string; status: "pending" | "approved" | "rejected";
  reject_reason?: string; reviewed_by?: string; reviewed_at?: string; created_at: string;
  requester?: any;
};
type PairMode = "separate" | "double"; // ★ ใหม่: แยกคาบคนละวัน หรือคาบคู่ติดกันวันเดียว

type AutoScheduleParams = {
  classroom: Classroom;
  subjectId: string;
  teacherId: string;
  teacherId2?: string | null;
  periodsNeeded: number;
  pairMode: PairMode; // ★ ใหม่
  entries: TimetableEntry[];
  classrooms: Classroom[];
  timeSlots: TimeSlot[];
  teachers: Teacher[];
  lockedPeriods: { grade_label: string; day_of_week: number; slot_label: string }[];
  gradeLabel: string;
  skipBuildingCheck?: boolean;
};

// ★ ใหม่: เช็คว่าคาบสองคาบติดกันจริงไหม (ไม่มีคาบพักคั่นกลาง)
function areSlotsAdjacent(a: TimeSlot, b: TimeSlot): boolean {
  const hhmm = (t?: string) => (t ?? "").slice(0, 5);
  return hhmm(a.end_time) === hhmm(b.start_time) || hhmm(b.end_time) === hhmm(a.start_time);
}

function computeAutoScheduleSlots(p: AutoScheduleParams): { assignments: { day_of_week: number; time_slot: TimeSlot }[]; warnings: string[] } {
  const { classroom, subjectId, teacherId, teacherId2, periodsNeeded, pairMode, entries, classrooms,
    timeSlots, teachers, lockedPeriods, gradeLabel, skipBuildingCheck } = p;

  const teachingSlots = timeSlots.filter(s => !s.is_break).sort((a, b) => a.start_time.localeCompare(b.start_time));
  const myBuildingGroup = getBuildingGroup(classroom);
  const involvedTeacherIds = [teacherId, teacherId2].filter(Boolean) as string[];
  const days = [1, 2, 3, 4, 5];

  function isTeacherGradeHead(tid: string): boolean {
    const t = teachers.find(x => x.id === tid);
    return !!t?.extra_roles?.includes("grade_head");
  }
  function isWednesdayReserved(day: number, slot: TimeSlot): boolean {
    if (day !== 3) return false;
    const first3 = teachingSlots.slice(0, 3).map(s => s.id);
    if (!first3.includes(slot.id)) return false;
    return involvedTeacherIds.some(isTeacherGradeHead);
  }
  function isLocked(day: number, slot: TimeSlot): boolean {
    return lockedPeriods.some(lp => lp.grade_label === gradeLabel && lp.day_of_week === day && lp.slot_label === slot.slot_label);
  }
  function slotStartOf(id: string) { return timeSlots.find(s => s.id === id)?.start_time?.slice(0, 5); }
  function classroomOccupied(day: number, slot: TimeSlot): boolean {
    const start = slot.start_time.slice(0, 5);
    return entries.some(e => e.classroom_id === classroom.id && e.day_of_week === day &&
      (e.time_slot_id === slot.id || slotStartOf(e.time_slot_id) === start));
  }
  function subjectAlreadyOnDay(day: number, placedThisRun: { day_of_week: number }[]): boolean {
    const already = entries.some(e => e.classroom_id === classroom.id && e.day_of_week === day && e.subject_id === subjectId);
    return already || placedThisRun.some(a => a.day_of_week === day);
  }
  function teacherEntriesOnDay(tid: string, day: number): TimetableEntry[] {
    return entries.filter(e => e.day_of_week === day && (e.teacher_id === tid || e.teacher_id_2 === tid));
  }
  function teacherBusyAtSlot(tid: string, day: number, slot: TimeSlot): boolean {
    const start = slot.start_time.slice(0, 5);
    return teacherEntriesOnDay(tid, day).some(e => e.time_slot_id === slot.id || slotStartOf(e.time_slot_id) === start);
  }
  function teacherDailyCount(tid: string, day: number): number {
    return teacherEntriesOnDay(tid, day).length;
  }
  function buildingConflictAt(tid: string, day: number, slotIdx: number): boolean {
    if (skipBuildingCheck) return false;
    const neighborIdxs = [slotIdx - 1, slotIdx + 1].filter(i => i >= 0 && i < teachingSlots.length);
    for (const idx of neighborIdxs) {
      const neighborSlot = teachingSlots[idx];
      const start = neighborSlot.start_time.slice(0, 5);
      const otherEntry = teacherEntriesOnDay(tid, day).find(e => e.time_slot_id === neighborSlot.id || slotStartOf(e.time_slot_id) === start);
      if (otherEntry) {
        const otherRoom = classrooms.find(c => c.id === otherEntry.classroom_id);
        if (otherRoom && otherRoom.id !== classroom.id && getBuildingGroup(otherRoom) !== myBuildingGroup) return true;
      }
    }
    return false;
  }
  // ★ ใหม่: slot นี้ติดกับคาบที่ครูมีอยู่แล้ววันนี้ไหม (ไม่มีพักคั่น) — ใช้ลดคะแนนเพื่อเว้นเวลาพัก
  function isAdjacentToExisting(tid: string, day: number, slotIdx: number): boolean {
    const neighborIdxs = [slotIdx - 1, slotIdx + 1].filter(i => i >= 0 && i < teachingSlots.length);
    return neighborIdxs.some(idx => {
      const neighborSlot = teachingSlots[idx];
      const start = neighborSlot.start_time.slice(0, 5);
      return teacherEntriesOnDay(tid, day).some(e => e.time_slot_id === neighborSlot.id || slotStartOf(e.time_slot_id) === start);
    });
  }

  const assignments: { day_of_week: number; time_slot: TimeSlot }[] = [];
  const warnings: string[] = [];
  const extraCountToday: Record<string, number> = {}; // key: `${tid}-${day}` — คาบที่ "จะจัด" รอบนี้ นับแยกจาก entries จริง

  function dailyCountWithExtra(tid: string, day: number): number {
    return teacherDailyCount(tid, day) + (extraCountToday[`${tid}-${day}`] ?? 0);
  }
  function slotValidSingle(day: number, slotIdx: number): boolean {
    const slot = teachingSlots[slotIdx];
    if (classroomOccupied(day, slot)) return false;
    if (isLocked(day, slot)) return false;
    if (isWednesdayReserved(day, slot)) return false;
    if (involvedTeacherIds.some(tid => teacherBusyAtSlot(tid, day, slot))) return false;
    if (involvedTeacherIds.some(tid => buildingConflictAt(tid, day, slotIdx))) return false;
    return true;
  }

  if (pairMode === "double") {
    // ★ คาบคู่ติดกันวันเดียว — จับเป็นบล็อกละ 2 คาบ
    const blocks = Math.floor(periodsNeeded / 2);
    if (periodsNeeded % 2 !== 0) {
      warnings.push(`วิชานี้ตั้งไว้ ${periodsNeeded} คาบ (คี่) แต่เลือกโหมดคาบคู่ — จะจัดให้ ${blocks * 2} คาบ ส่วนที่เหลือกรุณาจัดเองภายหลัง`);
    }
    for (let b = 0; b < blocks; b++) {
      let best: { day: number; idx1: number; idx2: number; score: number } | null = null;
      for (const day of days) {
        if (subjectAlreadyOnDay(day, assignments)) continue;
        for (let idx = 0; idx < teachingSlots.length - 1; idx++) {
          const s1 = teachingSlots[idx], s2 = teachingSlots[idx + 1];
          if (!areSlotsAdjacent(s1, s2)) continue;
          if (!slotValidSingle(day, idx) || !slotValidSingle(day, idx + 1)) continue;
          if (involvedTeacherIds.some(tid => dailyCountWithExtra(tid, day) + 2 > 5)) continue; // ★ ไม่เกิน 5 คาบ/วัน
          const score = involvedTeacherIds.reduce((acc, tid) => acc + dailyCountWithExtra(tid, day), 0); // ★ เลือกวันที่ครูว่างที่สุด (กระจายทั่วสัปดาห์)
          if (!best || score < best.score) best = { day, idx1: idx, idx2: idx + 1, score };
        }
      }
      if (!best) {
        warnings.push(`หาคาบคู่ว่างไม่พอ (จัดได้ ${assignments.length}/${blocks * 2} คาบ) กรุณาจัดที่เหลือด้วยตนเอง`);
        break;
      }
      assignments.push({ day_of_week: best.day, time_slot: teachingSlots[best.idx1] });
      assignments.push({ day_of_week: best.day, time_slot: teachingSlots[best.idx2] });
      involvedTeacherIds.forEach(tid => {
        const k = `${tid}-${best!.day}`;
        extraCountToday[k] = (extraCountToday[k] ?? 0) + 2;
      });
    }
  } else {
    // ★ แยกคาบ (คนละวัน) — เลือก "คาบที่ดีที่สุด" ทุกรอบ ไม่ใช่คาบแรกที่เจอ
    let guard = 0;
    while (assignments.length < periodsNeeded && guard < 500) {
      guard++;
      let best: { day: number; idx: number; score: number } | null = null;
      for (const day of days) {
        if (subjectAlreadyOnDay(day, assignments)) continue;
        for (let idx = 0; idx < teachingSlots.length; idx++) {
          if (!slotValidSingle(day, idx)) continue;
          if (involvedTeacherIds.some(tid => dailyCountWithExtra(tid, day) + 1 > 5)) continue; // ★ ไม่เกิน 5 คาบ/วัน
          const loadScore = involvedTeacherIds.reduce((acc, tid) => acc + dailyCountWithExtra(tid, day), 0) * 10; // ★ กระจายวันที่ว่างที่สุดก่อน
          const adjPenalty = involvedTeacherIds.some(tid => isAdjacentToExisting(tid, day, idx)) ? 3 : 0; // ★ เลี่ยงติดคาบเดิม เพื่อเว้นเวลาพัก
          const score = loadScore + adjPenalty;
          if (!best || score < best.score) best = { day, idx, score };
        }
      }
      if (!best) {
        warnings.push(`หาคาบว่างที่ตรงเงื่อนไขไม่พอ (จัดได้ ${assignments.length}/${periodsNeeded} คาบ) กรุณาจัดที่เหลือด้วยตนเอง`);
        break;
      }
      assignments.push({ day_of_week: best.day, time_slot: teachingSlots[best.idx] });
      involvedTeacherIds.forEach(tid => {
        const k = `${tid}-${best!.day}`;
        extraCountToday[k] = (extraCountToday[k] ?? 0) + 1;
      });
    }
  }

  return { assignments, warnings };
}
type SubjectJob = { // ★ ใหม่: 1 แถวในคิว = 1 วิชา + ครู + จำนวนคาบ + โหมดคาบคู่/แยก
  subjectId: string;
  teacherId: string;
  teacherId2?: string | null;
  periods: number;
  pairMode: PairMode;
};

type BatchAutoScheduleParams = {
  classroomsOrdered: Classroom[];
  jobs: SubjectJob[]; // ★ เปลี่ยนจากวิชาเดี่ยว เป็นคิวหลายวิชา
  roomKind: "lab" | "classroom";
  entries: TimetableEntry[];
  allClassrooms: Classroom[];
  allTimeSlots: TimeSlot[];
  teachers: Teacher[];
  lockedPeriods: { grade_label: string; day_of_week: number; slot_label: string }[];
};

function computeBatchAutoSchedule(p: BatchAutoScheduleParams) {
  const results: {
    classroom: Classroom;
    jobResults: { job: SubjectJob; assignments: { day_of_week: number; time_slot: TimeSlot }[]; warnings: string[] }[];
  }[] = [];
  let workingEntries = [...p.entries];

  for (const classroom of p.classroomsOrdered) {
    const gradeLabel = getClassroomGradeLabel(classroom);
    const roomSlots = buildRoomSlots(classroom.schedule_type, p.allTimeSlots);
    const jobResults: { job: SubjectJob; assignments: { day_of_week: number; time_slot: TimeSlot }[]; warnings: string[] }[] = [];

    for (const job of p.jobs) {
      const result = computeAutoScheduleSlots({
        classroom, subjectId: job.subjectId, teacherId: job.teacherId, teacherId2: job.teacherId2 ?? null,
        periodsNeeded: job.periods, pairMode: job.pairMode,
        entries: workingEntries, classrooms: p.allClassrooms, timeSlots: roomSlots,
        teachers: p.teachers, lockedPeriods: p.lockedPeriods, gradeLabel,
        skipBuildingCheck: p.roomKind === "lab",
      });
      jobResults.push({ job, assignments: result.assignments, warnings: result.warnings });

      const fakeEntries: TimetableEntry[] = result.assignments.map(a => ({
        id: `pending-${classroom.id}-${job.subjectId}-${a.time_slot.id}`,
        classroom_id: classroom.id, subject_id: job.subjectId,
        teacher_id: job.teacherId, teacher_id_2: job.teacherId2 ?? undefined,
        day_of_week: a.day_of_week, time_slot_id: a.time_slot.id,
        academic_year_id: classroom.academic_year_id ?? "",
      }));
      workingEntries = [...workingEntries, ...fakeEntries];
    }
    results.push({ classroom, jobResults });
  }
  return results;
}
const GRADE_LABELS_MS = ["ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"];
const ALL_GRADE_LABELS = ["อ.2", "อ.3", "ป.1", "ป.2", "ป.3", "ป.4", "ป.5", "ป.6", "ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"];

function getClassroomGradeLabel(c: { room_name?: string }): string {
  const m = (c.room_name ?? "").match(/([ปมอ])\.?(\d+)/);
  return m ? `${m[1]}.${m[2]}` : "";
}

// ★ ใหม่: ห้อง ม.1–ม.6 เท่านั้นที่ต้องแยกเทอม 1/2 · อ./ป. แสดงรวมทุกเทอมเสมอ
function isSecondaryClassroom(c: { room_name?: string; split_by_semester?: boolean }): boolean {
  return getClassroomGradeLabel(c).startsWith("ม.") || !!c.split_by_semester;
}

// ★ ใหม่: ห้องนี้ (ผูกกับ academic_year_id หนึ่งแถว) อยู่เทอมไหน — ไม่ระบุ = เทอม 1
function getSemesterForClassroom(room: Classroom, yearsRaw: AcademicYearRaw[]): number {
  const yr = yearsRaw.find(y => y.id === room.academic_year_id);
  return yr?.semester ?? 1;
}
// ★ ใหม่: ปีการศึกษา (year_name) ของห้องนี้
function getYearNameForClassroom(room: Classroom, yearsRaw: AcademicYearRaw[]): string {
  return yearsRaw.find(y => y.id === room.academic_year_id)?.year_name ?? "";
}
// ★ ใหม่: กรองห้องตามเทอมที่เลือก — มีผลเฉพาะ ม.1–ม.6, อ./ป. ผ่านฟิลเตอร์นี้เสมอ
function filterRoomsBySemester(rooms: Classroom[], semester: number, yearsRaw: AcademicYearRaw[]): Classroom[] {
  return rooms.filter(r => !isSecondaryClassroom(r) || getSemesterForClassroom(r, yearsRaw) === semester);
}
// ★ ใหม่: กรอง entries ให้เหลือเฉพาะของเทอมที่กำลังดูอยู่ (มีผลเฉพาะห้อง ม.1–ม.6)
// ป้องกันบั๊ก: ถ้าไม่กรอง ระบบจะเอาคาบของอีกเทอมมานับรวมว่าครู "ไม่ว่าง" ทำให้คาบว่างหมดเร็วผิดปกติ
function filterEntriesBySemester(entries: TimetableEntry[], allClassrooms: Classroom[], semester: number, yearsRaw: AcademicYearRaw[]): TimetableEntry[] {
  return entries.filter(e => {
    const room = allClassrooms.find(c => c.id === e.classroom_id);
    if (!room) return true;
    if (!isSecondaryClassroom(room)) return true;
    return getSemesterForClassroom(room, yearsRaw) === semester;
  });
}
// ★ ใหม่: กลุ่มอาคาร/ชั้น derive จากเลขห้องอัตโนมัติ — ห้อง 1-3 กลุ่มเดียวกัน, 4-6 อีกกลุ่ม ฯลฯ
// ★ แก้: อาคาร A = ห้อง 1-3, อาคาร B = ห้อง 4 เป็นต้นไป (ตามที่ระบุ ไม่ใช่แบ่งทุก 3 ห้อง)
function getBuildingGroup(room: Classroom): number {
  const n = room.room_number ?? 0;
  return n <= 3 ? 1 : 2;
}

const SCHEDULABLE_GRADE_LABELS = ["ป.1","ป.2","ป.3","ป.4","ป.5","ป.6","ม.1","ม.2","ม.3","ม.4","ม.5","ม.6"];

// ★ ใหม่: เช็คว่าห้องนี้จัดคาบครบตามหลักสูตร (periods_per_week ของแต่ละวิชา) หรือยัง
function classroomCompletionStatus(classroom: Classroom, subjects: Subject[], entries: TimetableEntry[]) {
  const gradeLabel = getClassroomGradeLabel(classroom);
  const applicable = subjects.filter(s => parseGradeFromSubjectCode(s.subject_code)?.includes(gradeLabel));
  const roomEntries = entries.filter(e => e.classroom_id === classroom.id);
  let totalRequired = 0, totalScheduled = 0;
  const missing: { subject: Subject; missingPeriods: number }[] = [];
  applicable.forEach(s => {
    const required = s.periods_per_week ?? 0;
    if (required <= 0) return;
    const scheduled = roomEntries.filter(e => e.subject_id === s.id).length;
    totalRequired += required;
    totalScheduled += Math.min(scheduled, required);
    if (scheduled < required) missing.push({ subject: s, missingPeriods: required - scheduled });
  });
  return { totalRequired, totalScheduled, missing };
}
function scheduleTypeForGradeLabel(label: string): string {
  if (label.startsWith("อ.")) return "kindergarten";
  if (label.startsWith("ป.")) return "primary";
  if (label.startsWith("ม.")) {
    const n = parseInt(label.replace("ม.", ""), 10);
    return n <= 2 ? "junior" : "senior";
  }
  return "primary";
}
function GradeHeadPermissionModal({ teachers, onClose, onToggle, gradeLevelName }: {
  teachers: Teacher[]; onClose: () => void; onToggle: (teacherId: string, value: boolean) => Promise<void>;
  gradeLevelName: (v?: string | null) => string;
}) {
  const gradeHeads = teachers.filter(t => t.extra_roles?.includes("grade_head"));
  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="bg-indigo-600 px-6 py-4">
          <h3 className="text-lg font-black text-white">🔑 สิทธิ์จัดตารางสายชั้น</h3>
          <p className="text-sm text-white/70">อนุญาตให้หัวหน้าสายจัดตารางสอนได้เอง (แอดมินจัดได้เสมออยู่แล้ว)</p>
        </div>
        <div className="p-5 space-y-2 max-h-[60vh] overflow-y-auto">
          {gradeHeads.length === 0 && <p className="text-center text-slate-400 py-6 text-sm">ยังไม่มีผู้ใช้ role หัวหน้าสาย</p>}
          {gradeHeads.map(t => (
            <div key={t.id} className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <p className="font-bold text-slate-800 text-sm">{displayName(t)}</p>
                <p className="text-xs text-slate-400">สาย {gradeLevelName(t.grade_level)}</p>
              </div>
              <button onClick={() => onToggle(t.id, !t.can_arrange_schedule)}
                className={`w-12 h-7 rounded-full transition-all relative ${t.can_arrange_schedule ? "bg-emerald-500" : "bg-slate-300"}`}>
                <span className={`absolute top-0.5 w-6 h-6 bg-white rounded-full shadow transition-all ${t.can_arrange_schedule ? "left-5" : "left-0.5"}`} />
              </button>
            </div>
          ))}
        </div>
        <div className="px-5 pb-5"><button onClick={onClose} className="w-full py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-sm">ปิด</button></div>
      </div>
    </div>
  );
}
function SemesterSplitModal({ rooms, onClose, onConfirm }: {
  rooms: Classroom[]; onClose: () => void; onConfirm: (ids: string[]) => Promise<void>;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const candidates = rooms.filter(r => !isSecondaryClassroom(r)); // อ./ป. ที่ยังไม่แยก
  const grades = ALL_GRADE_LABELS.filter(g => !g.startsWith("ม."));

  const toggle = (id: string) => setSelected(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]);
  const toggleGrade = (g: string) => {
    const ids = candidates.filter(r => getClassroomGradeLabel(r) === g).map(r => r.id);
    const all = ids.every(id => selected.includes(id));
    setSelected(p => all ? p.filter(x => !ids.includes(x)) : [...new Set([...p, ...ids])]);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="bg-sky-600 px-6 py-4">
          <h3 className="text-lg font-black text-white">🔀 แยกตารางเทอม 1/2 (อ./ป.)</h3>
          <p className="text-sm text-white/70">ระบบจะสร้างห้องเทอม 2 และคัดลอกคาบจากเทอม 1 ให้ — เทอม 1 ไม่ถูกแก้</p>
        </div>
        <div className="p-5 space-y-3 overflow-y-auto flex-1">
          {grades.map(g => {
            const rs = candidates.filter(r => getClassroomGradeLabel(r) === g)
              .sort((a, b) => (a.room_number ?? 0) - (b.room_number ?? 0));
            if (rs.length === 0) return null;
            return (
              <div key={g} className="bg-slate-50 border-2 border-slate-200 rounded-xl p-3">
                <button onClick={() => toggleGrade(g)} className="text-xs font-black text-sky-600 mb-2">{g} · เลือกทั้งชั้น</button>
                <div className="flex flex-wrap gap-2">
                  {rs.map(r => (
                    <button key={r.id} onClick={() => toggle(r.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black border-2 ${selected.includes(r.id) ? "bg-sky-600 border-sky-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>
                      {r.room_name ?? `ห้อง ${r.room_number}`}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          {candidates.length === 0 && <p className="text-center text-slate-400 py-6 text-sm">ไม่มีห้อง อ./ป. ที่ยังไม่แยกเทอม</p>}
        </div>
        <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-sm">ยกเลิก</button>
          <button disabled={selected.length === 0 || saving}
            onClick={async () => { setSaving(true); await onConfirm(selected); setSaving(false); onClose(); }}
            className="flex-[2] py-2.5 rounded-xl bg-sky-600 text-white font-black text-sm disabled:opacity-50">
            {saving ? "⏳ กำลังสร้าง..." : `✅ แยกเทอม ${selected.length} ห้อง`}
          </button>
        </div>
      </div>
    </div>
  );
}
// ── helpers ───────────────────────────────────────────────────────────────────
function fullName(u: any) {
  if (!u) return "—";
  if (u.full_name) return u.full_name;
  return `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() || "—";
}
function displayName(u: any) {
  if (!u) return "—";
  const fn = (u.first_name ?? "").trim();
  const ln = (u.last_name  ?? "").trim();
  if (fn || ln) return `${fn} ${ln}`.trim();
  return u.full_name ?? "—";
}
// ชื่อพร้อมคำนำหน้า เช่น "นางสาวสมศรี ใจดี"
function displayNameWithTitle(u: any) {
  if (!u) return "—";
  return `${(u.title ?? "").trim()}${displayName(u)}`;
}
async function sendTeamsDM(sender: "hr" | "general" | "academic", targetEmail: string, message: string) {
  try {
    const res = await fetch("/api/teams-dm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sender, targetEmail, message }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      console.error("[sendTeamsDM] API error:", body);
    }
  } catch (err) {
    console.error("[sendTeamsDM] fetch error:", err);
  }
}

function formatTime(t: string) { return t?.slice(0, 5) ?? ""; }
// ★ แปลงรหัสวิชา (เช่น ว11282, ว31101) เป็นระดับชั้นเต็ม
// [ตัวอักษรวิชา][กลุ่มระดับ 1 หลัก][ชั้นในกลุ่ม 1 หลัก][เลขลำดับ...]
//   กลุ่ม 0 = อนุบาล  → เลข 2,3 = อ.2, อ.3
//   กลุ่ม 1 = ประถม   → เลข 1-6 = ป.1–ป.6
//   กลุ่ม 2 = ม.ต้น   → เลข 1-3 = ม.1–ม.3
//   กลุ่ม 3 = ม.ปลาย  → เลข 1-3 = ม.4–ม.6 (ออฟเซ็ต +3)
// ★ แปลงรหัสวิชา (เช่น ว11282, ว31101, ว30274) เป็นระดับชั้นที่วิชานี้ใช้ได้
// คืนค่าเป็น array เพราะวิชารหัส 30xxx (เลข digit ที่ 2 = 0) คือวิชาเลือกเสรี ม.ปลาย
// ที่ใช้ร่วมกันได้ทั้ง ม.4, ม.5, ม.6 ไม่ใช่แค่ชั้นใดชั้นหนึ่ง
function parseGradeFromSubjectCode(code?: string): string[] | undefined {
  if (!code) return undefined;
  const match = code.match(/[0-9]+/);
  if (!match || match[0].length < 2) return undefined;
  const digits = match[0];
  const group = digits[0];
  const level = parseInt(digits[1], 10);
  switch (group) {
    case "0": return (level === 2 || level === 3) ? [`อ.${level}`] : undefined;
    case "1": return (level >= 1 && level <= 6) ? [`ป.${level}`] : undefined;
    case "2": return (level >= 1 && level <= 3) ? [`ม.${level}`] : undefined;
    case "3":
      // ★ เลข 0 = รหัสวิชาเลือกเสรี/เพิ่มเติม ม.ปลาย ใช้ร่วมกันได้ทั้ง ม.4–ม.6 (เช่น ว30274)
      if (level === 0) return ["ม.4", "ม.5", "ม.6"];
      return (level >= 1 && level <= 3) ? [`ม.${level + 3}`] : undefined;
    default:  return undefined;
  }
}
function gradeGroupSortKey(g?: string) {
  if (!g) return 999;
  if (g.includes("อนุบาล")) return 0;
  if (g.includes("ประถม"))  return 1;
  if (g.includes("มัธยมศึกษาตอนต้น")) return 2;
  if (g.includes("มัธยมศึกษาตอนปลาย")) return 3;
  return 4;
}

// ★ FIX: สร้าง time slots จาก template เสมอ ไม่ depend on DB schedule_type
// จับคู่ด้วย start_time เท่านั้น (ไม่ filter schedule_type เพื่อ backward compat)
// ⚠️ หมายเหตุสำคัญ: ถ้าเวลาของ template นี้ไม่มีอยู่จริงในตาราง time_slots ของ DB
// (เช่น คาบเฉพาะของอนุบาล 09:30–09:50 ที่ตารางประถมไม่มี) ฟังก์ชันนี้จะสร้าง "virtual slot"
// ที่มี id ขึ้นต้นด้วย tmpl- ให้ใช้แสดงผลไปก่อน แต่ id นี้ไม่ใช่ UUID จริงในฐานข้อมูล
// ถ้าจะบันทึกคาบเรียนลงคาบเวลานี้ ต้องสร้างแถวจริงใน time_slots ก่อนเสมอ (ดู ensureRealTimeSlot)
function buildRoomSlots(scheduleType: string | undefined, allDbSlots: TimeSlot[]): TimeSlot[] {
  const type = scheduleType ?? "primary";
  const tmpl = SCHEDULE_TEMPLATES.find(t => t.key === type) ?? SCHEDULE_TEMPLATES[0];

  return tmpl.slots.map((tmplSlot, idx) => {
    // ✅ FIX: จับคู่ schedule_type ก่อนเสมอ (กันเคสเวลาเดียวกันแต่คนละ schedule_type ชนกัน)
    // ถ้าไม่เจอที่ schedule_type ตรงกัน ค่อย fallback ไปหาแค่ start_time (รองรับ DB เก่าที่ไม่มี schedule_type)
    let dbSlot = allDbSlots.find(
      s => s.start_time.slice(0, 5) === tmplSlot.start_time && s.schedule_type === type
    );
    if (!dbSlot) {
      dbSlot = allDbSlots.find(s => s.start_time.slice(0, 5) === tmplSlot.start_time);
    }
    if (dbSlot) {
      return {
        ...dbSlot,
        slot_label: tmplSlot.slot_label,
        is_break: tmplSlot.is_break,
        end_time: tmplSlot.end_time,
      };
    }
    return {
      id: `tmpl-${type}-${idx}-${tmplSlot.start_time.replace(":", "")}`,
      slot_number: tmplSlot.slot_number,
      start_time: tmplSlot.start_time,
      end_time: tmplSlot.end_time,
      slot_label: tmplSlot.slot_label,
      is_break: tmplSlot.is_break,
      schedule_type: type,
    } as TimeSlot;
  });
}
// ✅ ดึงข้อมูลทุกแถวจาก Supabase แบบไม่จำกัดที่ 1000 แถว (วนดึงทีละหน้าจนครบ)
async function fetchAllRows<T = any>(query: any): Promise<T[]> {
  const pageSize = 1000;
  let from = 0;
  let all: T[] = [];
  while (true) {
    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all = all.concat(data as T[]);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}
function LockedPeriodsModal({ lockedPeriods, academicYearId, allowedGrades, onClose, onReload }: {
  lockedPeriods: { id: string; grade_label: string; day_of_week: number; slot_label: string; label: string }[];
  academicYearId: string; allowedGrades?: string[];
  onClose: () => void; onReload: () => Promise<void>;
}) {
  const gradeOptions = allowedGrades ?? SCHEDULABLE_GRADE_LABELS;
const [grade, setGrade] = useState(gradeOptions[0]);
  const [day, setDay] = useState(1);
  const [slotLabel, setSlotLabel] = useState("");
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);

  const type = scheduleTypeForGradeLabel(grade);
  const tmpl = SCHEDULE_TEMPLATES.find(t => t.key === type)!;
  const periodSlots = tmpl.slots.filter(s => !s.is_break);
  const gradeLocks = lockedPeriods.filter(l => l.grade_label === grade);

  async function addLock() {
    if (!slotLabel || !label.trim()) { alert("กรุณาเลือกคาบและกรอกชื่อกิจกรรม"); return; }
    setSaving(true);
    await (supabase.from("locked_periods") as any).insert([{ grade_label: grade, day_of_week: day, slot_label: slotLabel, label: label.trim(), academic_year_id: academicYearId }]);
    setLabel(""); await onReload(); setSaving(false);
  }
  async function removeLock(id: string) {
    if (!confirm("ยกเลิกการล็อกคาบนี้?")) return;
    await supabase.from("locked_periods").delete().eq("id", id);
    await onReload();
  }

  const inp = "bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2 text-slate-800 text-sm font-bold focus:border-rose-400 focus:outline-none";

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="bg-rose-600 px-6 py-4">
          <h3 className="text-lg font-black text-white">🔒 ล็อกคาบ</h3>
          <p className="text-sm text-white/70">ระบบจัดตารางอัตโนมัติจะข้ามคาบที่ล็อกไว้เสมอ</p>
        </div>
        <div className="p-5 space-y-3 overflow-y-auto flex-1">
          <div className="grid grid-cols-2 gap-2">
            <select value={grade} onChange={e => { setGrade(e.target.value); setSlotLabel(""); }} className={inp}>
              {gradeOptions.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
            <select value={day} onChange={e => setDay(Number(e.target.value))} className={inp}>
              {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
            </select>
            <select value={slotLabel} onChange={e => setSlotLabel(e.target.value)} className={inp}>
              <option value="">— เลือกคาบ —</option>
              {periodSlots.map(s => <option key={s.slot_label} value={s.slot_label}>{s.slot_label} ({s.start_time}-{s.end_time})</option>)}
            </select>
            <input value={label} onChange={e => setLabel(e.target.value)} placeholder="เช่น ลูกเสือ-เนตรนารี" className={inp} />
          </div>
          <button onClick={addLock} disabled={saving} className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-sm disabled:opacity-50">
            {saving ? "⏳..." : "+ เพิ่มคาบล็อก"}
          </button>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {gradeLocks.length === 0 ? <div className="text-center py-6 text-slate-400 text-sm">ยังไม่มีคาบล็อกสำหรับชั้นนี้</div> :
              gradeLocks.map(l => (
                <div key={l.id} className="px-4 py-3 flex items-center justify-between gap-2 bg-white">
                  <p className="text-sm font-bold text-slate-700">🔒 {DAYS[l.day_of_week - 1]} · {l.slot_label} · {l.label}</p>
                  <button onClick={() => removeLock(l.id)} className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600 text-xs font-black">ลบ</button>
                </div>
              ))}
          </div>
        </div>
        <div className="px-5 pb-5 pt-2 border-t border-slate-100"><button onClick={onClose} className="w-full py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-sm">ปิด</button></div>
      </div>
    </div>
  );
}
function BatchAutoArrangeModal({ gradeLabel: initialGrade, allowedGrades, classroomsAll, subjects, teachers,
  entries, allTimeSlots, lockedPeriods, onClose, onArrange }: {
  gradeLabel?: string;
  allowedGrades?: string[];
  classroomsAll: Classroom[];
  subjects: Subject[]; teachers: Teacher[];
  entries: TimetableEntry[]; allTimeSlots: TimeSlot[];
  lockedPeriods: { grade_label: string; day_of_week: number; slot_label: string }[];
  onClose: () => void;
  onArrange: (jobs: { classroom: Classroom; subjectId: string; teacherId: string; teacherId2?: string; assignments: { day_of_week: number; time_slot: TimeSlot }[] }[]) => Promise<void>;
}) {
  const gradeOptions = allowedGrades ?? SCHEDULABLE_GRADE_LABELS;
  const [grade, setGrade] = useState(
  initialGrade && gradeOptions.includes(initialGrade) ? initialGrade : gradeOptions[0]
);
  const gradeRooms = classroomsAll
    .filter(c => getClassroomGradeLabel(c) === grade)
    .sort((a, b) => (a.room_number ?? 0) - (b.room_number ?? 0));

  const [selectedRoomIds, setSelectedRoomIds] = useState<string[]>([]);
  const [roomKind, setRoomKind] = useState<"classroom" | "lab">("classroom");
  const [labOrder, setLabOrder] = useState<"asc" | "desc">("asc");

  const [jobs, setJobs] = useState<SubjectJob[]>([]);
  const [newSubjectId, setNewSubjectId] = useState("");
  const [newTeacherId, setNewTeacherId] = useState("");
  const [newTeacherId2, setNewTeacherId2] = useState("");
  const [newPeriods, setNewPeriods] = useState<number | "">("");
  const [newPairMode, setNewPairMode] = useState<PairMode>("separate");

  const [preview, setPreview] = useState<{ classroom: Classroom; jobResults: { job: SubjectJob; assignments: { day_of_week: number; time_slot: TimeSlot }[]; warnings: string[] }[] }[] | null>(null);
  const [running, setRunning] = useState(false);

  const applicableSubjects = subjects.filter(s => parseGradeFromSubjectCode(s.subject_code)?.includes(grade));
  const newSubject = subjects.find(s => s.id === newSubjectId);

  function toggleRoom(id: string) { setSelectedRoomIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]); setPreview(null); }
  function toggleAllRooms() { setSelectedRoomIds(prev => prev.length === gradeRooms.length ? [] : gradeRooms.map(r => r.id)); setPreview(null); }

  function addJob() {
    const periods = newPeriods === "" ? Number(newSubject?.periods_per_week || 0) : Number(newPeriods);
    if (!newSubjectId || !newTeacherId || periods <= 0) { alert("กรุณาเลือกวิชา ครู และจำนวนคาบ"); return; }
    setJobs(prev => [...prev, { subjectId: newSubjectId, teacherId: newTeacherId, teacherId2: newTeacherId2 || null, periods, pairMode: newPairMode }]);
    setNewSubjectId(""); setNewTeacherId(""); setNewTeacherId2(""); setNewPeriods(""); setNewPairMode("separate");
    setPreview(null);
  }
  function removeJob(idx: number) { setJobs(prev => prev.filter((_, i) => i !== idx)); setPreview(null); }

  function orderedSelectedRooms(): Classroom[] {
    const selected = gradeRooms.filter(r => selectedRoomIds.includes(r.id));
    if (roomKind === "lab") {
      const sorted = [...selected].sort((a, b) => (a.room_number ?? 0) - (b.room_number ?? 0));
      return labOrder === "asc" ? sorted : sorted.reverse();
    }
    return [...selected].sort((a, b) => {
      const ga = getBuildingGroup(a), gb = getBuildingGroup(b);
      if (ga !== gb) return ga - gb;
      return (a.room_number ?? 0) - (b.room_number ?? 0);
    });
  }

  function runPreview() {
    if (selectedRoomIds.length === 0 || jobs.length === 0) { alert("กรุณาเลือกห้องอย่างน้อย 1 ห้อง และเพิ่มวิชาอย่างน้อย 1 วิชา"); return; }
    const results = computeBatchAutoSchedule({
      classroomsOrdered: orderedSelectedRooms(), jobs, roomKind, entries,
      allClassrooms: classroomsAll, allTimeSlots, teachers, lockedPeriods,
    });
    setPreview(results);
  }

  async function confirmArrange() {
    if (!preview) return;
    setRunning(true);
    const flat: { classroom: Classroom; subjectId: string; teacherId: string; teacherId2?: string; assignments: { day_of_week: number; time_slot: TimeSlot }[] }[] = [];
    preview.forEach(r => r.jobResults.forEach(jr => {
      flat.push({ classroom: r.classroom, subjectId: jr.job.subjectId, teacherId: jr.job.teacherId, teacherId2: jr.job.teacherId2 ?? undefined, assignments: jr.assignments });
    }));
    await onArrange(flat);
    setRunning(false);
    onClose();
  }

  const inp = "w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2.5 text-slate-800 text-sm font-bold focus:border-violet-400 focus:outline-none";
  const subjName = (id: string) => { const s = subjects.find(x => x.id === id); return s ? `${s.subject_code} ${s.name_th}` : "—"; };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="bg-violet-600 px-6 py-4">
          <h3 className="text-lg font-black text-white">⚡ จัดตารางอัตโนมัติ (หลายห้อง หลายวิชา)</h3>
          <p className="text-sm text-white/70">เลือกชั้น → ห้อง → เพิ่มวิชาได้หลายวิชา แล้วให้ระบบจัดคาบให้ทันที</p>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-xs font-black text-slate-500 uppercase mb-1.5">ชั้น *</label>
            <select value={grade} onChange={e => { setGrade(e.target.value); setSelectedRoomIds([]); setJobs([]); setPreview(null); }} className={inp}>
              {gradeOptions.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-black text-slate-500 uppercase">ห้องที่จะจัด * ({selectedRoomIds.length}/{gradeRooms.length})</label>
              <button onClick={toggleAllRooms} className="text-xs font-black text-violet-600">เลือกทั้งหมด/ยกเลิก</button>
            </div>
            <div className="flex flex-wrap gap-2 bg-slate-50 border-2 border-slate-200 rounded-xl p-3">
              {gradeRooms.length === 0 && <p className="text-xs text-slate-400">ไม่พบห้องของชั้นนี้</p>}
              {gradeRooms.map(r => (
                <button key={r.id} onClick={() => toggleRoom(r.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black border-2 ${selectedRoomIds.includes(r.id) ? "bg-violet-600 border-violet-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>
                  {r.room_name ?? `ห้อง ${r.room_number}`}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-black text-slate-500 uppercase mb-1.5">ประเภทห้องเรียน *</label>
            <div className="flex gap-2">
              <button onClick={() => { setRoomKind("classroom"); setPreview(null); }}
                className={`flex-1 py-2.5 rounded-xl text-xs font-black border-2 ${roomKind === "classroom" ? "bg-violet-600 border-violet-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>
                🏫 ห้องเรียนทั่วไป
              </button>
              <button onClick={() => { setRoomKind("lab"); setPreview(null); }}
                className={`flex-1 py-2.5 rounded-xl text-xs font-black border-2 ${roomKind === "lab" ? "bg-violet-600 border-violet-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>
                🔬 ห้องปฏิบัติการ
              </button>
            </div>
            {roomKind === "classroom" ? (
              <p className="text-xs text-slate-400 mt-1.5">💡 ห้อง 1–3 และ 4 ขึ้นไปจะถูกจัดให้อยู่ติดกันเสมอ (คนละอาคาร)</p>
            ) : (
              <div className="flex gap-2 mt-2">
                <button onClick={() => { setLabOrder("asc"); setPreview(null); }}
                  className={`flex-1 py-2 rounded-xl text-xs font-black border-2 ${labOrder === "asc" ? "bg-violet-100 border-violet-400 text-violet-700" : "bg-white border-slate-200 text-slate-500"}`}>
                  เรียง 1 → 7
                </button>
                <button onClick={() => { setLabOrder("desc"); setPreview(null); }}
                  className={`flex-1 py-2 rounded-xl text-xs font-black border-2 ${labOrder === "desc" ? "bg-violet-100 border-violet-400 text-violet-700" : "bg-white border-slate-200 text-slate-500"}`}>
                  เรียง 7 → 1
                </button>
              </div>
            )}
          </div>

          <div className="border-t-2 border-dashed border-slate-200 pt-4">
            <label className="block text-xs font-black text-slate-500 uppercase mb-2">➕ เพิ่มวิชาที่จะจัด (เพิ่มได้หลายวิชา)</label>
            <div className="bg-slate-50 border-2 border-slate-200 rounded-xl p-3 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <select value={newSubjectId} onChange={e => setNewSubjectId(e.target.value)} className={inp}>
                  <option value="">— เลือกรายวิชา —</option>
                  {applicableSubjects.map(s => <option key={s.id} value={s.id}>{s.subject_code} {s.name_th}</option>)}
                </select>
                <input type="number" min={1} value={newPeriods === "" ? "" : newPeriods}
                  onChange={e => setNewPeriods(e.target.value === "" ? "" : Number(e.target.value))}
                  placeholder={newSubject?.periods_per_week ? `${newSubject.periods_per_week} คาบ/สัปดาห์ (ค่าเริ่มต้น)` : "จำนวนคาบ/สัปดาห์"}
                  className={inp} />
                <select value={newTeacherId} onChange={e => setNewTeacherId(e.target.value)} className={inp}>
                  <option value="">— เลือกครูผู้สอน —</option>
                  {teachers.map(t => <option key={t.id} value={t.id}>{displayName(t)}</option>)}
                </select>
                <select value={newTeacherId2} onChange={e => setNewTeacherId2(e.target.value)} className={inp}>
                  <option value="">— ครูคนที่ 2 (ถ้ามี) —</option>
                  {teachers.filter(t => t.id !== newTeacherId).map(t => <option key={t.id} value={t.id}>{displayName(t)}</option>)}
                </select>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setNewPairMode("separate")}
                  className={`flex-1 py-2 rounded-xl text-xs font-black border-2 ${newPairMode === "separate" ? "bg-violet-600 border-violet-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>
                  แยกคาบ (คนละวัน)
                </button>
                <button onClick={() => setNewPairMode("double")}
                  className={`flex-1 py-2 rounded-xl text-xs font-black border-2 ${newPairMode === "double" ? "bg-violet-600 border-violet-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>
                  คาบคู่ติดกัน (วันเดียว 2 คาบรวด)
                </button>
              </div>
              <button onClick={addJob} className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-black text-sm">
                + เพิ่มวิชานี้เข้าคิว
              </button>
            </div>
          </div>

          {jobs.length > 0 && (
            <div>
              <label className="block text-xs font-black text-slate-500 uppercase mb-1.5">คิววิชาที่จะจัด ({jobs.length})</label>
              <div className="divide-y divide-slate-100 border-2 border-slate-200 rounded-xl overflow-hidden">
                {jobs.map((j, i) => (
                  <div key={i} className="px-4 py-2.5 flex items-center justify-between gap-2 bg-white">
                    <div className="text-sm">
                      <span className="font-bold text-slate-800">{subjName(j.subjectId)}</span>
                      <span className="text-slate-400"> · {displayName(teachers.find(t => t.id === j.teacherId))}{j.teacherId2 ? ` + ${displayName(teachers.find(t => t.id === j.teacherId2))}` : ""} · {j.periods} คาบ/สัปดาห์ · {j.pairMode === "double" ? "คาบคู่" : "แยกคาบ"}</span>
                    </div>
                    <button onClick={() => removeJob(i)} className="px-2 py-1 rounded-lg bg-red-50 border border-red-200 text-red-600 text-xs font-black shrink-0">ลบ</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button onClick={runPreview} className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm">
            🔍 รันหาคาบว่างให้ดูก่อน
          </button>

          {preview && (
            <div className="space-y-2">
              {preview.map(r => (
                <div key={r.classroom.id} className="bg-violet-50 border-2 border-violet-200 rounded-xl p-3">
                  <p className="text-xs font-black text-violet-700 mb-1.5">{r.classroom.room_name}</p>
                  {r.jobResults.map((jr, i) => (
                    <div key={i} className="mb-1.5 last:mb-0">
                      <p className="text-xs font-bold text-slate-700">{subjName(jr.job.subjectId)} — จัดได้ {jr.assignments.length} คาบ</p>
                      <div className="space-y-0.5 pl-2">
                        {jr.assignments.map((a, k) => (
                          <p key={k} className="text-xs text-slate-600">• {DAYS[a.day_of_week - 1]} · {a.time_slot.slot_label} ({formatTime(a.time_slot.start_time)}-{formatTime(a.time_slot.end_time)})</p>
                        ))}
                      </div>
                      {jr.warnings.map((w, k) => <p key={k} className="text-xs text-amber-600 font-bold pl-2">⚠️ {w}</p>)}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="px-5 pb-5 pt-2 border-t border-slate-100 flex gap-2 shrink-0">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-sm">ยกเลิก</button>
          <button onClick={confirmArrange} disabled={!preview || running}
            className="flex-[2] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm disabled:opacity-50">
            {running ? "⏳ กำลังบันทึก..." : `✅ ยืนยันจัดทั้งหมด ${preview?.reduce((s, r) => s + r.jobResults.reduce((s2, jr) => s2 + jr.assignments.length, 0), 0) ?? 0} คาบ`}
          </button>
        </div>
      </div>
    </div>
  );
}
// ══════════════════════════════════════════════════════════════════════════════
// ── Entry Modal ───────────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════
function EntryModal({ entry, slot, day, classroom, subjects, teachers, academicYearId, traineeIds,
  permission, currentUser, onSave, onRequestChange, onDelete, onClose }: {
  entry?: TimetableEntry; slot: TimeSlot; day: number; classroom: Classroom;
  subjects: Subject[]; teachers: Teacher[]; academicYearId: string; traineeIds: Set<string>;
  permission: "direct" | "request"; // ← เปลี่ยนจาก canEditDirect: boolean
  currentUser: UserProfile;
  onSave: (d: any) => Promise<void>;
  onRequestChange: (d: any) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const canEditDirect = permission === "direct";
  const extraRoles = currentUser.extra_roles ?? [];
  const isHomeroomOnly = !isAdminRole(currentUser.role)
    && !extraRoles.includes("dept_head") && !extraRoles.includes("grade_head");
const isSelectable = (t: Teacher) =>
  t.is_active !== false || t.id === entry?.teacher_id || t.id === entry?.teacher_id_2;
  // ★ ครูคนที่ 1 (ผู้สอนหลัก): ครูทั่วไป/ครูประจำชั้น ล็อกเป็นตัวเองเสมอ
  // dept_head/grade_head เลือกได้เฉพาะในหมวด/สายเดียวกัน, admin เลือกได้ทั้งหมด
  const selectableTeachers = (() => {
    if (canEditDirect && extraRoles.includes("dept_head")) {
      return teachers.filter(isSelectable).filter(t => t.department_id === currentUser.department_id);
    }
    if (canEditDirect && extraRoles.includes("grade_head")) {
      return teachers.filter(isSelectable).filter(t => t.grade_level === currentUser.grade_level);
    }
    if (isHomeroomOnly) {
      return teachers.filter(isSelectable).filter(t => t.id === currentUser.id);
    }
    return teachers.filter(isSelectable); // admin เห็นทั้งหมด
  })();

  const [subjectGroup, setSubjectGroup] = useState("");
  const [subjectId,   setSubjectId]    = useState(entry?.subject_id ?? "");
  // ★ homeroom_teacher/ครูทั่วไป: ล็อก teacher1 เป็นตัวเองอัตโนมัติ
  const [teacherId1,  setTeacherId1]   = useState(entry?.teacher_id ?? (isHomeroomOnly ? currentUser.id : ""));
  const [teacherId2,  setTeacherId2]   = useState(entry?.teacher_id_2 ?? "");
  const [note,        setNote]         = useState("");
  const [loading,     setLoading]      = useState(false);

  // ★ ครูคนที่ 2 (ผู้ร่วมสอน): เปิดให้ครูทุกระดับเลือกได้จากรายชื่อครูทั้งหมด (ยกเว้นคนที่เลือกเป็นครู 1 แล้ว)
  const selectableTeacher2Options = teachers.filter(t => t.id !== teacherId1 && isSelectable(t));
  const dc = DAY_COLORS[day - 1];

  function getRoomGradeLevel() {
  const m = (classroom.room_name ?? "").match(/[ปมอ]\.?(\d+)/);
  return m ? m[1] : "";
}
function getRoomPrefix() {
  const m = (classroom.room_name ?? "").match(/([ปมอ])\./);
  return m ? m[1] + "." : "";
}

const roomGrade      = getRoomGradeLevel();
const roomPrefix     = getRoomPrefix();
const roomGradeLabel = roomPrefix && roomGrade ? `${roomPrefix}${roomGrade}` : ""; // เช่น "ม.4"
const subjectGroups  = [...new Set(subjects.map(s => s.subject_group).filter(Boolean))].sort();

// ★ กรองด้วยการ parse รหัสวิชาแทนการเทียบตัวเลขดิบแบบเดิม (แก้บั๊กกลุ่ม ม.ปลายไม่ match)
const filteredByGrade = roomGradeLabel
  ? subjects.filter(s => parseGradeFromSubjectCode(s.subject_code)?.includes(roomGradeLabel))
  : subjects;
  const useGradeFilter  = filteredByGrade.length > 0;
  const baseSubjects    = useGradeFilter ? filteredByGrade : subjects;
  const filteredSubjects = subjectGroup
    ? baseSubjects.filter(s => s.subject_group === subjectGroup)
    : baseSubjects;

  async function handleSubmit() {
    if (!subjectId || !teacherId1) { alert("กรุณาเลือกวิชาและครูอย่างน้อย 1 คน"); return; }
    setLoading(true);
    const data = {
      id: entry?.id,
      classroom_id: classroom.id,
      subject_id: subjectId, teacher_id: teacherId1, teacher_id_2: teacherId2 || null,
      day_of_week: day, time_slot_id: slot.id,
      // ✅ ส่ง object ของคาบเวลาเต็มๆ ไปด้วย — ใช้ตอนต้องสร้างแถว time_slots จริงใน DB
      // กรณีคาบนี้เป็น virtual slot จาก template (id ขึ้นต้นด้วย tmpl-) ที่ยังไม่มีอยู่จริง
      time_slot: slot,
      academic_year_id: academicYearId,
      old_subject_id: entry?.subject_id, old_teacher_id: entry?.teacher_id, old_teacher_id_2: entry?.teacher_id_2,
      note,
    };

    // ★ FIX: ไม่ต้องรออนุมัติสำหรับครูคนที่ 2 อีกต่อไป — ถ้าผู้ใช้แก้คาบของตัวเอง/มีสิทธิ์แก้ตรง (permission="direct")
    // ก็บันทึกได้ทันทีทั้งครู 1 และครู 2 โดยไม่ต้องผ่านการอนุมัติ
    if (canEditDirect) await onSave(data);
    else await onRequestChange(data);
    setLoading(false);
  }

  const inp = "w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2.5 text-slate-800 text-sm font-bold focus:border-blue-400 focus:outline-none";

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className={`${dc.header} px-6 py-4`}>
          <p className="text-sm text-white/80">{DAYS[day-1]} · {slot.slot_label} · {formatTime(slot.start_time)}–{formatTime(slot.end_time)}</p>
          <h3 className="text-lg font-black text-white mt-0.5">
            {canEditDirect ? (entry ? "✏️ แก้ไขคาบเรียน" : "➕ เพิ่มคาบเรียน") : "📝 เสนอขอแก้ไขคาบเรียน"}
          </h3>
          <p className="text-sm text-white/70">ห้อง {classroom.grade_group} {classroom.room_name}</p>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {!canEditDirect && (
            <div className="bg-amber-50 border-2 border-amber-200 rounded-xl px-4 py-3 flex gap-2">
              <span className="text-amber-500 text-lg shrink-0">⏳</span>
              <div>
                <p className="text-amber-700 font-black text-sm">คำขอต้องรับการอนุมัติก่อน</p>
                <p className="text-amber-600 text-xs">หัวหน้าสาย/หมวด หรือผู้บริหารจะตรวจสอบ</p>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">กลุ่มสาระ</label>
            <select value={subjectGroup} onChange={e => { setSubjectGroup(e.target.value); setSubjectId(""); }} className={inp}>
              <option value="">— ทุกกลุ่มสาระ —</option>
              {subjectGroups.map(g => <option key={g} value={g!}>{g}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">
              รายวิชา *
              {roomGrade && useGradeFilter && (
                <span className="text-slate-400 font-normal normal-case ml-1">(กรองเฉพาะชั้น {roomPrefix}{roomGrade})</span>
              )}
              {roomGrade && !useGradeFilter && (
                <span className="text-amber-500 font-normal normal-case ml-1">(แสดงทุกวิชา)</span>
              )}
            </label>
            <select value={subjectId} onChange={e => setSubjectId(e.target.value)} className={inp}>
              <option value="">— เลือกรายวิชา —</option>
              {filteredSubjects.map(s => <option key={s.id} value={s.id}>{s.subject_code} {s.name_th}</option>)}
            </select>
            {filteredSubjects.length === 0 && (
              <p className="text-xs text-red-500 font-bold mt-1">⚠️ ไม่พบวิชา กรุณาเพิ่มวิชาในระบบ (ดูปุ่ม “➕ ขอเพิ่มรายวิชา” ที่หน้าคำขอ)</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">ครูผู้สอน คนที่ 1 *</label>
            <select value={teacherId1} onChange={e => setTeacherId1(e.target.value)} className={inp} disabled={isHomeroomOnly}>
              <option value="">— เลือกครู —</option>
              {selectableTeachers.map(t => <option key={t.id} value={t.id}>{displayName(t)}</option>)}
            </select>
            {isHomeroomOnly && (
              <p className="text-xs text-amber-600 font-bold mt-1">
                ⚠️ คุณเพิ่มคาบได้เฉพาะชื่อตัวเอง{!canEditDirect ? " (รออนุมัติ)" : " (บันทึกได้ทันที)"}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">
              {teacherId1 && traineeIds.has(teacherId1) ? "ครูพี่เลี้ยง" : "ครูผู้สอน คนที่ 2"}
<span className="text-slate-400 font-normal normal-case"> {teacherId1 && traineeIds.has(teacherId1) ? "(ระบบกำหนดให้อัตโนมัติ)" : "(ถ้ามี — ผู้ร่วมสอน)"}</span>
            </label>
            <select value={teacherId2} onChange={e => setTeacherId2(e.target.value)} className={inp}>
              <option value="">— ไม่มีครูคนที่ 2 —</option>
              {selectableTeacher2Options.map(t => <option key={t.id} value={t.id}>{displayName(t)}</option>)}
            </select>
            <p className="text-xs text-slate-400 font-bold mt-1">
              💡 {canEditDirect ? "เพิ่ม/เปลี่ยนครูคนที่ 2 บันทึกได้ทันที ไม่ต้องรออนุมัติ" : "จะถูกส่งไปพร้อมคำขอแก้ไขคาบนี้เพื่อรออนุมัติ"}
            </p>
          </div>

          {!canEditDirect && (
            <div>
              <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">หมายเหตุ / เหตุผล</label>
              <textarea value={note} onChange={e => setNote(e.target.value)} rows={2}
                placeholder="เช่น สลับคาบกับเพื่อนครู..."
                className="w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2.5 text-slate-800 text-sm resize-none focus:border-blue-400 focus:outline-none" />
            </div>
          )}
        </div>

        <div className="px-5 pb-5 flex gap-2 border-t border-slate-100 pt-4">
          {entry && onDelete && canEditDirect && (
            <button onClick={async () => { if (confirm("ลบคาบนี้?")) { setLoading(true); await onDelete(entry.id); setLoading(false); } }}
              className="px-4 py-2.5 rounded-xl border-2 border-red-200 bg-red-50 text-red-600 font-black text-sm">🗑️ ลบ</button>
          )}
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 bg-white text-slate-600 font-black text-sm">ยกเลิก</button>
          <button onClick={handleSubmit} disabled={loading}
            className="flex-[2] py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm disabled:opacity-50">
            {loading ? "⏳..." : (canEditDirect ? "💾 บันทึก" : "📤 ส่งคำขออนุมัติ")}
          </button>
        </div>
      </div>
    </div>
  );
}

function TeacherCellModal({ teacher, day, slot, entry, classrooms, subjects, teachers, academicYearId, onSave, onDelete, onClose }: {
  teacher: Teacher; day: number; slot: TimeSlot; entry?: TimetableEntry;
  classrooms: Classroom[]; subjects: Subject[]; teachers: Teacher[]; academicYearId: string;
  onSave: (d: any) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const [classroomId, setClassroomId] = useState(entry?.classroom_id ?? "");
  const [subjectId,   setSubjectId]   = useState(entry?.subject_id ?? "");
  const [teacherId2,  setTeacherId2]  = useState(entry?.teacher_id_2 ?? "");
  const [loading,     setLoading]     = useState(false);
  const dc = DAY_COLORS[day - 1];

  const selectedClassroom = classrooms.find(c => c.id === classroomId);
  function roomGradeLabel(c?: Classroom) {
    const m = (c?.room_name ?? "").match(/([ปมอ])\.?(\d+)/);
    return m ? `${m[1]}.${m[2]}` : "";
  }
  const gLabel = roomGradeLabel(selectedClassroom);
  const filteredSubjects = gLabel
  ? subjects.filter(s => parseGradeFromSubjectCode(s.subject_code)?.includes(gLabel))
  : subjects;
  const baseSubjects = filteredSubjects.length > 0 ? filteredSubjects : subjects;
  const selectableTeacher2 = teachers.filter(t => t.id !== teacher.id);

  async function handleSubmit() {
    if (!classroomId || !subjectId) { alert("กรุณาเลือกห้องเรียนและวิชา"); return; }
    setLoading(true);
    await onSave({
      id: entry?.id,
      classroom_id: classroomId,
      subject_id: subjectId,
      teacher_id: teacher.id,          // ★ ล็อกครูคนที่ 1 เป็นครูที่เลือกไว้เสมอ
      teacher_id_2: teacherId2 || null,
      day_of_week: day, time_slot_id: slot.id, time_slot: slot,
      academic_year_id: academicYearId,
    });
    setLoading(false);
  }

  const inp = "w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2.5 text-slate-800 text-sm font-bold focus:border-indigo-400 focus:outline-none";

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className={`${dc.header} px-6 py-4`}>
          <p className="text-sm text-white/80">{DAYS[day - 1]} · {slot.slot_label} · {formatTime(slot.start_time)}–{formatTime(slot.end_time)}</p>
          <h3 className="text-lg font-black text-white mt-0.5">{entry ? "✏️ แก้ไขคาบเรียน" : "➕ เพิ่มคาบเรียน"}</h3>
          <p className="text-sm text-white/70">ครู: {displayName(teacher)}</p>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <div>
            <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">ห้องเรียน *</label>
            <select value={classroomId} onChange={e => { setClassroomId(e.target.value); setSubjectId(""); }} className={inp}>
              <option value="">— เลือกห้องเรียน —</option>
              {classrooms.map(c => <option key={c.id} value={c.id}>{c.grade_group} {c.room_name}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">รายวิชา *</label>
            <select value={subjectId} onChange={e => setSubjectId(e.target.value)} className={inp} disabled={!classroomId}>
              <option value="">— เลือกรายวิชา —</option>
              {baseSubjects.map(s => <option key={s.id} value={s.id}>{s.subject_code} {s.name_th}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">
              ครูผู้สอน คนที่ 2 <span className="text-slate-400 font-normal normal-case">(ถ้ามี)</span>
            </label>
            <select value={teacherId2} onChange={e => setTeacherId2(e.target.value)} className={inp}>
              <option value="">— ไม่มีครูคนที่ 2 —</option>
              {selectableTeacher2.map(t => <option key={t.id} value={t.id}>{displayName(t)}</option>)}
            </select>
          </div>
        </div>

        <div className="px-5 pb-5 flex gap-2 border-t border-slate-100 pt-4">
          {entry && onDelete && (
            <button onClick={async () => { if (confirm("ลบคาบนี้?")) { setLoading(true); await onDelete(entry.id); setLoading(false); } }}
              className="px-4 py-2.5 rounded-xl border-2 border-red-200 bg-red-50 text-red-600 font-black text-sm">🗑️ ลบ</button>
          )}
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 bg-white text-slate-600 font-black text-sm">ยกเลิก</button>
          <button onClick={handleSubmit} disabled={loading}
            className="flex-[2] py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm disabled:opacity-50">
            {loading ? "⏳..." : "💾 บันทึก"}
          </button>
        </div>
      </div>
    </div>
  );
}
// ══════════════════════════════════════════════════════════════════════════════
// ── Change Requests Panel ─────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════
function ChangeRequestsPanel({ requests, subjects, teachers, classrooms, timeSlots, currentUser,
  canApprove, onApprove, onReject }: {
  requests: ChangeRequest[]; subjects: Subject[]; teachers: Teacher[];
  classrooms: Classroom[]; timeSlots: TimeSlot[]; currentUser: UserProfile;
  canApprove: boolean;
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string, reason: string) => Promise<void>;
}) {
  const [rejectId,     setRejectId]     = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [tab,          setTab]          = useState<"pending" | "history">("pending");
  const [loading,      setLoading]      = useState<string | null>(null);

  const pending = requests.filter(r => r.status === "pending");
  const history = requests.filter(r => r.status !== "pending");
  const list    = tab === "pending" ? pending : history;

  function subjectName(id?: string) { return subjects.find(s => s.id === id)?.name_th ?? "—"; }
  function teacherName(id?: string) { const t = teachers.find(t => t.id === id); return t ? displayName(t) : "—"; }
  function roomName(id?: string) { const r = classrooms.find(c => c.id === id); return r ? `${r.grade_group ?? ""} ${r.room_name ?? ""}`.trim() : "—"; }
  function slotLabel(id?: string) {
    for (const tmpl of SCHEDULE_TEMPLATES) {
      const s = tmpl.slots.find((_, i) => `tmpl-${tmpl.key}-${i}` === id || timeSlots.find(ts => ts.id === id));
    }
    return timeSlots.find(s => s.id === id)?.slot_label ?? "—";
  }

  const statusBadge = (s: string) => {
    if (s === "pending")  return <span className="text-xs font-black px-2 py-0.5 rounded-lg bg-amber-100 text-amber-700 border border-amber-300">⏳ รออนุมัติ</span>;
    if (s === "approved") return <span className="text-xs font-black px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-700 border border-emerald-300">✅ อนุมัติแล้ว</span>;
    return <span className="text-xs font-black px-2 py-0.5 rounded-lg bg-red-100 text-red-700 border border-red-300">❌ ปฏิเสธ</span>;
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="bg-slate-50 border-b px-5 py-3 flex items-center justify-between">
        <div>
          <h3 className="font-black text-slate-700">📋 คำขอแก้ไขตารางสอน</h3>
          {pending.length > 0 && <p className="text-xs text-amber-600 font-bold">มี {pending.length} รายการรออนุมัติ</p>}
        </div>
        <div className="flex gap-1">
          {(["pending", "history"] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${tab === t ? "bg-slate-800 text-white" : "bg-white border border-slate-200 text-slate-500"}`}>
              {t === "pending" ? `⏳ รออนุมัติ${pending.length > 0 ? ` (${pending.length})` : ""}` : "📜 ประวัติ"}
            </button>
          ))}
        </div>
      </div>

      {rejectId && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <h3 className="font-black text-slate-800 text-lg mb-3">❌ เหตุผลที่ปฏิเสธ</h3>
            <textarea value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={3}
              placeholder="กรุณาระบุเหตุผล..."
              className="w-full border-2 border-slate-200 rounded-xl px-4 py-3 text-sm resize-none focus:border-red-400 focus:outline-none mb-4" />
            <div className="flex gap-2">
              <button onClick={() => { setRejectId(null); setRejectReason(""); }}
                className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-sm">ยกเลิก</button>
              <button onClick={async () => {
                if (!rejectReason.trim()) { alert("กรุณาระบุเหตุผล"); return; }
                setLoading(rejectId);
                await onReject(rejectId, rejectReason);
                setRejectId(null); setRejectReason(""); setLoading(null);
              }} className="flex-[2] py-2.5 rounded-xl bg-red-500 text-white font-black text-sm">❌ ยืนยันปฏิเสธ</button>
            </div>
          </div>
        </div>
      )}

      <div className="divide-y divide-slate-100">
        {list.length === 0 && (
          <div className="text-center py-10 text-slate-400">
            <p className="text-3xl mb-2">{tab === "pending" ? "✅" : "📭"}</p>
            <p className="font-bold text-sm">{tab === "pending" ? "ไม่มีรายการรออนุมัติ" : "ยังไม่มีประวัติ"}</p>
          </div>
        )}
        {list.map(req => (
          <div key={req.id} className="px-5 py-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  {statusBadge(req.status)}
                  <span className="text-xs text-slate-500 font-bold">
                    {fullName(req.requester)} · ห้อง {roomName(req.classroom_id)} · {DAYS[(req.day_of_week ?? 1) - 1]}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                    <p className="text-xs font-black text-red-500 mb-1">เดิม</p>
                    <p className="font-bold text-slate-700 text-xs">{subjectName(req.old_subject_id)}</p>
                    <p className="text-slate-500 text-xs">{teacherName(req.old_teacher_id)}</p>
                  </div>
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                    <p className="text-xs font-black text-emerald-600 mb-1">ใหม่ที่ขอ</p>
                    <p className="font-bold text-slate-700 text-xs">{subjectName(req.new_subject_id)}</p>
                    <p className="text-slate-500 text-xs">{teacherName(req.new_teacher_id)}</p>
                  </div>
                </div>
                {req.note && <p className="text-xs text-slate-500 mt-2 bg-slate-50 rounded-lg px-3 py-1.5">💬 {req.note}</p>}
                {req.reject_reason && <p className="text-xs text-red-600 mt-2 bg-red-50 rounded-lg px-3 py-1.5">❌ {req.reject_reason}</p>}
                <p className="text-xs text-slate-400 mt-1">{new Date(req.created_at).toLocaleDateString("th-TH", { day:"numeric", month:"short", year:"numeric" })}</p>
              </div>
              {canApprove && req.status === "pending" && (
                <div className="flex gap-2 shrink-0">
                  <button disabled={loading === req.id}
                    onClick={async () => { setLoading(req.id); await onApprove(req.id); setLoading(null); }}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-sm disabled:opacity-50">
                    {loading === req.id ? "⏳" : "✅ อนุมัติ"}
                  </button>
                  <button onClick={() => setRejectId(req.id)}
                    className="px-4 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white font-black text-sm">❌ ปฏิเสธ</button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Subject Addition Request Modal + Panel ────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════
function AddSubjectRequestModal({ subjects, onClose, onSubmit }: {
  subjects: Subject[]; onClose: () => void; onSubmit: (d: { subject_code: string; name_th: string; grade_level: string; subject_group: string }) => Promise<void>;
}) {
  const existingGroups = [...new Set(subjects.map(s => s.subject_group).filter(Boolean))].sort() as string[];
  const [subjectCode,  setSubjectCode]  = useState("");
  const [nameTh,       setNameTh]       = useState("");
  const [gradeLevel,   setGradeLevel]   = useState(ALL_GRADE_LABELS[0]);
  const [subjectGroup, setSubjectGroup] = useState("");
  const [loading,      setLoading]      = useState(false);

  const inp = "w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2.5 text-slate-800 text-sm font-bold focus:border-emerald-400 focus:outline-none";

  async function handleSubmit() {
    if (!subjectCode.trim() || !nameTh.trim() || !gradeLevel) {
      alert("กรุณากรอกรหัสวิชา ชื่อวิชา และเลือกชั้น");
      return;
    }
    setLoading(true);
    await onSubmit({ subject_code: subjectCode.trim(), name_th: nameTh.trim(), grade_level: gradeLevel, subject_group: subjectGroup.trim() });
    setLoading(false);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="bg-emerald-600 px-6 py-4">
          <h3 className="text-lg font-black text-white">➕ ขอเพิ่มรายวิชาใหม่</h3>
          <p className="text-sm text-white/70">ส่งคำขอให้แอดมิน/ผู้บริหารตรวจสอบและอนุมัติ</p>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <div>
            <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">รหัสวิชา *</label>
            <input value={subjectCode} onChange={e => setSubjectCode(e.target.value)} placeholder="เช่น ว31101" className={inp} />
          </div>
          <div>
            <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">ชื่อวิชา *</label>
            <input value={nameTh} onChange={e => setNameTh(e.target.value)} placeholder="เช่น วิทยาศาสตร์พื้นฐาน" className={inp} />
          </div>
          <div>
            <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">ชั้น *</label>
            <select value={gradeLevel} onChange={e => setGradeLevel(e.target.value)} className={inp}>
              {ALL_GRADE_LABELS.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">
              กลุ่มสาระ <span className="text-slate-400 font-normal normal-case">(ถ้ามี)</span>
            </label>
            <input value={subjectGroup} onChange={e => setSubjectGroup(e.target.value)}
              placeholder="เช่น วิทยาศาสตร์และเทคโนโลยี" list="subject-group-suggestions" className={inp} />
            <datalist id="subject-group-suggestions">
              {existingGroups.map(g => <option key={g} value={g} />)}
            </datalist>
          </div>
        </div>

        <div className="px-5 pb-5 flex gap-2 border-t border-slate-100 pt-4">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 bg-white text-slate-600 font-black text-sm">ยกเลิก</button>
          <button onClick={handleSubmit} disabled={loading}
            className="flex-[2] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm disabled:opacity-50">
            {loading ? "⏳..." : "📤 ส่งคำขอ"}
          </button>
        </div>
      </div>
    </div>
  );
}

function SubjectRequestsPanel({ requests, canApprove, onApprove, onReject }: {
  requests: SubjectAdditionRequest[];
  canApprove: boolean;
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string, reason: string) => Promise<void>;
}) {
  const [rejectId,     setRejectId]     = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [tab,          setTab]          = useState<"pending" | "history">("pending");
  const [loading,      setLoading]      = useState<string | null>(null);

  const pending = requests.filter(r => r.status === "pending");
  const history = requests.filter(r => r.status !== "pending");
  const list    = tab === "pending" ? pending : history;

  const statusBadge = (s: string) => {
    if (s === "pending")  return <span className="text-xs font-black px-2 py-0.5 rounded-lg bg-amber-100 text-amber-700 border border-amber-300">⏳ รออนุมัติ</span>;
    if (s === "approved") return <span className="text-xs font-black px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-700 border border-emerald-300">✅ อนุมัติแล้ว</span>;
    return <span className="text-xs font-black px-2 py-0.5 rounded-lg bg-red-100 text-red-700 border border-red-300">❌ ปฏิเสธ</span>;
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="bg-slate-50 border-b px-5 py-3 flex items-center justify-between">
        <div>
          <h3 className="font-black text-slate-700">📚 คำขอเพิ่มรายวิชาใหม่</h3>
          {pending.length > 0 && <p className="text-xs text-amber-600 font-bold">มี {pending.length} รายการรออนุมัติ</p>}
        </div>
        <div className="flex gap-1">
          {(["pending", "history"] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${tab === t ? "bg-slate-800 text-white" : "bg-white border border-slate-200 text-slate-500"}`}>
              {t === "pending" ? `⏳ รออนุมัติ${pending.length > 0 ? ` (${pending.length})` : ""}` : "📜 ประวัติ"}
            </button>
          ))}
        </div>
      </div>

      {rejectId && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <h3 className="font-black text-slate-800 text-lg mb-3">❌ เหตุผลที่ปฏิเสธ</h3>
            <textarea value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={3}
              placeholder="กรุณาระบุเหตุผล..."
              className="w-full border-2 border-slate-200 rounded-xl px-4 py-3 text-sm resize-none focus:border-red-400 focus:outline-none mb-4" />
            <div className="flex gap-2">
              <button onClick={() => { setRejectId(null); setRejectReason(""); }}
                className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-sm">ยกเลิก</button>
              <button onClick={async () => {
                if (!rejectReason.trim()) { alert("กรุณาระบุเหตุผล"); return; }
                setLoading(rejectId);
                await onReject(rejectId, rejectReason);
                setRejectId(null); setRejectReason(""); setLoading(null);
              }} className="flex-[2] py-2.5 rounded-xl bg-red-500 text-white font-black text-sm">❌ ยืนยันปฏิเสธ</button>
            </div>
          </div>
        </div>
      )}

      <div className="divide-y divide-slate-100">
        {list.length === 0 && (
          <div className="text-center py-10 text-slate-400">
            <p className="text-3xl mb-2">{tab === "pending" ? "✅" : "📭"}</p>
            <p className="font-bold text-sm">{tab === "pending" ? "ไม่มีรายการรออนุมัติ" : "ยังไม่มีประวัติ"}</p>
          </div>
        )}
        {list.map(req => (
          <div key={req.id} className="px-5 py-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  {statusBadge(req.status)}
                  <span className="text-xs text-slate-500 font-bold">{fullName(req.requester)}</span>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 inline-block">
                  <p className="font-bold text-slate-700 text-sm">{req.subject_code} · {req.name_th}</p>
                  <p className="text-slate-500 text-xs">ชั้น {req.grade_level}{req.subject_group ? ` · ${req.subject_group}` : ""}</p>
                </div>
                {req.reject_reason && <p className="text-xs text-red-600 mt-2 bg-red-50 rounded-lg px-3 py-1.5">❌ {req.reject_reason}</p>}
                <p className="text-xs text-slate-400 mt-1">{new Date(req.created_at).toLocaleDateString("th-TH", { day:"numeric", month:"short", year:"numeric" })}</p>
              </div>
              {canApprove && req.status === "pending" && (
                <div className="flex gap-2 shrink-0">
                  <button disabled={loading === req.id}
                    onClick={async () => { setLoading(req.id); await onApprove(req.id); setLoading(null); }}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-sm disabled:opacity-50">
                    {loading === req.id ? "⏳" : "✅ อนุมัติ"}
                  </button>
                  <button onClick={() => setRejectId(req.id)}
                    className="px-4 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white font-black text-sm">❌ ปฏิเสธ</button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GradeScheduleManager({ currentUser, isAdmin, teachers, classrooms, subjects, timeSlots, entries, academicYearId, onSaveEntry, onDeleteEntry, gradeLevelName }: {
  currentUser: UserProfile; isAdmin: boolean; teachers: Teacher[]; classrooms: Classroom[];
  subjects: Subject[]; timeSlots: TimeSlot[]; entries: TimetableEntry[]; academicYearId: string;
  onSaveEntry: (d: any) => Promise<void>; onDeleteEntry: (id: string) => Promise<void>; gradeLevelName: (gradeLevel: string) => string;
}) {
  const allGradeLevels = ([...new Set(teachers.map(t => t.grade_level).filter(Boolean))] as string[])
    .sort((a, b) => gradeLevelName(a).localeCompare(gradeLevelName(b), "th", { numeric: true }));
  const [gradeFilter, setGradeFilter] = useState(isAdmin ? (allGradeLevels[0] ?? "") : (currentUser.grade_level ?? ""));
  const [selectedTeacherId, setSelectedTeacherId] = useState("");
  const [cellModal, setCellModal] = useState<{ day: number; slot: TimeSlot; entry?: TimetableEntry } | null>(null);

  const gradeTeachers = teachers.filter(t => t.grade_level === gradeFilter);
  const teacher = teachers.find(t => t.id === selectedTeacherId);
  const myEntries = entries.filter(e => e.teacher_id === selectedTeacherId || e.teacher_id_2 === selectedTeacherId);

  const subjectColorMap: Record<string, typeof SUBJECT_COLORS[0]> = {};
  subjects.forEach((s, i) => { subjectColorMap[s.id] = SUBJECT_COLORS[i % SUBJECT_COLORS.length]; });

  return (
    <div>
      <div className="mb-4 flex gap-2 flex-wrap items-center">
        {isAdmin && (
          <select value={gradeFilter} onChange={e => { setGradeFilter(e.target.value); setSelectedTeacherId(""); }}
            className="bg-white border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold">
            {allGradeLevels.map(g => <option key={g} value={g}>{gradeLevelName(g)}</option>)}
          </select>
        )}
        <select value={selectedTeacherId} onChange={e => setSelectedTeacherId(e.target.value)}
          className="bg-white border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold flex-1 min-w-[200px]">
          <option value="">— เลือกครูในสาย {gradeLevelName(gradeFilter)} —</option>
          {gradeTeachers.map(t => <option key={t.id} value={t.id}>{displayName(t)}</option>)}
        </select>
      </div>

      {!teacher ? (
        <div className="text-center py-16 text-slate-400 bg-white rounded-2xl border border-slate-200">
          กรุณาเลือกครูเพื่อจัดตารางสอน
        </div>
      ) : (
        <>
          <h3 className="font-black text-slate-700 mb-3">📅 ตารางสอน: {displayName(teacher)} ({myEntries.length} คาบ)</h3>
          {(["kindergarten", "primary", "junior", "senior"] as const).map(type => {
            const slots = buildRoomSlots(type, timeSlots);
            const roomsOfType = classrooms.filter(c => (c.schedule_type ?? "primary") === type);
            const entriesOfType = myEntries.filter(e => roomsOfType.some(r => r.id === e.classroom_id));
            const label = SCHEDULE_TEMPLATES.find(t => t.key === type)?.label ?? type;

            return (
              <div key={type} className="mb-6">
                <p className="text-xs font-black text-slate-400 uppercase mb-2">{label}</p>
                <div className="w-full rounded-2xl border border-slate-200 shadow-sm bg-white overflow-x-auto">
                  <table className="border-collapse w-full" style={{ minWidth: "600px" }}>
                    <thead>
                      <tr>
                        <th className="px-2 py-3 bg-slate-50 border-b-2 border-r-2 border-slate-200 text-slate-400 font-black text-xs uppercase text-center sticky left-0 z-10">วัน / คาบ</th>
                        {slots.map(slot => (
                          <th key={slot.id} className={`px-1 py-2 border-b-2 border-r border-slate-200 text-center font-black ${slot.is_break ? "bg-slate-100 text-slate-400" : "bg-slate-50 text-slate-600"}`}>
                            <div className="text-xs">{slot.slot_label}</div>
                            <div className="text-[10px] font-normal text-slate-400">{formatTime(slot.start_time)}–{formatTime(slot.end_time)}</div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[1, 2, 3, 4, 5].map(day => {
                        const dc = DAY_COLORS[day - 1];
                        return (
                          <tr key={day} className="border-b border-slate-100">
                            <td className={`px-2 py-3 border-r-2 border-slate-200 sticky left-0 z-10 ${dc.bg}`}>
                              <div className={`font-black text-sm ${dc.text}`}>{DAYS[day - 1]}</div>
                            </td>
                            {slots.map(slot => {
                              if (slot.is_break) return (
                                <td key={slot.id} className="bg-slate-50 border-r border-slate-100 text-center p-0">
                                  <div className="text-[9px] text-slate-300 font-bold">พัก</div>
                                </td>
                              );
                              const entry = entriesOfType.find(e => e.day_of_week === day && e.time_slot_id === slot.id)
                                ?? entriesOfType.find(e => e.day_of_week === day && (timeSlots.find(s => s.id === e.time_slot_id)?.start_time.slice(0,5) === slot.start_time));
                              const colors = entry ? (subjectColorMap[entry.subject_id] ?? SUBJECT_COLORS[0]) : null;
                              const subject = entry ? (subjects.find(s => s.id === entry.subject_id) ?? (entry as any).subject) : null;
                              const room = entry ? classrooms.find(c => c.id === entry.classroom_id) : null;
                              return (
                                <td key={slot.id} className="p-1 align-top border-r border-slate-100">
                                  {entry && colors ? (
                                    <div
                                      className={`rounded-xl border-2 px-2 py-2 cursor-pointer hover:shadow-md ${colors.bg} ${colors.border} ${colors.text}`}
                                      style={{ minHeight: "80px" }}
                                      onClick={() => setCellModal({ day, slot, entry })}>
                                      <p className="font-black text-xs leading-tight line-clamp-2 mb-1">
  {(subject as any)?.name_th ?? "—"}
  {(subject as any)?.subject_code && (
    <span className="block text-[9px] font-bold opacity-60">{(subject as any).subject_code}</span>
  )}
</p>
{room && <p className="text-[10px] font-bold opacity-70">{room.grade_group} {room.room_name}</p>}
                                    </div>
                                  ) : (
                                    <div
                                      className="rounded-xl border-2 border-dashed border-slate-200 cursor-pointer hover:border-indigo-300 hover:bg-indigo-50 flex items-center justify-center"
                                      style={{ minHeight: "80px" }}
                                      onClick={() => setCellModal({ day, slot })}>
                                      <span className="text-slate-300 text-2xl">+</span>
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </>
      )}

      {cellModal && teacher && (
        <TeacherCellModal
          teacher={teacher} day={cellModal.day} slot={cellModal.slot} entry={cellModal.entry}
          classrooms={classrooms} subjects={subjects} teachers={teachers} academicYearId={academicYearId}
          onSave={async (d) => { await onSaveEntry(d); setCellModal(null); }}
          onDelete={async (id) => { await onDeleteEntry(id); setCellModal(null); }}
          onClose={() => setCellModal(null)}
        />
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Timetable Grid ────────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════
function TimetableGrid({ classroom, entries, timeSlots, allTimeSlots, subjects, teachers, academicYearId, traineeIds,
  currentUser, clubPeriod, clubsForGrade, onSave, onRequestChange, onDelete }: {
  classroom: Classroom; entries: TimetableEntry[]; timeSlots: TimeSlot[]; allTimeSlots: TimeSlot[];
  subjects: Subject[]; teachers: Teacher[]; academicYearId: string;
  currentUser: UserProfile; traineeIds: Set<string>;
  clubPeriod?: ClubPeriod; clubsForGrade: Club[];
  onSave: (d: any) => Promise<void>;
  onRequestChange: (d: any) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {

  const [modal, setModal] = useState<{ slot: TimeSlot; day: number; entry?: TimetableEntry; permission: "direct"|"request" } | null>(null);

  // ✅ FIX (root cause): จับคู่ entry กับ slot ด้วย "เวลาเริ่ม" เป็น fallback แทนการเทียบ time_slot_id ตรงๆ อย่างเดียว
  // เพราะ time_slots อาจมีหลาย record ที่เวลาเดียวกันแต่คนละ id (คนละ schedule_type)
  // ทำให้คาบเรียนที่ผูกกับ id หนึ่ง ถูกมองไม่เห็นเมื่อตารางที่ render ใช้อีก id หนึ่งที่เวลาเดียวกัน
  const startTimeMap: Record<string, string> = {};
  allTimeSlots.forEach(s => { startTimeMap[s.id] = (s.start_time ?? "").slice(0, 5); });

  function getEntry(day: number, slot: TimeSlot) {
    const slotStart = (slot.start_time ?? "").slice(0, 5);
    return entries.find(e => {
      if (e.day_of_week !== day) return false;
      if (e.time_slot_id === slot.id) return true;               // ตรงกันตรงๆ
      return startTimeMap[e.time_slot_id] === slotStart;          // ตรงกันด้วยเวลา (id ต่างกันแต่เวลาเดียวกัน)
    });
  }

  const subjectColorMap: Record<string, typeof SUBJECT_COLORS[0]> = {};
  subjects.forEach((s, i) => { subjectColorMap[s.id] = SUBJECT_COLORS[i % SUBJECT_COLORS.length]; });

  function getPermissionForEntry(user: UserProfile, entry: { teacher_id?: string; teacher_id_2?: string } | undefined, teachers: Teacher[]): "direct" | "request" | "deny" {
  const extraRoles = user.extra_roles ?? [];

  // admin/director/deputy_director (หรือโรลใดๆ ที่มีคำว่า admin): แก้ทุกอย่างตรง ไม่ต้องรอ
  if (isAdminRole(user.role)) return "direct";

  // dept_head: แก้/เพิ่มได้เฉพาะครูใน department เดียวกัน ไม่ต้องรอ
  if (extraRoles.includes("dept_head")) {
    if (!entry) return "direct"; // เพิ่มคาบใหม่ — อนุญาต (จะกรองรายชื่อครูตอนเลือกแทน)
    const t1 = teachers.find(t => t.id === entry.teacher_id);
    const t2 = entry.teacher_id_2 ? teachers.find(t => t.id === entry.teacher_id_2) : null;
    const sameDept = (t1?.department_id === user.department_id) || (t2?.department_id === user.department_id);
    return sameDept ? "direct" : "deny";
  }

  // grade_head: แก้/เพิ่มได้เฉพาะครูใน grade_level เดียวกัน ไม่ต้องรอ
  if (extraRoles.includes("grade_head")) {
    if (!entry) return "direct";
    const t1 = teachers.find(t => t.id === entry.teacher_id);
    const t2 = entry.teacher_id_2 ? teachers.find(t => t.id === entry.teacher_id_2) : null;
    const sameGrade = (t1?.grade_level === user.grade_level) || (t2?.grade_level === user.grade_level);
    return sameGrade ? "direct" : "deny";
  }

  // homeroom_teacher: เพิ่ม/แก้คาบของตัวเองได้ทันที ไม่ต้องรออนุมัติ (จำกัดให้เลือกได้เฉพาะชื่อตัวเอง)
  if (user.role === "homeroom_teacher") {
    if (!entry) return "direct"; // เพิ่มคาบใหม่ — ล็อกชื่อครูเป็นตัวเองใน EntryModal
    const isMine = entry.teacher_id === user.id || entry.teacher_id_2 === user.id;
    return isMine ? "direct" : "deny";
  }

  // ครูทั่วไป (subject_teacher ฯลฯ): ขอเพิ่ม/แก้ได้เฉพาะคาบของตัวเอง — ต้องรออนุมัติ
  if (!entry) return "request"; // เพิ่มคาบใหม่ — เป็นคำขอ
  const isMine = entry.teacher_id === user.id || entry.teacher_id_2 === user.id;
  return isMine ? "request" : "deny";
}

  // ★ FIX: ทุก role คลิกได้ แต่ต่างกันที่ผลลัพธ์
  // admin → แก้ตรง | ครู → ส่งคำขอ (เฉพาะคาบตัวเอง หรือช่องว่าง)
  function getCellPermission(entry?: TimetableEntry): "direct" | "request" | "deny" {
    return getPermissionForEntry(currentUser, entry, teachers);
  }

  return (
    <>
      {modal && (
        <EntryModal
          entry={modal.entry} slot={modal.slot} day={modal.day} classroom={classroom}
          subjects={subjects} teachers={teachers} academicYearId={academicYearId} 
          permission={modal.permission} currentUser={currentUser} 
          onSave={async (d) => { await onSave(d); setModal(null); }}
          onRequestChange={async (d) => { await onRequestChange(d); setModal(null); }}
          onDelete={async (id) => { await onDelete(id); setModal(null); }}
          onClose={() => setModal(null)} traineeIds={traineeIds}
        />
      )}

      <div className="w-full rounded-2xl border border-slate-200 shadow-sm bg-white overflow-x-auto">
        <table className="border-collapse w-full" style={{ minWidth: "600px" }}>
          <colgroup>
            <col style={{ width: "80px", minWidth: "70px" }} />
            {timeSlots.map(slot => (
              <col key={slot.id} style={{ width: slot.is_break ? "52px" : undefined, minWidth: slot.is_break ? "44px" : "110px" }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th className="px-2 py-3 bg-slate-50 border-b-2 border-r-2 border-slate-200 text-slate-400 font-black text-xs uppercase text-center sticky left-0 z-10">
                วัน / คาบ
              </th>
              {timeSlots.map(slot => (
                <th key={slot.id} className={`px-1 py-2 border-b-2 border-r border-slate-200 text-center font-black ${slot.is_break ? "bg-slate-100 text-slate-400" : "bg-slate-50 text-slate-600"}`}>
                  {slot.is_break ? (
                    <div className="text-[9px] leading-tight opacity-60"><div>{slot.slot_label}</div><div>{formatTime(slot.start_time)}</div></div>
                  ) : (
                    <><div className="text-xs text-slate-700">{slot.slot_label}</div><div className="text-[10px] font-normal text-slate-400">{formatTime(slot.start_time)}–{formatTime(slot.end_time)}</div></>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[1, 2, 3, 4, 5].map(day => {
              const dc = DAY_COLORS[day - 1];
              return (
                <tr key={day} className="border-b border-slate-100">
                  <td className={`px-2 py-3 border-r-2 border-slate-200 sticky left-0 z-10 ${dc.bg}`}>
                    <div className={`font-black text-sm ${dc.text}`}>{DAYS[day - 1]}</div>
                    <div className={`text-[10px] ${dc.text} opacity-60`}>{DAY_SHORT[day - 1]}</div>
                  </td>
                  {timeSlots.map(slot => {
    const isClubSlot = clubPeriod && clubPeriod.day_of_week === day && clubPeriod.slot_label === slot.slot_label;
    if (isClubSlot) {
      return (
        <td key={slot.id} className="p-1 align-top border-r border-slate-100">
          <div className="rounded-xl border-2 border-purple-300 bg-purple-50 flex flex-col items-center justify-center text-center px-1"
            style={{ minHeight: "92px" }}
            title={clubsForGrade.map(c => `${c.name}${c.room_note ? " " + c.room_note : ""} (${displayName(c.teacher)})`).join("\n")}>
            <span className="font-black text-purple-700 text-sm">🎪 ชุมนุม</span>
            {clubsForGrade.length > 0 && (
              <p className="text-[9px] text-purple-500 font-bold mt-1 leading-tight line-clamp-3">
                {clubsForGrade.map(c => displayName(c.teacher)).join(", ")}
              </p>
            )}
          </div>
        </td>
      );
    }
                    if (slot.is_break) return (
                      <td key={slot.id} className="bg-slate-50 border-r border-slate-100 text-center p-0">
                        <div className="text-[9px] text-slate-300 font-bold" style={{ writingMode: "vertical-rl", whiteSpace: "nowrap", margin: "0 auto" }}>พัก</div>
                      </td>
                    );

                    const entry    = getEntry(day, slot);
                      const perm     = getCellPermission(entry);
                      const clickable = perm !== "deny";
                      const colors   = entry ? (subjectColorMap[entry.subject_id] ?? SUBJECT_COLORS[0]) : null;
                      const teacher1 = entry ? (teachers.find(t => t.id === entry.teacher_id) ?? (entry as any).teacher) : null;
                      const teacher2 = entry?.teacher_id_2 ? (teachers.find(t => t.id === entry.teacher_id_2) ?? (entry as any).teacher2) : null;
                      const subject  = entry ? (subjects.find(s => s.id === entry.subject_id) ?? (entry as any).subject) : null;
                      const isMyClass = entry?.teacher_id === currentUser.id || entry?.teacher_id_2 === currentUser.id;

                    return (
                      <td key={slot.id} className="p-1 align-top border-r border-slate-100">
                        {entry && colors ? (
                          <div
                            className={`rounded-xl border-2 px-2 py-2 transition-all
                              ${colors.bg} ${colors.border} ${colors.text}
                              ${clickable ? "cursor-pointer hover:shadow-md hover:scale-[1.01]" : ""}
                              ${isMyClass ? "ring-2 ring-offset-1 ring-blue-400" : ""}`}
                            style={{ minHeight: "92px" }}
                            onClick={() => clickable && setModal({ slot, day, entry, permission: perm === "direct" ? "direct" : "request" })}>
                            <p className="font-black text-xs leading-tight line-clamp-2 mb-1">
  {(subject as any)?.name_th ?? "—"}
  {(subject as any)?.subject_code && (
    <span className="block text-[9px] font-bold opacity-60">{(subject as any).subject_code}</span>
  )}
</p>
<p className="text-[11px] font-bold opacity-80 leading-tight">{displayName(teacher1)}{teacher1?.is_active === false && <span className="text-[9px] font-black bg-red-500 text-white px-1.5 py-0.5 rounded">⚠️ ครูย้ายออก</span>}</p>
                            {teacher2 && <p className="text-[11px] font-bold opacity-80 leading-tight mt-0.5">
  {isMentorEntry(entry, traineeIds) ? "👨‍🏫 ครูพี่เลี้ยง: " : ""}{displayName(teacher2)}
</p>}
                            {isMyClass && <span className="text-[9px] font-black bg-blue-500 text-white px-1.5 py-0.5 rounded mt-1 inline-block">ฉัน</span>}
                          </div>
                        ) : (
                          clickable ? (
                            <div className="rounded-xl border-2 border-dashed border-slate-200 cursor-pointer hover:border-blue-300 hover:bg-blue-50 transition-all flex items-center justify-center"
                              style={{ minHeight: "92px" }}
                              onClick={() => setModal({ slot, day, permission: perm === "direct" ? "direct" : "request" })}>
                              <span className="text-slate-300 text-2xl">+</span>
                            </div>
                          ) : (
                            <div className="rounded-xl border-2 border-dashed border-slate-100" style={{ minHeight: "92px" }} />
                          )
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ── Schedule Settings Modal ────────────────────────────────────────────────────
function ScheduleSettingsModal({ onClose, onApply }: { onClose: () => void; onApply: (type: string) => Promise<void> }) {
  const [selected, setSelected] = useState("primary");
  const [loading,  setLoading]  = useState(false);
  const tmpl = SCHEDULE_TEMPLATES.find(t => t.key === selected)!;
  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="bg-slate-800 px-6 py-4"><h3 className="text-lg font-black text-white">⚙️ ตั้งค่าตารางเวลา</h3></div>
        <div className="p-6">
          <div className="flex gap-2 mb-5">
            {SCHEDULE_TEMPLATES.map(t => (
              <button key={t.key} onClick={() => setSelected(t.key)}
                className={`flex-1 py-2.5 rounded-xl text-xs font-black border-2 ${selected === t.key ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="bg-slate-50 rounded-xl border border-slate-200 overflow-hidden divide-y divide-slate-200">
            {tmpl.slots.map((s, i) => (
              <div key={i} className={`flex items-center gap-3 px-4 py-2 ${s.is_break ? "bg-amber-50" : ""}`}>
                <span className={`text-xs font-black w-16 ${s.is_break ? "text-amber-600" : "text-blue-600"}`}>{s.is_break ? "พัก" : s.slot_label}</span>
                <span className="text-xs text-slate-500">{formatTime(s.start_time)} – {formatTime(s.end_time)}</span>
                {s.is_break && <span className="text-xs text-amber-500 font-bold">{s.slot_label}</span>}
              </div>
            ))}
          </div>
        </div>
        <div className="px-6 pb-6 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-sm">ยกเลิก</button>
          <button onClick={async () => { setLoading(true); await onApply(selected); setLoading(false); onClose(); }} disabled={loading}
            className="flex-[2] py-2.5 rounded-xl bg-blue-600 text-white font-black text-sm disabled:opacity-50">
            {loading ? "⏳..." : "✅ ใช้ตารางเวลานี้"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ClubManagementModal({ clubPeriods, clubs, teachers, academicYearId, onClose, onReload }: {
  clubPeriods: ClubPeriod[]; clubs: Club[]; teachers: Teacher[]; academicYearId: string;
  onClose: () => void; onReload: () => Promise<void>;
}) {
  const [tab, setTab] = useState<"periods" | "clubs">("periods");
  const [savingPeriod, setSavingPeriod] = useState<string | null>(null);
  const [newClub, setNewClub] = useState({ name: "", teacher_id: "", grade_label: "ม.1", room_note: "" });
  const [savingClub, setSavingClub] = useState(false);

  async function savePeriod(grade: string, day: number, slotLabel: string) {
    if (!day || !slotLabel) return;
    setSavingPeriod(grade);
    const existing = clubPeriods.find(p => p.grade_label === grade);
    if (existing) {
      await (supabase.from("club_periods") as any).update({ day_of_week: day, slot_label: slotLabel }).eq("id", existing.id);
    } else {
      await (supabase.from("club_periods") as any).insert([{ grade_label: grade, day_of_week: day, slot_label: slotLabel, academic_year_id: academicYearId }]);
    }
    await onReload();
    setSavingPeriod(null);
  }

  async function addClub() {
    if (!newClub.name.trim() || !newClub.teacher_id) { alert("กรุณากรอกชื่อชุมนุมและเลือกครู"); return; }
    setSavingClub(true);
    await (supabase.from("clubs") as any).insert([{
      name: newClub.name.trim(), teacher_id: newClub.teacher_id, grade_label: newClub.grade_label,
      room_note: newClub.room_note.trim() || null, academic_year_id: academicYearId,
    }]);
    setNewClub(v => ({ ...v, name: "", teacher_id: "", room_note: "" }));
    await onReload();
    setSavingClub(false);
  }

  async function deleteClub(id: string) {
    if (!confirm("ลบชุมนุมนี้?")) return;
    await supabase.from("clubs").delete().eq("id", id);
    await onReload();
  }

  const inp = "bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2 text-slate-800 text-sm font-bold focus:border-purple-400 focus:outline-none";

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="bg-purple-600 px-6 py-4 flex items-center justify-between">
          <h3 className="text-lg font-black text-white">🎪 จัดการชุมนุม</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-white/20 hover:bg-white/30 text-white font-black">✕</button>
        </div>
        <div className="flex border-b border-slate-100 px-6">
          {(["periods", "clubs"] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-3 text-sm font-black border-b-2 ${tab === t ? "border-purple-500 text-purple-600" : "border-transparent text-slate-400"}`}>
              {t === "periods" ? "🕐 คาบชุมนุมแต่ละชั้น" : "📋 รายชื่อชุมนุม"}
            </button>
          ))}
        </div>
        <div className="p-5 overflow-y-auto flex-1 space-y-3">
          {tab === "periods" && GRADE_LABELS_MS.map(grade => {
            const type = scheduleTypeForGradeLabel(grade);
            const tmpl = SCHEDULE_TEMPLATES.find(t => t.key === type)!;
            const periodSlots = tmpl.slots.filter(s => !s.is_break);
            const existing = clubPeriods.find(p => p.grade_label === grade);
            return (
              <div key={grade} className="bg-slate-50 rounded-xl border border-slate-200 p-3 flex items-center gap-3 flex-wrap">
                <span className="font-black text-slate-700 w-14">{grade}</span>
                <select id={`day-${grade}`} defaultValue={existing?.day_of_week ?? ""}
                  onChange={e => savePeriod(grade, Number(e.target.value), (document.getElementById(`slot-${grade}`) as HTMLSelectElement)?.value)}
                  className={inp + " w-32"}>
                  <option value="">— วัน —</option>
                  {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
                </select>
                <select id={`slot-${grade}`} defaultValue={existing?.slot_label ?? ""}
                  onChange={e => savePeriod(grade, Number((document.getElementById(`day-${grade}`) as HTMLSelectElement)?.value) || (existing?.day_of_week ?? 0), e.target.value)}
                  className={inp + " w-40"}>
                  <option value="">— คาบ —</option>
                  {periodSlots.map(s => <option key={s.slot_label} value={s.slot_label}>{s.slot_label} ({s.start_time}-{s.end_time})</option>)}
                </select>
                {savingPeriod === grade && <span className="text-xs text-purple-500 font-bold">⏳...</span>}
                {existing && <span className="text-xs text-emerald-600 font-bold">✅ {DAYS[existing.day_of_week - 1]} · {existing.slot_label}</span>}
              </div>
            );
          })}

          {tab === "clubs" && (
            <>
              <div className="bg-purple-50 border-2 border-purple-200 rounded-xl p-4 space-y-2">
                <p className="text-xs font-black text-purple-600 uppercase">+ เพิ่มชุมนุมใหม่</p>
                <div className="grid grid-cols-2 gap-2">
                  <input value={newClub.name} onChange={e => setNewClub(v => ({ ...v, name: e.target.value }))} placeholder="ชื่อชุมนุม เช่น ภาษาอังกฤษ" className={inp} />
                  <select value={newClub.grade_label} onChange={e => setNewClub(v => ({ ...v, grade_label: e.target.value }))} className={inp}>
                    {GRADE_LABELS_MS.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <select value={newClub.teacher_id} onChange={e => setNewClub(v => ({ ...v, teacher_id: e.target.value }))} className={inp}>
                    <option value="">— เลือกครูผู้ดูแล —</option>
                    {teachers.map(t => <option key={t.id} value={t.id}>{displayName(t)}</option>)}
                  </select>
                  <input value={newClub.room_note} onChange={e => setNewClub(v => ({ ...v, room_note: e.target.value }))} placeholder="ห้องที่ระบุ (ถ้ามี) เช่น 2/1" className={inp} />
                </div>
                <button onClick={addClub} disabled={savingClub} className="w-full py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black text-sm disabled:opacity-50">
                  {savingClub ? "⏳ กำลังบันทึก..." : "+ เพิ่มชุมนุม"}
                </button>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {clubs.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-sm">ยังไม่มีชุมนุม</div>
                ) : clubs.map(c => (
                  <div key={c.id} className="px-4 py-3 flex items-center justify-between gap-2 bg-white">
                    <div>
                      <p className="font-bold text-slate-800 text-sm">🎪 {c.name} <span className="text-slate-400 font-normal">· {c.grade_label}{c.room_note ? ` · ${c.room_note}` : ""}</span></p>
                      <p className="text-xs text-slate-500">{displayName(c.teacher)}</p>
                    </div>
                    <button onClick={() => deleteClub(c.id)} className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600 text-xs font-black">🗑️ ลบ</button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Personal Timetable Grid ────────────────────────────────────────────────────
function PersonalTimetableGrid({ myEntries, myClubBlocks, timeSlots, allTimeSlots, subjects, teachers, classrooms, userId, traineeIds }: {
  myEntries: TimetableEntry[];
  myClubBlocks: { dayOfWeek: number; slotLabel: string; club: Club }[];traineeIds: Set<string>;
  timeSlots: TimeSlot[]; allTimeSlots: TimeSlot[]; subjects: Subject[]; teachers: Teacher[]; classrooms: Classroom[]; userId: string;
}) {
  const subjectColorMap: Record<string, typeof SUBJECT_COLORS[0]> = {};
  subjects.forEach((s, i) => { subjectColorMap[s.id] = SUBJECT_COLORS[i % SUBJECT_COLORS.length]; });

  // ✅ FIX: จับคู่ด้วยเวลาเริ่มเหมือนกับ TimetableGrid
  const startTimeMap: Record<string, string> = {};
  allTimeSlots.forEach(s => { startTimeMap[s.id] = (s.start_time ?? "").slice(0, 5); });

  function getMyEntry(day: number, slot: TimeSlot) {
  const slotStart = (slot.start_time ?? "").slice(0, 5);
  const matches = myEntries.filter(e =>
    e.day_of_week === day && (e.time_slot_id === slot.id || startTimeMap[e.time_slot_id] === slotStart));
  return matches.find(e => !(isMentorEntry(e, traineeIds) && e.teacher_id_2 === userId)) ?? matches[0];
}
  return (
    <div className="w-full rounded-2xl border border-slate-200 shadow-sm bg-white overflow-x-auto">
      <table className="border-collapse w-full" style={{ minWidth: "600px" }}>
        <colgroup>
          <col style={{ width: "80px", minWidth: "70px" }} />
          {timeSlots.map(slot => (
            <col key={slot.id} style={{ width: slot.is_break ? "52px" : undefined, minWidth: slot.is_break ? "44px" : "110px" }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th className="px-2 py-3 bg-slate-50 border-b-2 border-r-2 border-slate-200 text-slate-400 font-black text-xs uppercase text-center sticky left-0 z-10">วัน / คาบ</th>
            {timeSlots.map(slot => (
              <th key={slot.id} className={`px-1 py-2 border-b-2 border-r border-slate-200 text-center font-black ${slot.is_break ? "bg-slate-100 text-slate-400" : "bg-slate-50 text-slate-600"}`}>
                {slot.is_break
                  ? <div className="text-[9px] leading-tight opacity-60"><div>{slot.slot_label}</div><div>{formatTime(slot.start_time)}</div></div>
                  : <><div className="text-xs">{slot.slot_label}</div><div className="text-[10px] font-normal text-slate-400">{formatTime(slot.start_time)}–{formatTime(slot.end_time)}</div></>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[1, 2, 3, 4, 5].map(day => {
            const dc = DAY_COLORS[day - 1];
            return (
              <tr key={day} className="border-b border-slate-100">
                <td className={`px-2 py-3 border-r-2 border-slate-200 sticky left-0 z-10 ${dc.bg}`}>
                  <div className={`font-black text-sm ${dc.text}`}>{DAYS[day - 1]}</div>
                  <div className={`text-[10px] ${dc.text} opacity-60`}>{DAY_SHORT[day - 1]}</div>
                </td>
                {timeSlots.map(slot => {
                  if (slot.is_break) return (
                    <td key={slot.id} className="bg-slate-50 border-r border-slate-100 text-center p-0">
                      <div className="text-[9px] text-slate-300 font-bold" style={{ writingMode: "vertical-rl", whiteSpace: "nowrap", margin: "0 auto" }}>พัก</div>
                    </td>
                  );

                  // ★ เช็คชุมนุมก่อนคาบปกติ
    const clubBlock = myClubBlocks.find(b => b.dayOfWeek === day && b.slotLabel === slot.slot_label);
    if (clubBlock) {
      const c = clubBlock.club;
      return (
        <td key={slot.id} className="p-1 align-top border-r border-slate-100">
          <div className="rounded-xl border-2 border-purple-300 bg-purple-50 px-2 py-2 ring-2 ring-offset-1 ring-purple-400" style={{ minHeight: "92px" }}>
            <p className="font-black text-xs leading-tight text-purple-700 mb-1">
              🎪 ชุมนุม{c.name}{c.room_note ? ` ${c.room_note}` : ""}
            </p>
            <p className="text-[10px] font-bold text-purple-500">({displayName(teachers.find(t => t.id === userId))})</p>
          </div>
        </td>
      );
    }

                  
                  const entry = getMyEntry(day, slot);
if (!entry) return <td key={slot.id} className="p-1 border-r border-slate-100"><div className="rounded-xl border-2 border-dashed border-slate-100" style={{ minHeight: "92px" }} /></td>;
const colors  = subjectColorMap[entry.subject_id] ?? SUBJECT_COLORS[0];
const subject = subjects.find(s => s.id === entry.subject_id) ?? (entry as any).subject;
const room    = classrooms.find(c => c.id === entry.classroom_id);
// ★ ย้ายมาตรงนี้
const otherTeacherId = entry.teacher_id === userId ? entry.teacher_id_2 : entry.teacher_id;
const otherTeacher = otherTeacherId ? teachers.find(t => t.id === otherTeacherId) : null;
const mentor = isMentorEntry(entry, traineeIds);
const iAmMentor = mentor && entry.teacher_id_2 === userId;
return (
  <td key={slot.id} className="p-1 align-top border-r border-slate-100">
    <div className={`rounded-xl border-2 px-2 py-2 ${colors.bg} ${colors.border} ${colors.text} ring-2 ring-offset-1 ring-blue-400`} style={{ minHeight: "92px" }}>
      <p className="font-black text-xs leading-tight line-clamp-2 mb-1">
  {(subject as any)?.name_th ?? "—"}
  {(subject as any)?.subject_code && (
    <span className="block text-[9px] font-bold opacity-60">{(subject as any).subject_code}</span>
  )}
</p>
{room && <p className="text-[10px] font-bold opacity-70">{room.grade_group} {room.room_name}</p>}
      {otherTeacher && <p className="text-[10px] font-bold opacity-70">
  {iAmMentor ? "ดูแลนิสิต: " : mentor ? "ครูพี่เลี้ยง: " : "ร่วมกับ "}{displayName(otherTeacher)}</p>}
<span className="text-[9px] font-black bg-blue-500 text-white px-1.5 py-0.5 rounded mt-1 inline-block">
  {iAmMentor ? "ครูพี่เลี้ยง" : entry.teacher_id_2 === userId ? "ครู 2" : "ครู 1"}
</span>
    </div>
  </td>
);
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DayDetailModal({ day, entries, clubBlocks, timeSlots, subjects, teachers, classrooms, traineeIds, userId, onClose }: {
  day: number; entries: TimetableEntry[]; clubBlocks: { dayOfWeek: number; slotLabel: string; club: Club }[];
  timeSlots: TimeSlot[]; subjects: Subject[];
  teachers: Teacher[]; classrooms: Classroom[]; traineeIds: Set<string>; userId: string; onClose: () => void;
}) {
  const dc = DAY_COLORS[day - 1];
  const dayEntries = entries
    .filter(e => e.day_of_week === day)
    .map(e => ({ ...e, slot: timeSlots.find(s => s.id === e.time_slot_id) }))
    .sort((a, b) => (a.slot?.start_time ?? "").localeCompare(b.slot?.start_time ?? ""));

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className={`${dc.header} px-6 py-4 shrink-0`}>
          <h3 className="text-lg font-black text-white">📅 วัน{DAYS[day - 1]} · {dayEntries.length + clubBlocks.length} คาบ</h3>
        </div>
        <div className="p-5 overflow-y-auto space-y-2">
          {dayEntries.length === 0 && clubBlocks.length === 0 ? (
            <p className="text-center text-slate-400 py-8 font-bold">ไม่มีคาบสอนในวันนี้</p>
          ) : dayEntries.map(e => {
            const subject = subjects.find(s => s.id === e.subject_id) ?? (e as any).subject;
            const room = classrooms.find(c => c.id === e.classroom_id);
            const isMe2 = e.teacher_id_2 === userId;
            const otherTeacherId = isMe2 ? e.teacher_id : e.teacher_id_2;
            const otherTeacher = otherTeacherId ? teachers.find(t => t.id === otherTeacherId) : null;
            return (
              <div key={e.id} className="rounded-xl border-2 border-slate-100 bg-slate-50 px-4 py-3 flex items-center gap-3">
                <div className="shrink-0 text-center w-16">
                  <p className="text-xs font-black text-slate-500">{e.slot?.slot_label ?? "—"}</p>
                  <p className="text-[10px] text-slate-400">{formatTime(e.slot?.start_time ?? "")}</p>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-black text-slate-800 text-sm truncate">
  {(subject as any)?.name_th ?? "—"}
  {(subject as any)?.subject_code && (
    <span className="ml-1 text-[10px] font-bold text-slate-400">{(subject as any).subject_code}</span>
  )}
</p>
                </div>
                {otherTeacher && <span className="text-[10px] font-bold text-slate-400 shrink-0">+ {displayName(otherTeacher)}</span>}
                {isMe2 && <span className="text-[9px] font-black bg-purple-500 text-white px-1.5 py-0.5 rounded shrink-0">
  {isMentorEntry(e, traineeIds) ? "ครูพี่เลี้ยง" : "ครู 2"}</span>}
              </div>
            );
          })}
          {clubBlocks.map(b => (
  <div key={b.club.id} className="rounded-xl border-2 border-purple-200 bg-purple-50 px-4 py-3 flex items-center gap-3">
    <div className="shrink-0 text-center w-16">
      <p className="text-xs font-black text-purple-600">{b.slotLabel}</p>
    </div>
    <p className="font-black text-purple-700 text-sm truncate">
      🎪 ชุมนุม{b.club.name}
      <span className="ml-1 text-[10px] font-bold text-purple-400">{b.club.grade_label}</span>
    </p>
  </div>
))}
        </div>
        <div className="px-5 pb-5 pt-2 border-t border-slate-100 shrink-0">
          <button onClick={onClose} className="w-full py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-sm">ปิด</button>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Teacher Conflict Panel (ตรวจสอบครูสอนซ้อนคาบ) ─────────────────────────────
// ★ ใช้ร่วมกันทั้งในแท็บ "duplicates" (แอดมิน, ลบได้) และแท็บ "คำขอ" (ทุกโรล, ดูอย่างเดียวถ้าไม่ใช่แอดมิน)
// ══════════════════════════════════════════════════════════════════════════════
function TeacherConflictPanel({ groups, classrooms, allClassrooms, subjects, teachers, timeSlots, canManage, onDeleteEntry, scopeLabel }: {
  groups: { key: string; list: { teacherId: string; entry: TimetableEntry }[] }[];
  classrooms: Classroom[]; allClassrooms: Classroom[]; subjects: Subject[]; teachers: Teacher[]; timeSlots: TimeSlot[];
  canManage: boolean;
  onDeleteEntry: (id: string) => Promise<void>;
  scopeLabel?: string; // ★ ข้อความอธิบายขอบเขตที่แสดง เช่น "เฉพาะคาบของคุณ" สำหรับครูทั่วไป
}) {
  return (
    <div>
      <div className="mb-4">
        <h2 className="text-lg font-black text-slate-800">👤 ตรวจสอบครูสอนซ้อนคาบ</h2>
        <p className="text-slate-400 text-sm">
          {scopeLabel ?? "ครูคนเดียวกันถูกจัดให้สอนคนละห้องในวัน/เวลาเดียวกัน (สอนพร้อมกัน 2 ที่ไม่ได้)"}
        </p>
      </div>
      {groups.length === 0 ? (
        <div className="text-center py-10 text-slate-400 bg-white rounded-2xl border border-slate-200">
          <p className="text-3xl mb-2">✅</p>
          <p className="font-bold text-sm">ไม่พบครูสอนซ้อนคาบ</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map(({ key, list }) => {
            const teacher = teachers.find(t => t.id === list[0].teacherId);
            const dayOfWeek = list[0].entry.day_of_week;
            const slot = timeSlots.find(s => s.id === list[0].entry.time_slot_id);
            return (
              <div key={key} className="bg-white rounded-2xl border-2 border-rose-200 shadow-sm overflow-hidden">
                <div className="bg-rose-50 border-b border-rose-200 px-5 py-3">
                  <p className="font-black text-rose-700 text-sm">
                    ⚠️ {displayName(teacher)} · {DAYS[(dayOfWeek ?? 1) - 1]} · {slot?.slot_label ?? "—"} ({formatTime(slot?.start_time ?? "")}–{formatTime(slot?.end_time ?? "")})
<span className="ml-2 text-[10px] font-black px-1.5 py-0.5 rounded bg-rose-200 text-rose-800">
  ปี {key.split("|").slice(-2, -1)[0] || "—"} · เทอม {key.split("|").pop()}
</span>
                  </p>
                  <p className="text-rose-600 text-xs font-bold">ถูกจัดสอนพร้อมกัน {list.length} ห้อง</p>
                </div>
                <div className="divide-y divide-slate-100">
                  {list.map(({ entry: e }) => {
                    const room = classrooms.find(c => c.id === e.classroom_id) ?? allClassrooms.find(c => c.id === e.classroom_id);
                    const subject = subjects.find(s => s.id === e.subject_id) ?? (e as any).subject;
                    return (
                      <div key={e.id} className="px-5 py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-bold text-slate-800 text-sm">ห้อง {room?.grade_group} {room?.room_name}</p>
                          <p className="text-slate-500 text-xs">{(subject as any)?.name_th ?? "—"}</p>
                        </div>
                        {canManage && (
                          <button
                            onClick={async () => { if (confirm(`ลบคาบนี้ออกจากห้อง ${room?.room_name}?`)) { await onDeleteEntry(e.id); } }}
                            className="px-3 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white font-black text-xs shrink-0">
                            🗑️ ลบคาบนี้
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── สอนชดเชย (Makeup Schedule) v2 ─────────────────────────────────────────────

type MakeupSession = {
  id: string;
  date: string;               // วันที่ "สอนชดเชย" (YYYY-MM-DD, ค.ศ.)
  replacesDate?: string;      // วันที่ที่หยุดไป และถูกชดเชย (YYYY-MM-DD)
  sourceDay: number;          // 1=จันทร์ … 5=ศุกร์ → ใช้ "ตารางของวันไหน"
  periods: "all" | string[];  // "all" = ทั้งวัน · หรือระบุ slot_label เช่น ["คาบ 1"]
  startTime?: string;         // เวลาพิเศษ (ถ้ามี) แสดงแทนเวลาปกติ
  endTime?: string;
  note: string;
};

// ค่าเริ่มต้น (ใช้เมื่อยังไม่มีข้อมูลในตาราง makeup_sessions)
const DEFAULT_MAKEUP_SESSIONS: MakeupSession[] = [
  { id: "m1", date: "2026-12-10", replacesDate: "2026-12-28", sourceDay: 1, periods: "all", note: "ใช้ตารางวันจันทร์" },
  { id: "m2", date: "2026-12-12", replacesDate: "2026-12-29", sourceDay: 2, periods: "all", note: "ใช้ตารางวันอังคาร" },
  ...["2026-12-18", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"].map((date, i): MakeupSession => ({
    id: `m${3 + i}`, date, replacesDate: "2026-12-30", sourceDay: 3, periods: [`คาบ ${i + 1}`],
    startTime: "07:30", endTime: "08:30", note: `คาบ ${i + 1} ของวันพุธ`,
  })),
];

const MAKEUP_HOLIDAY_NOTE = "โรงเรียนหยุด 28 ธ.ค. 2569 – 3 ม.ค. 2570 · สอนชดเชยตามกำหนดด้านล่าง";
const TH_WEEKDAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
function thaiDate(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return `วัน${TH_WEEKDAYS[d.getDay()]}ที่ ${d.getDate()} ${TH_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`;
}
function thaiDateShort(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return `${d.getDate()} ${TH_MONTHS[d.getMonth()]} ${String(d.getFullYear() + 543).slice(2)}`;
}

// รายชื่อคาบทั้งหมดที่เลือกได้ (รวมทุกระดับชั้น)
const ALL_PERIOD_LABELS = [...new Set(SCHEDULE_TEMPLATES.flatMap(t => t.slots.filter(s => !s.is_break).map(s => s.slot_label)))]
  .sort((a, b) => parseInt(a.replace(/\D/g, "") || "0") - parseInt(b.replace(/\D/g, "") || "0"));

function rowToSession(r: any): MakeupSession {
  return {
    id: r.id, date: r.date, replacesDate: r.replaces_date ?? undefined, sourceDay: r.source_day,
    periods: r.periods_all ? "all" : (r.periods ?? []),
    startTime: r.start_time || undefined, endTime: r.end_time || undefined, note: r.note ?? "",
  };
}
function sessionToRow(s: Omit<MakeupSession, "id">) {
  return {
    date: s.date, replaces_date: s.replacesDate || null, source_day: s.sourceDay,
    periods_all: s.periods === "all", periods: s.periods === "all" ? null : s.periods,
    start_time: s.startTime || null, end_time: s.endTime || null, note: s.note || null,
  };
}

function makeupTimeLabel(s: MakeupSession, slot: TimeSlot) {
  return s.startTime ? `${s.startTime}–${s.endTime}` : `${formatTime(slot.start_time)}–${formatTime(slot.end_time)}`;
}

// ══════════════════════════════════════════════════════════════════════════════
// แพตช์: แสดง/ไม่แสดง "เวลาวันชด" และ "เวลาวันจริง"

// ═════════════════════════ ส่วน A ═════════════════════════
type MakeupTimeDisplay = { showMakeup: boolean; showReal: boolean };

// คืนบรรทัดเวลาที่จะแสดง
//  - เวลาวันชด  = เวลาที่ตั้งไว้ตอนเพิ่มวันชด (ถ้าไม่ตั้ง ใช้เวลาปกติของคาบ)
//  - เวลาวันจริง = เวลาปกติของคาบนั้นในตารางวันที่ถูกชดเชย
//  ถ้าเปิดทั้งสองแต่เวลาเท่ากัน จะแสดงบรรทัดเดียว
// ★ เวลาวันชดของระดับมัธยม (ม.1–ม.6) — แก้ตรงนี้ที่เดียวถ้าต้องการเปลี่ยน
const MAKEUP_SECONDARY_TIME = { start: "07:40", end: "08:30" };
function isSecondaryRoomForMakeup(room?: { room_name?: string } | null): boolean {
  return !!room && getClassroomGradeLabel(room).startsWith("ม.");
}

function makeupTimeLines(
  s: MakeupSession, slot: TimeSlot, d: MakeupTimeDisplay, room?: Classroom | null
): { label: string; text: string }[] {
  const real = `${formatTime(slot.start_time)}–${formatTime(slot.end_time)}`;
  let makeup = real;
  if (s.startTime && s.endTime) {
    makeup = isSecondaryRoomForMakeup(room)
      ? `${MAKEUP_SECONDARY_TIME.start}–${MAKEUP_SECONDARY_TIME.end}`
      : `${s.startTime}–${s.endTime}`;
  }
  if (d.showMakeup && d.showReal && makeup === real) return [{ label: "เวลา", text: real }];
  const out: { label: string; text: string }[] = [];
  if (d.showMakeup) out.push({ label: "เวลาวันชด", text: makeup });
  if (d.showReal) out.push({ label: "เวลาวันจริง", text: real });
  return out;
}


// ═════════════════════════ ส่วน B ═════════════════════════
type MakeupPrintOptions = {
  orientation: "portrait" | "landscape"; columns: 1 | 2;
  showMakeupTime: boolean; showRealTime: boolean;
};

// ── เลือกขอบเขต + รูปแบบการพิมพ์ ───────────────────────────────────────────────
function MakeupPrintModal({ rooms, sessions, onClose, onPrint }: {
  rooms: Classroom[]; sessions: MakeupSession[]; onClose: () => void;
  onPrint: (rooms: Classroom[], sessions: MakeupSession[], opts: MakeupPrintOptions) => void;
}) {
  const [scope, setScope] = useState<"room" | "grade" | "level" | "school">("grade");
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? "");

  const gradeLabels = [...new Set(rooms.map(r => getClassroomGradeLabel(r)).filter(Boolean))]
    .sort((a, b) => {
      const ia = ALL_GRADE_LABELS.indexOf(a), ib = ALL_GRADE_LABELS.indexOf(b);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    });
  const [gradeLabel, setGradeLabel] = useState(gradeLabels[0] ?? "");

  const levels = ([...new Set(rooms.map(r => r.grade_group).filter(Boolean))] as string[])
    .sort((a, b) => gradeGroupSortKey(a) - gradeGroupSortKey(b));
  const [level, setLevel] = useState(levels[0] ?? "");

  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [columns, setColumns] = useState<1 | 2>(1);
  const [showMakeupTime, setShowMakeupTime] = useState(true);
  const [showRealTime, setShowRealTime] = useState(true);

  const sortedSessions = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  const [selIds, setSelIds] = useState<string[]>(sortedSessions.map(s => s.id));
  const toggle = (id: string) => setSelIds(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]);

  const chosenRooms =
    scope === "room" ? rooms.filter(r => r.id === roomId)
    : scope === "grade" ? rooms.filter(r => getClassroomGradeLabel(r) === gradeLabel)
    : scope === "level" ? rooms.filter(r => r.grade_group === level)
    : rooms;
  const chosenSessions = sortedSessions.filter(s => selIds.includes(s.id));

  const inp = "w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2.5 text-slate-800 text-sm font-bold focus:border-teal-400 focus:outline-none";
  const pill = (active: boolean) =>
    `flex-1 py-2.5 rounded-xl text-xs font-black border-2 ${active ? "bg-teal-600 border-teal-600 text-white" : "bg-white border-slate-200 text-slate-600"}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="bg-slate-800 px-6 py-4">
          <h3 className="text-lg font-black text-white">🖨️ พิมพ์ตารางสอนชดเชย</h3>
          <p className="text-sm text-white/70">1 ห้อง = 1 หน้า A4 · ย่ออัตโนมัติให้พอดีหน้า · ไม่มีแถบเมนู</p>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-xs font-black text-slate-500 uppercase mb-1.5">ขอบเขตการพิมพ์</label>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setScope("room")} className={pill(scope === "room")}>🚪 ทีละห้อง</button>
              <button onClick={() => setScope("grade")} className={pill(scope === "grade")}>🏷️ ทีละชั้น (เช่น ป.1)</button>
              <button onClick={() => setScope("level")} className={pill(scope === "level")}>📚 ทีละระดับ</button>
              <button onClick={() => setScope("school")} className={pill(scope === "school")}>🏫 ทั้งโรงเรียน</button>
            </div>
          </div>

          {scope === "room" && (
            <select value={roomId} onChange={e => setRoomId(e.target.value)} className={inp}>
              {rooms.map(r => <option key={r.id} value={r.id}>{r.grade_group} {r.room_name}</option>)}
            </select>
          )}
          {scope === "grade" && (
            <select value={gradeLabel} onChange={e => setGradeLabel(e.target.value)} className={inp}>
              {gradeLabels.map(g => <option key={g} value={g}>{g} ทุกห้อง ({rooms.filter(r => getClassroomGradeLabel(r) === g).length} ห้อง)</option>)}
            </select>
          )}
          {scope === "level" && (
            <select value={level} onChange={e => setLevel(e.target.value)} className={inp}>
              {levels.map(g => <option key={g} value={g}>{g} ({rooms.filter(r => r.grade_group === g).length} ห้อง)</option>)}
            </select>
          )}

          <div>
            <label className="block text-xs font-black text-slate-500 uppercase mb-1.5">ทิศทางกระดาษ</label>
            <div className="flex gap-2">
              <button onClick={() => setOrientation("portrait")} className={pill(orientation === "portrait")}>📄 แนวตั้ง</button>
              <button onClick={() => setOrientation("landscape")} className={pill(orientation === "landscape")}>🖼️ แนวนอน</button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-black text-slate-500 uppercase mb-1.5">จำนวนคอลัมน์</label>
            <div className="flex gap-2">
              <button onClick={() => setColumns(1)} className={pill(columns === 1)}>▮ 1 คอลัมน์</button>
              <button onClick={() => setColumns(2)} className={pill(columns === 2)}>▮▮ 2 คอลัมน์ (แบ่งครึ่ง)</button>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">💡 คาบเยอะ แนะนำ “แนวนอน + 2 คอลัมน์” หรือ “แนวตั้ง + 2 คอลัมน์”</p>
          </div>

          <div>
            <label className="block text-xs font-black text-slate-500 uppercase mb-1.5">เวลาที่แสดงในตาราง</label>
            <div className="flex gap-2">
              <button onClick={() => setShowMakeupTime(v => !v)} className={pill(showMakeupTime)}>
                {showMakeupTime ? "✅" : "⬜"} เวลาวันชด
              </button>
              <button onClick={() => setShowRealTime(v => !v)} className={pill(showRealTime)}>
                {showRealTime ? "✅" : "⬜"} เวลาวันจริง
              </button>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">เวลาวันชด = เวลาที่สอนชดเชยจริง · เวลาวันจริง = เวลาปกติของคาบนั้นในวันที่ถูกชดเชย (ปิดทั้งคู่ = ไม่แสดงเวลา)</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-black text-slate-500 uppercase">วันที่จะพิมพ์ ({chosenSessions.length}/{sortedSessions.length})</label>
              <button onClick={() => setSelIds(selIds.length === sortedSessions.length ? [] : sortedSessions.map(s => s.id))}
                className="text-xs font-black text-teal-600">เลือกทั้งหมด/ยกเลิก</button>
            </div>
            <div className="border-2 border-slate-200 rounded-xl divide-y divide-slate-100 max-h-44 overflow-y-auto">
              {sortedSessions.map(s => (
                <label key={s.id} className="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-slate-50">
                  <input type="checkbox" checked={selIds.includes(s.id)} onChange={() => toggle(s.id)} />
                  <span className="text-xs font-bold text-slate-700">
                    {thaiDateShort(s.date)} · {s.periods === "all" ? "ทั้งวัน" : s.periods.join(", ")}
                    <span className="text-slate-400"> (แทน{s.replacesDate ? thaiDateShort(s.replacesDate) : `วัน${DAYS[s.sourceDay - 1]}`})</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            <p className="text-[11px] font-bold text-amber-700">
              จะพิมพ์ {chosenRooms.length} ห้อง (ห้องที่ไม่มีคาบชดเชยจะถูกข้าม) · ในหน้าต่างพิมพ์ของเบราว์เซอร์ กด “More settings” แล้วปิด “Headers and footers” เพื่อไม่ให้มี URL/เลขหน้าติดมา
            </p>
          </div>
        </div>
        <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-sm">ยกเลิก</button>
          <button disabled={chosenRooms.length === 0 || chosenSessions.length === 0}
            onClick={() => onPrint(chosenRooms, chosenSessions, { orientation, columns, showMakeupTime, showRealTime })}
            className="flex-[2] py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-sm disabled:opacity-50">🖨️ พิมพ์</button>
        </div>
      </div>
    </div>
  );
}

// ── ตารางภายในหน้าพิมพ์ ───────────────────────────────────────────────────────
type PrintRow = { s: MakeupSession; cells: { slot: TimeSlot; entry?: TimetableEntry }[] };

function MakeupPrintTable({ rows, compact, fs, disp, room, subjectOf, teacherOf }: {
  rows: PrintRow[]; compact: boolean; fs: number; disp: MakeupTimeDisplay; room: Classroom;
  subjectOf: (e: TimetableEntry) => any; teacherOf: (id?: string | null) => any;
}) {
  const bd = "1px solid #475569";
  const th: React.CSSProperties = { border: bd, padding: "3px 5px", background: "#e2e8f0", fontWeight: 800, textAlign: "center" };
  const td: React.CSSProperties = { border: bd, padding: "3px 5px", verticalAlign: "middle" };
  const small: React.CSSProperties = { fontSize: fs - 2.5, color: "#64748b", fontWeight: 600 };
  const showTime = disp.showMakeup || disp.showReal;

  const TimeLines = ({ s, slot }: { s: MakeupSession; slot: TimeSlot }) => (
    <>
      {makeupTimeLines(s, slot, disp, room).map(l => (
        <div key={l.label} style={{ whiteSpace: "nowrap" }}>
          <span style={small}>{l.label} </span>{l.text}
        </div>
      ))}
    </>
  );

  return (
    <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "auto" }}>
      <thead>
        {compact ? (
          <tr><th style={th}>วันที่สอนชดเชย / สอนแทน</th><th style={th}>{showTime ? "คาบ · เวลา" : "คาบ"}</th><th style={th}>รายวิชา / ครู</th></tr>
        ) : (
          <tr>
            <th style={th}>วันที่สอนชดเชย</th><th style={th}>สอนแทนวัน</th><th style={th}>คาบ</th>
            {showTime && <th style={th}>เวลา</th>}
            <th style={th}>รายวิชา</th><th style={th}>ครูผู้สอน</th>
          </tr>
        )}
      </thead>
      <tbody>
        {rows.map(({ s, cells }) => cells.map(({ slot, entry }, ci) => {
          const e = entry!;
          const subj = subjectOf(e);
          const t1 = teacherOf(e.teacher_id) ?? (e as any).teacher;
          const t2 = teacherOf(e.teacher_id_2) ?? (e as any).teacher2;
          const teacherText = `${displayName(t1)}${t2 ? ` / ${displayName(t2)}` : ""}`;
          const replaced = s.replacesDate ? thaiDate(s.replacesDate) : `วัน${DAYS[s.sourceDay - 1]}`;
          const key = `${s.id}-${slot.id}`;
          if (compact) {
            return (
              <tr key={key}>
                {ci === 0 && (
                  <td style={{ ...td, textAlign: "center", background: "#f1f5f9" }} rowSpan={cells.length}>
                    <div style={{ fontWeight: 800 }}>{thaiDate(s.date)}</div>
                    <div style={small}>แทน{replaced}</div>
                    <div style={small}>(ใช้ตารางวัน{DAYS[s.sourceDay - 1]})</div>
                  </td>
                )}
                <td style={{ ...td, textAlign: "center", whiteSpace: "nowrap" }}>
                  <div style={{ fontWeight: 800 }}>{slot.slot_label}</div>
                  <div style={small}>ของวัน{DAYS[s.sourceDay - 1]}</div>
                  <TimeLines s={s} slot={slot} />
                </td>
                <td style={td}>
                  <div style={{ fontWeight: 700 }}>{subj?.name_th ?? "—"}{subj?.subject_code && <span style={{ fontWeight: 400, color: "#64748b" }}> ({subj.subject_code})</span>}</div>
                  <div style={{ ...small, color: "#334155" }}>{teacherText}</div>
                </td>
              </tr>
            );
          }
          return (
            <tr key={key}>
              {ci === 0 && (
                <td style={{ ...td, textAlign: "center", fontWeight: 800, background: "#f1f5f9" }} rowSpan={cells.length}>{thaiDate(s.date)}</td>
              )}
              {ci === 0 && (
                <td style={{ ...td, textAlign: "center", background: "#f8fafc" }} rowSpan={cells.length}>
                  <div style={{ fontWeight: 700 }}>{replaced}</div>
                  <div style={small}>(ใช้ตารางวัน{DAYS[s.sourceDay - 1]})</div>
                </td>
              )}
              <td style={{ ...td, textAlign: "center", fontWeight: 800 }}>
                {slot.slot_label}
                <div style={small}>ของวัน{DAYS[s.sourceDay - 1]}</div>
              </td>
              {showTime && (
                <td style={{ ...td, textAlign: "center" }}><TimeLines s={s} slot={slot} /></td>
              )}
              <td style={{ ...td, fontWeight: 700 }}>{subj?.name_th ?? "—"}{subj?.subject_code && <span style={{ fontWeight: 400, color: "#64748b" }}> ({subj.subject_code})</span>}</td>
              <td style={td}>{teacherText}</td>
            </tr>
          );
        }))}
      </tbody>
    </table>
  );
}

// ── 1 หน้ากระดาษ: ย่อเนื้อหาให้พอดีหน้าอัตโนมัติ ──
function MakeupFitPage({ wMm, hMm, isLast, children }: { wMm: number; hMm: number; isLast: boolean; children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fit = () => {
      const o = outer.current, i = inner.current;
      if (!o || !i) return;
      let z = 1;
      (i.style as any).zoom = "1";
      while (z > 0.3 && i.getBoundingClientRect().height > o.clientHeight) {
        z = Math.round((z - 0.02) * 100) / 100;
        (i.style as any).zoom = String(z);
      }
    };
    fit();
    const fonts = (document as any).fonts;
    if (fonts?.ready) fonts.ready.then(fit);
  }, []);
  return (
    <div ref={outer} style={{
      width: `${wMm}mm`, height: `${hMm}mm`, overflow: "hidden", boxSizing: "border-box",
      breakAfter: isLast ? "auto" : "page", pageBreakAfter: isLast ? "auto" : "always",
    }}>
      <div ref={inner}>{children}</div>
    </div>
  );
}

// ── หน้าพิมพ์ ──────────────────────────────────────────────────────────────────
function MakeupPrintSheets({ rooms, sessions, entries, timeSlots, subjects, teachers, opts, onDone }: {
  rooms: Classroom[]; sessions: MakeupSession[]; entries: TimetableEntry[]; timeSlots: TimeSlot[];
  subjects: Subject[]; teachers: Teacher[]; opts: MakeupPrintOptions; onDone: () => void;
}) {
  const landscape = opts.orientation === "landscape";
  const wMm = landscape ? 273 : 186;
  const hMm = landscape ? 180 : 270;
  const disp: MakeupTimeDisplay = { showMakeup: opts.showMakeupTime, showReal: opts.showRealTime };

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const start = () => { timer = setTimeout(() => window.print(), 800); };
    const fonts = (document as any).fonts;
    if (fonts?.ready) fonts.ready.then(start); else start();
    const after = () => onDone();
    window.addEventListener("afterprint", after);
    return () => { clearTimeout(timer); window.removeEventListener("afterprint", after); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  const pages = rooms.map(room => {
    const rows: PrintRow[] = sorted
      .map(s => ({ s, cells: getRoomSessionCells(room, s, entries, timeSlots).filter(c => c.entry) }))
      .filter(r => r.cells.length > 0);
    return { room, rows, n: rows.reduce((a, r) => a + r.cells.length, 0) };
  }).filter(p => p.n > 0)
    .sort((a, b) => {
      const ga = gradeGroupSortKey(a.room.grade_group), gb = gradeGroupSortKey(b.room.grade_group);
      if (ga !== gb) return ga - gb;
      return (a.room.grade_group ?? "").localeCompare(b.room.grade_group ?? "", "th", { numeric: true })
        || (a.room.room_name ?? "").localeCompare(b.room.room_name ?? "", "th", { numeric: true });
    });

  const subjectOf = (e: TimetableEntry) => subjects.find(s => s.id === e.subject_id) ?? (e as any).subject;
  const teacherOf = (id?: string | null) => id ? (teachers.find(t => t.id === id) ?? null) : null;

  function splitRows(rows: PrintRow[], n: number): [PrintRow[], PrintRow[]] {
    const left: PrintRow[] = []; let acc = 0; let i = 0;
    for (; i < rows.length; i++) {
      const c = rows[i].cells.length;
      if (left.length > 0 && acc + c / 2 > n / 2) break;
      left.push(rows[i]); acc += c;
    }
    return [left, rows.slice(i)];
  }

  const fs = 13;
  return createPortal(
    <div className="makeup-print-root">
      <style>{`
        .makeup-print-root { position: absolute; left: -99999px; top: 0; background: #fff; color: #0f172a; font-size: ${fs}px; line-height: 1.3; }
        @media print {
          @page { size: A4 ${opts.orientation}; margin: 12mm; }
          body > *:not(.makeup-print-root) { display: none !important; }
          .makeup-print-root { position: static !important; left: auto !important; }
          .makeup-print-root * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      {pages.length === 0 && <p style={{ padding: 20 }}>ไม่มีคาบชดเชยที่จะพิมพ์</p>}
      {pages.map(({ room, rows, n }, idx) => {
        const [colA, colB] = opts.columns === 2 ? splitRows(rows, n) : [rows, []];
        return (
          <MakeupFitPage key={room.id} wMm={wMm} hMm={hMm} isLast={idx === pages.length - 1}>
            <div style={{ textAlign: "center", marginBottom: 8 }}>
              <div style={{ fontSize: fs + 4, fontWeight: 900 }}>ตารางสอนชดเชย · โรงเรียนวัดเขียนเขต</div>
              <div style={{ fontSize: fs + 6, fontWeight: 900, marginTop: 4, border: "2px solid #0f172a", borderRadius: 8, display: "inline-block", padding: "1px 18px" }}>
                ห้อง {room.grade_group} {room.room_name}
              </div>
              <div style={{ fontSize: fs - 1.5, color: "#475569", marginTop: 4 }}>{MAKEUP_HOLIDAY_NOTE}</div>
            </div>
            {opts.columns === 2 ? (
              <div style={{ display: "flex", gap: "5mm", alignItems: "flex-start" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <MakeupPrintTable rows={colA} compact fs={fs} disp={disp} room={room} subjectOf={subjectOf} teacherOf={teacherOf} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  {colB.length > 0 && <MakeupPrintTable rows={colB} compact fs={fs} disp={disp} room={room} subjectOf={subjectOf} teacherOf={teacherOf} />}
                </div>
              </div>
            ) : (
              <MakeupPrintTable rows={rows} compact={false} fs={fs} disp={disp} room={room} subjectOf={subjectOf} teacherOf={teacherOf} />
            )}
          </MakeupFitPage>
        );
      })}
    </div>,
    document.body
  );
}

function MakeupSchedulePanel({ classrooms, entries, timeSlots, subjects, teachers, isAdmin, currentUserId }: {
  classrooms: Classroom[]; entries: TimetableEntry[]; timeSlots: TimeSlot[]; subjects: Subject[]; teachers: Teacher[];
  isAdmin: boolean; currentUserId: string;
}) {
  const [mode, setMode] = useState<"school" | "room" | "teacher">("school");
  const [sessions, setSessions] = useState<MakeupSession[]>(DEFAULT_MAKEUP_SESSIONS);
  const [usingDefaults, setUsingDefaults] = useState(true);
  const [sessionId, setSessionId] = useState(DEFAULT_MAKEUP_SESSIONS[0].id);
  const [roomId, setRoomId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [showPrint, setShowPrint] = useState(false);
  const [printJob, setPrintJob] = useState<{ rooms: Classroom[]; sessions: MakeupSession[]; opts: MakeupPrintOptions } | null>(null);
  // ★ ปุ่มเลือกเวลาที่แสดงบนหน้าจอ
  const [timeDisp, setTimeDisp] = useState<MakeupTimeDisplay>({ showMakeup: true, showReal: true });

  const loadSessions = useCallback(async () => {
    const { data, error } = await (supabase.from("makeup_sessions") as any).select("*").order("date");
    if (error) { console.warn("[makeup_sessions] โหลดไม่ได้ ใช้ค่าเริ่มต้น:", error.message); return; }
    if (data && data.length > 0) {
      const list = (data as any[]).map(rowToSession);
      setSessions(list); setUsingDefaults(false);
      setSessionId(prev => list.some(s => s.id === prev) ? prev : list[0].id);
    } else {
      setSessions(DEFAULT_MAKEUP_SESSIONS); setUsingDefaults(true);
    }
  }, []);
  useEffect(() => { loadSessions(); }, [loadSessions]);

  const roomIdSet = new Set(classrooms.map(r => r.id));
  const scopedEntries = entries.filter(e => roomIdSet.has(e.classroom_id));

  const sortedRooms = [...classrooms].sort((a, b) => {
    const ga = gradeGroupSortKey(a.grade_group), gb = gradeGroupSortKey(b.grade_group);
    if (ga !== gb) return ga - gb;
    return (a.grade_group ?? "").localeCompare(b.grade_group ?? "", "th", { numeric: true })
      || (a.room_name ?? "").localeCompare(b.room_name ?? "", "th", { numeric: true });
  });
  const sortedSessions = [...sessions].sort((a, b) => a.date.localeCompare(b.date));

  const session = sortedSessions.find(s => s.id === sessionId) ?? sortedSessions[0];
  const room = classrooms.find(c => c.id === roomId) ?? sortedRooms[0];
  // ★ แอดมินเลือกครูได้เอง · คนอื่นถูกล็อกเป็นตัวเอง
const effTeacherId = isAdmin ? teacherId : currentUserId;
const effTeacher = teachers.find(t => t.id === effTeacherId);
  const subjectOf = (e: TimetableEntry) => subjects.find(s => s.id === e.subject_id) ?? (e as any).subject;
  const teacherOf = (id?: string | null) => id ? (teachers.find(t => t.id === id) ?? null) : null;

  const uncovered = (() => {
    const byDay = new Map<number, Set<string>>();
    sessions.filter(s => s.periods !== "all").forEach(s => {
      const set = byDay.get(s.sourceDay) ?? new Set<string>();
      (s.periods as string[]).forEach(p => set.add(p));
      byDay.set(s.sourceDay, set);
    });
    const out = new Set<string>();
    byDay.forEach((covered, day) => {
      if (sessions.some(s => s.periods === "all" && s.sourceDay === day)) return;
      classrooms.forEach(r => getRoomSessionCells(r, { sourceDay: day, periods: "all" }, scopedEntries, timeSlots)
        .forEach(({ slot, entry }) => { if (entry && !covered.has(slot.slot_label ?? "")) out.add(`${slot.slot_label} ของวัน${DAYS[day - 1]}`); }));
    });
    return [...out].sort();
  })();

  const sel = "bg-white border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold focus:outline-none focus:border-teal-400";
  const timeBtn = (on: boolean) =>
    `px-3 py-1.5 rounded-lg text-xs font-black border-2 ${on ? "bg-teal-600 border-teal-600 text-white" : "bg-white border-slate-200 text-slate-500"}`;

  function Cell({ s, slot, entry, rm }: { s: MakeupSession; slot: TimeSlot; entry?: TimetableEntry; rm?: Classroom }) {
    if (!entry) return <div className="rounded-lg border border-dashed border-slate-200 px-2 py-2 text-[10px] text-slate-300 text-center min-h-[64px]">ว่าง</div>;
    const idx = Math.max(0, subjects.findIndex(x => x.id === entry.subject_id));
    const c = SUBJECT_COLORS[idx % SUBJECT_COLORS.length];
    const t1 = teacherOf(entry.teacher_id) ?? (entry as any).teacher;
    const t2 = teacherOf(entry.teacher_id_2) ?? (entry as any).teacher2;
    return (
      <div className={`rounded-lg border-2 px-2 py-1.5 min-h-[64px] ${c.bg} ${c.border} ${c.text}`}>
        <p className="text-[9px] font-bold opacity-70">ชด{slot.slot_label} ของวัน{DAYS[s.sourceDay - 1]}</p>
        {makeupTimeLines(s, slot, timeDisp, rm).map(l => (
          <p key={l.label} className="text-[9px] font-bold opacity-70"><span className="opacity-70">{l.label}</span> {l.text}</p>
        ))}
        <p className="font-black text-[11px] leading-tight line-clamp-2">{(subjectOf(entry) as any)?.name_th ?? "—"}</p>
        <p className="text-[10px] font-bold opacity-80 leading-tight">{displayName(t1)}{t2 ? ` + ${displayName(t2)}` : ""}</p>
      </div>
    );
  }

  function SessionHeader({ s }: { s: MakeupSession }) {
    const dc = DAY_COLORS[s.sourceDay - 1];
    return (
      <div className={`${dc.header} rounded-t-2xl px-4 py-2.5`}>
        <p className="font-black text-white text-sm">📆 สอนชดเชย {thaiDate(s.date)}</p>
        <p className="text-white/90 text-xs">
          {s.replacesDate ? `แทน${thaiDate(s.replacesDate)} · ` : ""}ใช้ตารางวัน{DAYS[s.sourceDay - 1]} ·{" "}
          {s.periods === "all" ? "สอนทั้งวัน" : s.periods.join(", ")}
          {timeDisp.showMakeup && s.startTime
  ? ` · เวลาวันชด ${s.startTime}–${s.endTime} น. (ม.1–ม.6 ${MAKEUP_SECONDARY_TIME.start}–${MAKEUP_SECONDARY_TIME.end} น.)`
  : ""}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {showSettings && (
        <MakeupSettingsModal sessions={sessions} usingDefaults={usingDefaults} onClose={() => setShowSettings(false)} onReload={loadSessions} />
      )}
      {showPrint && (
        <MakeupPrintModal rooms={sortedRooms} sessions={sessions} onClose={() => setShowPrint(false)}
          onPrint={(rs, ss, opts) => { setShowPrint(false); setPrintJob({ rooms: rs, sessions: ss, opts }); }} />
      )}
      {printJob && (
        <MakeupPrintSheets rooms={printJob.rooms} sessions={printJob.sessions} entries={scopedEntries} timeSlots={timeSlots}
          subjects={subjects} teachers={teachers} opts={printJob.opts} onDone={() => setPrintJob(null)} />
      )}

      <div className="flex items-start justify-between flex-wrap gap-3 print:hidden">
        <div>
          <h2 className="text-xl font-black text-slate-800">📆 ตารางสอนชดเชย</h2>
          <p className="text-slate-400 text-sm">{MAKEUP_HOLIDAY_NOTE}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {isAdmin && (
            <>
              <button onClick={() => setShowSettings(true)}
                className="px-3 py-2 rounded-xl border-2 border-teal-200 bg-teal-50 text-teal-700 font-black text-xs hover:bg-teal-100">⚙️ ตั้งค่าวันชดเชย</button>
              <button onClick={() => setShowPrint(true)}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-black text-xs">🖨️ พิมพ์ชดเชย (A4)</button>
            </>
          )}
          <div className="flex bg-slate-100 rounded-xl p-1 gap-0.5">
  {([["school", "🏫 ทั้งโรงเรียน"], ["room", "🚪 รายห้อง"], ["teacher", "👤 รายครู"]] as const).map(([k, label]) => (
    <button key={k} onClick={() => setMode(k)}
      className={`px-3 py-1.5 rounded-lg text-xs font-black ${mode === k ? "bg-white shadow text-slate-800" : "text-slate-500"}`}>
      {k === "teacher" && !isAdmin ? "👤 ของฉัน" : label}
    </button>
  ))}
</div>
        </div>
      </div>

      {/* ★ ปุ่มเลือกเวลาที่แสดง */}
      <div className="flex items-center gap-2 flex-wrap print:hidden">
        <span className="text-xs font-black text-slate-500">🕐 แสดงเวลา:</span>
        <button onClick={() => setTimeDisp(d => ({ ...d, showMakeup: !d.showMakeup }))} className={timeBtn(timeDisp.showMakeup)}>
          {timeDisp.showMakeup ? "✅" : "⬜"} เวลาวันชด
        </button>
        <button onClick={() => setTimeDisp(d => ({ ...d, showReal: !d.showReal }))} className={timeBtn(timeDisp.showReal)}>
          {timeDisp.showReal ? "✅" : "⬜"} เวลาวันจริง
        </button>
        <span className="text-[11px] text-slate-400 font-bold">วันชด = เวลาที่สอนชดเชย · วันจริง = เวลาปกติของคาบนั้น</span>
      </div>

      {uncovered.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-200 rounded-2xl px-4 py-3 print:hidden">
          <p className="text-amber-700 font-black text-sm">⚠️ ยังไม่มีวันชดเชยให้: {uncovered.join(", ")}</p>
          <p className="text-amber-600 text-xs font-bold">ห้องที่มีคาบเหล่านี้จะไม่ถูกแสดงในตารางชดเชย — {isAdmin ? "กด “⚙️ ตั้งค่าวันชดเชย” เพื่อเพิ่มวัน" : "แจ้งแอดมินให้เพิ่มวันชดเชย"}</p>
        </div>
      )}

      {/* ── ทั้งโรงเรียน ── */}
      {mode === "school" && session && (
        <>
          <div className="flex gap-2 flex-wrap print:hidden">
            {sortedSessions.map(s => (
              <button key={s.id} onClick={() => setSessionId(s.id)}
                className={`px-3 py-2 rounded-xl border-2 text-xs font-black ${session.id === s.id ? "bg-teal-600 border-teal-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>
                {new Date(s.date + "T00:00:00").getDate()} {TH_MONTHS[new Date(s.date + "T00:00:00").getMonth()]}
                <span className="font-bold opacity-70"> · {s.periods === "all" ? "ทั้งวัน" : s.periods.join(",")}</span>
              </button>
            ))}
          </div>
          {(() => {
            const rows = sortedRooms
              .map(r => ({ room: r, cells: getRoomSessionCells(r, session, scopedEntries, timeSlots) }))
              .filter(r => r.cells.some(c => c.entry));
            const maxCols = Math.max(1, ...rows.map(r => r.cells.length));
            return (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <SessionHeader s={session} />
                <p className="px-4 py-2 text-xs text-slate-500 bg-slate-50 border-b border-slate-100">{session.note ? `${session.note} · ` : ""}{rows.length} ห้อง</p>
                <div className="overflow-x-auto">
                  <table className="border-collapse w-full" style={{ minWidth: `${120 + maxCols * 130}px` }}>
                    <tbody>
                      {rows.map(({ room: r, cells }) => (
                        <tr key={r.id} className="border-b border-slate-100 align-top">
                          <td className="px-2 py-2 w-28 bg-slate-50 border-r border-slate-200 sticky left-0">
                            <p className="font-black text-xs text-slate-700">{r.room_name}</p>
                            <p className="text-[10px] text-slate-400">{r.grade_group}</p>
                          </td>
                          {cells.map(({ slot, entry }) => (
                            <td key={slot.id} className="p-1 border-r border-slate-100" style={{ minWidth: 130 }}>
                              <Cell s={session} slot={slot} entry={entry} rm={r} />
                            </td>
                          ))}
                        </tr>
                      ))}
                      {rows.length === 0 && (
                        <tr><td className="text-center text-slate-400 py-10 text-sm font-bold">ไม่มีคาบที่ต้องสอนชดเชยในวันนี้</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </>
      )}

      {/* ── รายห้อง ── */}
      {mode === "room" && room && (
        <>
          <select value={room.id} onChange={e => setRoomId(e.target.value)} className={sel + " print:hidden"}>
            {sortedRooms.map(r => <option key={r.id} value={r.id}>{r.grade_group} {r.room_name}</option>)}
          </select>
          <h3 className="font-black text-slate-700">{room.grade_group} {room.room_name}</h3>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {sortedSessions.map(s => {
              const cells = getRoomSessionCells(room, s, scopedEntries, timeSlots);
              if (!cells.some(c => c.entry)) return null;
              return (
                <div key={s.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <SessionHeader s={s} />
                  <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {cells.map(({ slot, entry }) => <Cell key={slot.id} s={s} slot={slot} entry={entry} rm={room} />)}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ── รายครู (แอดมินเลือกได้ · คนอื่นเห็นเฉพาะของตัวเอง) ── */}
{mode === "teacher" && (
  <>
    {isAdmin ? (
      <select value={teacherId} onChange={e => setTeacherId(e.target.value)} className={sel + " print:hidden min-w-[240px]"}>
        <option value="">— เลือกครู —</option>
        {[...teachers].sort((a, b) => displayName(a).localeCompare(displayName(b), "th")).map(t => <option key={t.id} value={t.id}>{displayName(t)}</option>)}
      </select>
    ) : (
      <div className="bg-indigo-50 border-2 border-indigo-200 rounded-2xl px-4 py-3 flex items-center gap-3 print:hidden">
        <span className="text-xl">👤</span>
        <div>
          <p className="font-black text-indigo-700 text-sm">ตารางสอนชดเชยของคุณ{effTeacher ? ` · ${displayName(effTeacher)}` : ""}</p>
          <p className="text-xs text-indigo-500 font-bold">แสดงเฉพาะคาบของคุณเท่านั้น</p>
        </div>
      </div>
    )}
    {!effTeacherId ? (
      <div className="text-center py-12 text-slate-400 bg-white rounded-2xl border border-slate-200 text-sm font-bold">เลือกครูเพื่อดูตารางสอนชดเชย</div>
    ) : (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {sortedSessions.map(s => {
          const items = sortedRooms.flatMap(r => getRoomSessionCells(r, s, scopedEntries, timeSlots)
            .filter(({ entry }) => entry && (entry.teacher_id === effTeacherId || entry.teacher_id_2 === effTeacherId))
            .map(({ slot, entry }) => ({ room: r, slot, entry: entry! })))
            .sort((a, b) => a.slot.start_time.localeCompare(b.slot.start_time));
          return (
            <div key={s.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <SessionHeader s={s} />
              <div className="p-3 space-y-2">
                {items.length === 0 ? <p className="text-center text-slate-300 text-xs font-bold py-3">ไม่มีสอน</p> : items.map(({ room: r, slot, entry }) => (
                  <div key={`${r.id}-${slot.id}`} className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                    <div className="w-32 shrink-0">
                      <p className="text-xs font-black text-slate-600">{slot.slot_label}</p>
                      {makeupTimeLines(s, slot, timeDisp, r).map(l => (
                        <p key={l.label} className="text-[10px] text-slate-400"><span className="opacity-70">{l.label}</span> {l.text}</p>
                      ))}
                    </div>
                    <p className="flex-1 text-sm font-bold text-slate-800 truncate">{(subjectOf(entry) as any)?.name_th ?? "—"}</p>
                    <span className="text-xs font-black text-teal-700 bg-teal-50 border border-teal-200 rounded-lg px-2 py-0.5 shrink-0">{r.room_name}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    )}
  </>
)}
    </div>
  );
}


// ═════════════════════════ ส่วน C (ไม่บังคับ) ═════════════════════════
// ใน MakeupSettingsModal เปลี่ยน label 2 ช่องเวลาให้สื่อความหมายชัดขึ้น:
//   "เวลาเริ่ม (ไม่บังคับ — ใช้เมื่อเวลาไม่ตรงปกติ)"  →  "⏰ เวลาเริ่มสอนชดเชย (เว้นว่าง = ใช้เวลาปกติของคาบ)"
//   "เวลาสิ้นสุด"                                      →  "⏰ เวลาสิ้นสุดสอนชดเชย"

// คืนรายการ "คาบ + entry" ของห้องนี้ ที่ต้องสอนในวันชดเชยนั้น
function getRoomSessionCells(room: Classroom, session: Pick<MakeupSession, "sourceDay" | "periods">, entries: TimetableEntry[], timeSlots: TimeSlot[]) {
  const startOf: Record<string, string> = {};
  timeSlots.forEach(s => { startOf[s.id] = (s.start_time ?? "").slice(0, 5); });
  const slots = buildRoomSlots(room.schedule_type, timeSlots).filter(s => !s.is_break);
  const wanted = session.periods === "all" ? slots : slots.filter(s => (session.periods as string[]).includes(s.slot_label ?? ""));
  return wanted.map(slot => {
    const st = slot.start_time.slice(0, 5);
    const entry = entries.find(e => e.classroom_id === room.id && e.day_of_week === session.sourceDay &&
      (e.time_slot_id === slot.id || startOf[e.time_slot_id] === st));
    return { slot, entry };
  });
}

// ── ตั้งค่าวันสอนชดเชย (แอดมิน) ────────────────────────────────────────────────
function MakeupSettingsModal({ sessions, usingDefaults, onClose, onReload }: {
  sessions: MakeupSession[]; usingDefaults: boolean; onClose: () => void; onReload: () => Promise<void>;
}) {
  const [date, setDate] = useState("");
  const [replacesDate, setReplacesDate] = useState("");
  const [sourceDay, setSourceDay] = useState(1);
  const [allPeriods, setAllPeriods] = useState(true);
  const [periods, setPeriods] = useState<string[]>([]);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const inp = "bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2 text-slate-800 text-sm font-bold focus:border-teal-400 focus:outline-none w-full";
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));

  function onReplacesChange(v: string) {
    setReplacesDate(v);
    if (v) { const wd = new Date(v + "T00:00:00").getDay(); if (wd >= 1 && wd <= 5) setSourceDay(wd); }
  }
  const togglePeriod = (p: string) => setPeriods(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p]);

  async function add() {
    if (!date) { alert("กรุณาเลือกวันที่สอนชดเชย"); return; }
    if (!allPeriods && periods.length === 0) { alert("กรุณาเลือกคาบอย่างน้อย 1 คาบ หรือเลือก 'ทั้งวัน'"); return; }
    if (startTime && !endTime || !startTime && endTime) { alert("กรุณากรอกเวลาเริ่มและเวลาสิ้นสุดให้ครบ"); return; }
    setSaving(true);
    const row = sessionToRow({
      date, replacesDate: replacesDate || undefined, sourceDay,
      periods: allPeriods ? "all" : [...periods].sort(), startTime, endTime, note: note.trim(),
    });
    const { error } = await (supabase.from("makeup_sessions") as any).insert([row]);
    setSaving(false);
    if (error) { alert("❌ บันทึกไม่สำเร็จ: " + error.message + "\n(ตรวจว่าสร้างตาราง makeup_sessions แล้ว)"); return; }
    setDate(""); setReplacesDate(""); setPeriods([]); setNote(""); setStartTime(""); setEndTime("");
    await onReload();
  }
  async function remove(id: string) {
    if (!confirm("ลบวันสอนชดเชยนี้?")) return;
    const { error } = await (supabase.from("makeup_sessions") as any).delete().eq("id", id);
    if (error) { alert("❌ ลบไม่สำเร็จ: " + error.message); return; }
    await onReload();
  }
  async function importDefaults() {
    if (!confirm("นำค่าเริ่มต้น 8 วันเข้าระบบ เพื่อแก้ไข/ลบได้?")) return;
    setSaving(true);
    const { error } = await (supabase.from("makeup_sessions") as any).insert(DEFAULT_MAKEUP_SESSIONS.map(({ id, ...s }) => sessionToRow(s)));
    setSaving(false);
    if (error) { alert("❌ นำเข้าไม่สำเร็จ: " + error.message); return; }
    await onReload();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="bg-teal-600 px-6 py-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-black text-white">⚙️ ตั้งค่าวันสอนชดเชย</h3>
            <p className="text-sm text-white/70">เลือกวันที่สอนชดเชย · ชดเชยวันไหน · ใช้ตารางวันไหน · คาบไหน</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-white/20 hover:bg-white/30 text-white font-black">✕</button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="bg-teal-50 border-2 border-teal-200 rounded-xl p-4 space-y-3">
            <p className="text-xs font-black text-teal-700 uppercase">+ เพิ่มวันสอนชดเชย</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-black text-slate-500 mb-1">📆 วันที่สอนชดเชย *</label>
                <input type="date" value={date} onChange={e => setDate(e.target.value)} className={inp} />
              </div>
              <div>
                <label className="block text-[11px] font-black text-slate-500 mb-1">🔁 ชดเชยของวันที่ (วันที่หยุดไป)</label>
                <input type="date" value={replacesDate} onChange={e => onReplacesChange(e.target.value)} className={inp} />
              </div>
              <div>
                <label className="block text-[11px] font-black text-slate-500 mb-1">📋 ใช้ตารางสอนของวัน *</label>
                <select value={sourceDay} onChange={e => setSourceDay(Number(e.target.value))} className={inp}>
                  {DAYS.map((d, i) => <option key={d} value={i + 1}>วัน{d}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-black text-slate-500 mb-1">หมายเหตุ (ถ้ามี)</label>
                <input value={note} onChange={e => setNote(e.target.value)} placeholder="เช่น ชดเชยวันหยุดยาว" className={inp} />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-black text-slate-500 mb-1">🔢 คาบที่นำมาชดเชย *</label>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setAllPeriods(true)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black border-2 ${allPeriods ? "bg-teal-600 border-teal-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>ทั้งวัน</button>
                <button onClick={() => setAllPeriods(false)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black border-2 ${!allPeriods ? "bg-teal-600 border-teal-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>เลือกบางคาบ</button>
              </div>
              {!allPeriods && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {ALL_PERIOD_LABELS.map(p => (
                    <button key={p} onClick={() => togglePeriod(p)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black border-2 ${periods.includes(p) ? "bg-emerald-500 border-emerald-500 text-white" : "bg-white border-slate-200 text-slate-600"}`}>{p}</button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-black text-slate-500 mb-1">เวลาเริ่ม (ไม่บังคับ — ใช้เมื่อเวลาไม่ตรงปกติ)</label>
                <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} className={inp} />
              </div>
              <div>
                <label className="block text-[11px] font-black text-slate-500 mb-1">เวลาสิ้นสุด</label>
                <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} className={inp} />
              </div>
            </div>
            <button onClick={add} disabled={saving} className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-sm disabled:opacity-50">
              {saving ? "⏳ กำลังบันทึก..." : "+ เพิ่มวันสอนชดเชย"}
            </button>
          </div>

          {usingDefaults && (
            <div className="bg-amber-50 border-2 border-amber-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
              <p className="text-xs font-bold text-amber-700">ตอนนี้ใช้ค่าเริ่มต้นในโค้ด (ยังไม่ได้บันทึกในระบบ) — แก้ไข/ลบไม่ได้จนกว่าจะนำเข้า</p>
              <button onClick={importDefaults} disabled={saving} className="px-3 py-2 rounded-lg bg-amber-500 text-white text-xs font-black shrink-0">นำเข้าค่าเริ่มต้น</button>
            </div>
          )}

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {sorted.map(s => (
              <div key={s.id} className="px-4 py-3 flex items-center justify-between gap-3 bg-white">
                <div className="min-w-0">
                  <p className="font-black text-slate-800 text-sm">📆 {thaiDate(s.date)}</p>
                  <p className="text-xs text-slate-500 font-bold">
                    {s.replacesDate ? `ชดเชย${thaiDate(s.replacesDate)} · ` : ""}ใช้ตารางวัน{DAYS[s.sourceDay - 1]} ·{" "}
                    {s.periods === "all" ? "ทั้งวัน" : s.periods.join(", ")}
                    {s.startTime ? ` · ${s.startTime}–${s.endTime} น. (ม.1–ม.6 ${MAKEUP_SECONDARY_TIME.start}–${MAKEUP_SECONDARY_TIME.end} น.)` : ""}
                  </p>
                  {s.note && <p className="text-[11px] text-slate-400">{s.note}</p>}
                </div>
                {!usingDefaults && (
                  <button onClick={() => remove(s.id)} className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600 text-xs font-black shrink-0">🗑️ ลบ</button>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="px-5 pb-5 pt-2 border-t border-slate-100">
          <button onClick={onClose} className="w-full py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-sm">ปิด</button>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── ครูที่มีคาบว่าง (Free Teachers) ───────────────────────────────────────────
// วางฟังก์ชันนี้ใน page.tsx เหนือบรรทัด "// ── Main Page ──" (ไม่ต้อง export)
// แล้วแก้ในหน้า SchedulePage 4 จุด ตามหัวข้อ "วิธีต่อเข้ากับหน้าหลัก" ท้ายไฟล์
//
// สิทธิ์: แอดมิน/ผู้อำนวยการ/รองผู้อำนวยการ (isAdminRole) เห็นครูทุกคน
//        หน.สายชั้น เห็นเฉพาะครูในสายชั้นของตัวเอง
//
// "ว่าง" = ครูไม่มีคาบสอน/ชุมนุมที่ช่วงเวลาทับกับคาบที่เลือก ในวันนั้น
//          (ตรวจข้ามทุกระดับชั้น เช่น ครูที่สอนทั้ง ป. และ ม. จะนับทุกห้อง)
// ══════════════════════════════════════════════════════════════════════════════
function FreeTeachersPanel({ teachers, entries, allClassrooms, timeSlots, clubs, clubPeriods, traineeIds,
  scopeGradeLevel, gradeLevelName, semester }: {
  teachers: Teacher[]; entries: TimetableEntry[]; allClassrooms: Classroom[]; timeSlots: TimeSlot[];
  clubs: Club[]; clubPeriods: ClubPeriod[]; traineeIds: Set<string>;
  scopeGradeLevel?: string;            // undefined = เห็นทุกคน · มีค่า (รวม "") = จำกัดเฉพาะสายนี้
  gradeLevelName: (v?: string | null) => string;
  semester: number;
}) {
  const restricted = scopeGradeLevel !== undefined;

  const [day, setDay] = useState(1);
  const [type, setType] = useState<"kindergarten" | "primary" | "junior" | "senior">("primary");
  const [periodFilter, setPeriodFilter] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [search, setSearch] = useState("");

  const TYPE_LABELS: Record<string, string> = { kindergarten: "อนุบาล", primary: "ประถม", junior: "ม.1–ม.2", senior: "ม.3–ม.6" };
  const toMin = (t: string) => { const [h, m] = t.slice(0, 5).split(":").map(Number); return h * 60 + m; };

  const tmpl = SCHEDULE_TEMPLATES.find(t => t.key === type) ?? SCHEDULE_TEMPLATES[1];
  const periods = tmpl.slots.filter(s => !s.is_break);

  const startOf: Record<string, string> = {};
  timeSlots.forEach(s => { startOf[s.id] = (s.start_time ?? "").slice(0, 5); });
  const roomById = new Map(allClassrooms.map(c => [c.id, c]));

  // ── ช่วงเวลาที่ครูแต่ละคน "ไม่ว่าง" ในวันที่เลือก ──
  type Busy = { s: number; e: number; text: string };
  const busy = new Map<string, Busy[]>();
  const pushBusy = (tid: string, s: number, e: number, text: string) => {
    const a = busy.get(tid) ?? []; a.push({ s, e, text }); busy.set(tid, a);
  };
  entries.forEach(e => {
    if (e.day_of_week !== day) return;
    const st = startOf[e.time_slot_id];
    if (!st) return;
    const room = roomById.get(e.classroom_id);
    const t = SCHEDULE_TEMPLATES.find(x => x.key === (room?.schedule_type ?? "primary")) ?? SCHEDULE_TEMPLATES[1];
    const endStr = t.slots.find(s => s.start_time === st)?.end_time
      ?? timeSlots.find(s => s.id === e.time_slot_id)?.end_time?.slice(0, 5);
    const s0 = toMin(st);
    const e0 = endStr ? toMin(endStr) : s0 + 50;
    // ครูพี่เลี้ยงของนิสิตฝึกสอน ไม่ได้สอนจริงในคาบนั้น → ไม่นับว่าไม่ว่าง
    const ids = [e.teacher_id, isMentorEntry(e, traineeIds) ? null : e.teacher_id_2].filter(Boolean) as string[];
    ids.forEach(tid => pushBusy(tid, s0, e0, room?.room_name ?? "—"));
  });
  clubs.forEach(c => {
    const cp = clubPeriods.find(p => p.grade_label === c.grade_label && p.day_of_week === day);
    if (!cp) return;
    const t = SCHEDULE_TEMPLATES.find(x => x.key === scheduleTypeForGradeLabel(c.grade_label));
    const sl = t?.slots.find(s => s.slot_label === cp.slot_label && !s.is_break);
    if (!sl) return;
    pushBusy(c.teacher_id, toMin(sl.start_time), toMin(sl.end_time), `ชุมนุม${c.name}`);
  });
  const busyAt = (tid: string, p: { start_time: string; end_time: string }) =>
    (busy.get(tid) ?? []).find(b => toMin(p.start_time) < b.e && b.s < toMin(p.end_time));

  // ── ขอบเขตครูที่ดูได้ ──
  const scoped = teachers
    .filter(t => t.is_active !== false)
    .filter(t => !restricted || (!!scopeGradeLevel && t.grade_level === scopeGradeLevel));

  const gradeOptions = restricted ? [] :
    ([...new Set(scoped.map(t => t.grade_level).filter(Boolean))] as string[])
      .sort((a, b) => gradeLevelName(a).localeCompare(gradeLevelName(b), "th", { numeric: true }));

  const q = search.trim().toLowerCase();
  const rows = scoped
    .filter(t => !gradeFilter || t.grade_level === gradeFilter)
    .filter(t => !q || displayName(t).toLowerCase().includes(q))
    .map(t => {
      const cells = periods.map(p => ({ p, b: busyAt(t.id, p) }));
      return { t, cells, freeCount: cells.filter(c => !c.b).length };
    })
    .filter(r => !periodFilter || r.cells.some(c => c.p.slot_label === periodFilter && !c.b))
    .sort((a, b) => b.freeCount - a.freeCount || displayName(a.t).localeCompare(displayName(b.t), "th"));

  const pill = (on: boolean) =>
    `px-3 py-1.5 rounded-lg text-xs font-black border-2 ${on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white border-slate-200 text-slate-600"}`;
  const sel = "bg-white border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold focus:outline-none focus:border-emerald-400";

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-black text-slate-800">🟢 ครูที่มีคาบว่าง</h2>
        <p className="text-slate-400 text-sm">
          เทอม {semester} · {restricted
            ? `แสดงเฉพาะครูในสาย ${gradeLevelName(scopeGradeLevel)}`
            : "แสดงครูทุกสายชั้น"}
        </p>
      </div>

      {restricted && !scopeGradeLevel && (
        <div className="bg-amber-50 border-2 border-amber-200 rounded-2xl px-4 py-3 text-amber-700 text-sm font-bold">
          ⚠️ บัญชีของคุณยังไม่ได้กำหนดสายชั้น จึงไม่มีรายชื่อครูให้แสดง — แจ้งแอดมินเพื่อกำหนดสายชั้น
        </div>
      )}

      {/* ── ตัวกรอง ── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-black text-slate-500 w-16">วัน</span>
          {DAYS.map((d, i) => (
            <button key={d} onClick={() => setDay(i + 1)} className={pill(day === i + 1)}>{d}</button>
          ))}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-black text-slate-500 w-16">ตารางเวลา</span>
          {(["kindergarten", "primary", "junior", "senior"] as const).map(k => (
            <button key={k} onClick={() => { setType(k); setPeriodFilter(""); }} className={pill(type === k)}>{TYPE_LABELS[k]}</button>
          ))}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-black text-slate-500 w-16">เฉพาะว่าง</span>
          <select value={periodFilter} onChange={e => setPeriodFilter(e.target.value)} className={sel}>
            <option value="">— แสดงทุกคน (ดูทั้งตาราง) —</option>
            {periods.map(p => (
              <option key={p.slot_label} value={p.slot_label}>
                ว่าง{p.slot_label} ({p.start_time}–{p.end_time})
              </option>
            ))}
          </select>
          {!restricted && (
            <select value={gradeFilter} onChange={e => setGradeFilter(e.target.value)} className={sel}>
              <option value="">ทุกสายชั้น</option>
              {gradeOptions.map(g => <option key={g} value={g}>{gradeLevelName(g)}</option>)}
            </select>
          )}
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="🔍 ค้นหาชื่อครู"
            className={sel + " min-w-[180px]"} />
        </div>
        <p className="text-[11px] text-slate-400 font-bold">
          ว่าง = ไม่มีคาบสอนหรือชุมนุมที่เวลาทับกับคาบนั้นในวันนั้น (ตรวจข้ามทุกระดับชั้น เช่น ครูที่สอนทั้ง ป. และ ม.)
        </p>
      </div>

      {/* ── ตาราง ── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
          <p className="font-black text-slate-700 text-sm">
            วัน{DAYS[day - 1]} · ตาราง{TYPE_LABELS[type]}
            {periodFilter && <span className="text-emerald-600"> · ว่าง{periodFilter}</span>}
          </p>
          <p className="text-xs font-bold text-slate-400">{rows.length} คน</p>
        </div>
        <div className="overflow-x-auto">
          <table className="border-collapse w-full" style={{ minWidth: `${220 + periods.length * 110}px` }}>
            <thead>
              <tr>
                <th className="px-3 py-2 bg-slate-50 border-b-2 border-r-2 border-slate-200 text-left text-xs font-black text-slate-500 sticky left-0 z-10 w-56">ครู</th>
                {periods.map(p => (
                  <th key={p.slot_label} className="px-2 py-2 bg-slate-50 border-b-2 border-r border-slate-200 text-center">
                    <div className="text-xs font-black text-slate-700">{p.slot_label}</div>
                    <div className="text-[10px] font-normal text-slate-400">{p.start_time}–{p.end_time}</div>
                  </th>
                ))}
                <th className="px-2 py-2 bg-emerald-50 border-b-2 border-slate-200 text-center text-xs font-black text-emerald-700">ว่าง (คาบ)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ t, cells, freeCount }) => (
                <tr key={t.id} className="border-b border-slate-100">
                  <td className="px-3 py-2 border-r-2 border-slate-200 bg-white sticky left-0 z-10">
                    <p className="text-xs font-black text-slate-700 truncate">{displayNameWithTitle(t)}</p>
                    {!restricted && <p className="text-[10px] text-slate-400 truncate">สาย {gradeLevelName(t.grade_level)}</p>}
                  </td>
                  {cells.map(({ p, b }) => (
                    <td key={p.slot_label} className="p-1 border-r border-slate-100 text-center">
                      {b ? (
                        <div className="rounded-lg bg-slate-100 border border-slate-200 px-1 py-1.5 text-[10px] font-bold text-slate-500 leading-tight">
                          {b.text}
                        </div>
                      ) : (
                        <div className={`rounded-lg border px-1 py-1.5 text-[11px] font-black
                          ${periodFilter === p.slot_label ? "bg-emerald-500 border-emerald-500 text-white" : "bg-emerald-50 border-emerald-200 text-emerald-700"}`}>
                          ว่าง
                        </div>
                      )}
                    </td>
                  ))}
                  <td className="px-2 text-center font-black text-emerald-700 bg-emerald-50/50">{freeCount}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={periods.length + 2} className="text-center text-slate-400 py-10 text-sm font-bold">ไม่พบครูที่ตรงเงื่อนไข</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Main Page ─────────────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════
export default function SchedulePage() {
  const router = useRouter();
  const [user,             setUser]             = useState<UserProfile | null>(null);
  const [loading,          setLoading]          = useState(true);
  const [allClassrooms,    setAllClassrooms]    = useState<Classroom[]>([]);
  const [classrooms,       setClassrooms]       = useState<Classroom[]>([]);
  const [timeSlots,        setTimeSlots]        = useState<TimeSlot[]>([]);
  const [subjects,         setSubjects]         = useState<Subject[]>([]);
  const [teachers,         setTeachers]         = useState<Teacher[]>([]);
  const [entries,          setEntries]          = useState<TimetableEntry[]>([]);
  const [changeRequests,   setChangeRequests]   = useState<ChangeRequest[]>([]);
  const [subjectRequests,  setSubjectRequests]  = useState<SubjectAdditionRequest[]>([]);
  const [showAddSubjectRequest, setShowAddSubjectRequest] = useState(false);
  const [academicYearsRaw, setAcademicYearsRaw] = useState<AcademicYearRaw[]>([]);
  const [academicYears,    setAcademicYears]    = useState<{ id: string; year_name: string }[]>([]);
  const [selectedYear,     setSelectedYear]     = useState("");
  const [selectedSemester, setSelectedSemester] = useState<number>(1); 
  const [selectedRoom,     setSelectedRoom]     = useState("");
  const [viewMode, setViewMode] = useState<"room"|"teacher"|"requests"|"duplicates"|"dashboard"|"gradeSchedule"|"makeup"|"freeTeachers">("room");
  const [selectedDayDetail, setSelectedDayDetail] = useState<number | null>(null);
  const [showSettings,     setShowSettings]     = useState(false);
  const [allEntriesForCheck, setAllEntriesForCheck] = useState<TimetableEntry[]>([]);
  const [checkingAllYears,   setCheckingAllYears]   = useState(false);
  const [roomTimeSlots,    setRoomTimeSlots]    = useState<TimeSlot[]>([]);
  const [clubPeriods, setClubPeriods] = useState<ClubPeriod[]>([]);
const [clubs, setClubs] = useState<Club[]>([]);
const [showClubAdmin, setShowClubAdmin] = useState(false);
const activeTeachers = teachers.filter(t => t.is_active !== false);
const loadClubs = useCallback(async () => {
  if (!selectedYear) return;
  const selRow = academicYearsRaw.find(y => y.id === selectedYear);
  const yearIds = selRow ? academicYearsRaw.filter(y => y.year_name === selRow.year_name).map(y => y.id) : [selectedYear];
  const [{ data: periodsData }, { data: clubsData }] = await Promise.all([
    supabase.from("club_periods").select("*").in("academic_year_id", yearIds),
    supabase.from("clubs").select("*").in("academic_year_id", yearIds),
  ]);
  setClubPeriods((periodsData ?? []) as ClubPeriod[]);

  const teacherIds = [...new Set((clubsData ?? []).map((c: any) => c.teacher_id))];
  const { data: teacherRows } = await supabase.from("users")
    .select("id,title,first_name,last_name,full_name")
    .in("id", teacherIds.length ? teacherIds : ["_none_"]);
  const teacherMap: Record<string, Teacher> = {};
  (teacherRows ?? []).forEach((t: any) => { teacherMap[t.id] = { ...t, full_name: t.full_name || `${t.first_name ?? ""} ${t.last_name ?? ""}`.trim() }; });

  setClubs(((clubsData ?? []) as any[]).map(c => ({ ...c, teacher: teacherMap[c.teacher_id] })));
}, [selectedYear, academicYearsRaw]);
const [showGradeHeadPermission, setShowGradeHeadPermission] = useState(false);
const [lockedPeriods, setLockedPeriods] = useState<any[]>([]);
const [showLockedPeriods, setShowLockedPeriods] = useState(false);

const loadLockedPeriods = useCallback(async () => {
  if (!selectedYear) return;
  const selRow = academicYearsRaw.find(y => y.id === selectedYear);
  const yearIds = selRow ? academicYearsRaw.filter(y => y.year_name === selRow.year_name).map(y => y.id) : [selectedYear];
  const { data } = await supabase.from("locked_periods").select("*").in("academic_year_id", yearIds);
  setLockedPeriods(data ?? []);
}, [selectedYear, academicYearsRaw]);
const [showAutoArrange, setShowAutoArrange] = useState(false);
const [gradeLevelNames, setGradeLevelNames] = useState<Record<string, string>>({});

useEffect(() => {
  (async () => {
    // ⚠️ สมมติว่าตารางชื่อ grade_levels — ถ้าของคุณชื่ออื่น ให้เปลี่ยนตรงนี้
    const { data, error } = await supabase.from("grade_levels").select("*");
    if (error) { console.warn("[grade_levels] โหลดชื่อสายชั้นไม่ได้:", error.message); return; }
    const map: Record<string, string> = {};
    (data ?? []).forEach((r: any) => {
      map[r.id] = r.name ?? r.name_th ?? r.grade_name ?? r.label ?? String(r.id);
    });
    setGradeLevelNames(map);
  })();
}, []);

useEffect(() => {
  if (!user) return;
  const cfg = getGradeHeadOverride(user.email);
  if (!cfg) return;
  const id = cfg.gradeLevelId
    ?? Object.entries(gradeLevelNames).find(([, name]) => name.includes(cfg.gradeLabel))?.[0];
  if (!id) return; // ยังโหลดชื่อสายไม่เสร็จ หรือหาไม่เจอ
  const already = user.extra_roles?.includes("grade_head") && user.grade_level === id && user.can_arrange_schedule;
  if (already) return;
  setUser({
    ...user,
    extra_roles: [...new Set([...(user.extra_roles ?? []), "grade_head"])],
    grade_level: id,
    can_arrange_schedule: true,
  });
}, [gradeLevelNames, user]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const gradeLevelName = (v?: string | null): string => {
  if (!v) return "—";
  return gradeLevelNames[v] ?? (UUID_RE.test(v) ? "สาย (ไม่พบชื่อ)" : v);
};
const [showSplitModal, setShowSplitModal] = useState(false);
const [traineeIds, setTraineeIds] = useState<Set<string>>(new Set());
const [allowedDupKeys, setAllowedDupKeys] = useState<Set<string>>(new Set());

// โหลดรายชื่อนิสิตฝึกสอน (ดูจาก users.position) แยกจาก teachers เผื่อถูกกรองด้วย NON_TEACHING_ROLES
useEffect(() => {
  (async () => {
    const { data, error } = await supabase.from("users").select("id")
      .ilike("position", `%${TRAINEE_KEYWORD}%`);
    if (error) { console.warn("[trainees] โหลดไม่ได้:", error.message); return; }
    setTraineeIds(new Set((data ?? []).map((r: any) => r.id as string)));
  })();
}, []);

const loadAllowedDups = useCallback(async () => {
  const { data, error } = await (supabase.from("allowed_schedule_duplicates") as any).select("dup_key");
  if (error) { console.warn("[allowedDups] โหลดไม่ได้:", error.message); return; }
  setAllowedDupKeys(new Set((data ?? []).map((r: any) => r.dup_key as string)));
}, []);
useEffect(() => { loadAllowedDups(); }, [loadAllowedDups]);
const [dashTeacherId, setDashTeacherId] = useState<string | null>(null);   // ครูที่คลิกดูตารางในแดชบอร์ด
const [dashGradeFilter, setDashGradeFilter] = useState("");                // กรองตามสายชั้น ("" = ทุกสาย)

async function enableSemesterSplit(roomIds: string[]) {
  const failed: string[] = [];
  for (const id of roomIds) {
    const room = allClassrooms.find(c => c.id === id);
    if (!room) continue;
    try {
      const curYear = academicYearsRaw.find(y => y.id === room.academic_year_id);
      if (!curYear) throw new Error("ไม่พบปีการศึกษาของห้อง");
      const otherSem = (curYear.semester ?? 1) === 1 ? 2 : 1;
      const otherYear = academicYearsRaw.find(y => y.year_name === curYear.year_name && (y.semester ?? 1) === otherSem);
      if (!otherYear) throw new Error(`ยังไม่มีปีการศึกษา ${curYear.year_name} เทอม ${otherSem} ในระบบ`);

      // ห้องเทอมอีกฝั่ง (ถ้ามีอยู่แล้วใช้ตัวเดิม ไม่สร้างซ้ำ)
      let otherRoomId = allClassrooms.find(c =>
        c.id !== room.id && c.academic_year_id === otherYear.id &&
        c.grade_group === room.grade_group && (c.room_name ?? "").trim() === (room.room_name ?? "").trim()
      )?.id;

      if (!otherRoomId) {
        const { data: fullRoom, error: fetchErr } = await supabase
  .from("classrooms").select("*").eq("id", room.id).single();
if (fetchErr || !fullRoom) throw fetchErr ?? new Error("ไม่พบข้อมูลห้องเดิม");

const { id: _omitId, created_at: _omitCreated, join_code: _omitJoin, ...copyable } = fullRoom as any;
const newJoinCode = Math.random().toString(36).slice(2, 8).toUpperCase();
const { data: ins, error } = await (supabase.from("classrooms") as any).insert([{
  ...copyable,
  join_code: newJoinCode,
  academic_year_id: otherYear.id,
  split_by_semester: true,
}]).select("id").single();
        if (error) throw error;
        otherRoomId = ins.id as string;
      } else {
        await (supabase.from("classrooms") as any).update({ split_by_semester: true }).eq("id", otherRoomId);
      }
      await (supabase.from("classrooms") as any).update({ split_by_semester: true }).eq("id", room.id);

      // คัดลอกคาบ → ห้องอีกเทอม (ทำเฉพาะถ้าห้องปลายทางยังว่าง กันซ้ำ)
      const { count } = await supabase.from("timetable_entries")
        .select("id", { count: "exact", head: true }).eq("classroom_id", otherRoomId);
      if (!count) {
        const src = await fetchAllRows<TimetableEntry>(
          supabase.from("timetable_entries").select("*").eq("classroom_id", room.id));
        const rows = src.map(e => ({
          classroom_id: otherRoomId, subject_id: e.subject_id, teacher_id: e.teacher_id,
          teacher_id_2: e.teacher_id_2 ?? null, day_of_week: e.day_of_week,
          time_slot_id: e.time_slot_id, academic_year_id: otherYear.id,
        }));
        for (let i = 0; i < rows.length; i += 500) {
          const { error } = await (supabase.from("timetable_entries") as any).insert(rows.slice(i, i + 500));
          if (error) throw error;
        }
      }
    } catch (err: any) {
      console.error("[enableSemesterSplit]", err);
      failed.push(`${room.room_name}: ${err?.message ?? "ผิดพลาด"}`);
    }
  }
  const { data } = await supabase.from("classrooms").select("*").order("grade_group").order("room_number");
  setAllClassrooms((data ?? []) as Classroom[]);
  await loadEntries();
  alert(failed.length
    ? `⚠️ แยกเทอมไม่สำเร็จบางห้อง:\n${failed.join("\n")}`
    : "✅ แยกเทอมเรียบร้อย — เปลี่ยนไปดู 'เทอม 2' แล้วแก้ครู/วิชาได้เลย (เทอม 1 ไม่เปลี่ยน)\nแนะนำกด 🔄 ซิงค์ Smart Class หลังแก้เทอม 2 เสร็จ");
}

async function handleAutoArrangeConfirm(
  jobs: { classroom: Classroom; subjectId: string; teacherId: string; teacherId2?: string; assignments: { day_of_week: number; time_slot: TimeSlot }[] }[]
) {
  for (const job of jobs) {
    for (const a of job.assignments) {
      await handleSaveDirect({
        classroom_id: job.classroom.id, subject_id: job.subjectId,
        teacher_id: job.teacherId, teacher_id_2: job.teacherId2 ?? null,
        day_of_week: a.day_of_week, time_slot_id: a.time_slot.id, time_slot: a.time_slot,
        academic_year_id: job.classroom.academic_year_id ?? selectedYear,
      });
    }
  }
}
useEffect(() => { loadLockedPeriods(); }, [loadLockedPeriods]);

async function toggleGradeHeadPermission(teacherId: string, value: boolean) {
  await (supabase.from("users") as any).update({ can_arrange_schedule: value }).eq("id", teacherId);
  setTeachers(prev => prev.map(t => t.id === teacherId ? { ...t, can_arrange_schedule: value } : t));
}
async function allowDuplicate(key: string) {
  if (!user) return;
  const { error } = await (supabase.from("allowed_schedule_duplicates") as any)
    .upsert([{ dup_key: key, allowed_by: user.id }], { onConflict: "dup_key" });
  if (error) { alert("❌ บันทึกการอนุญาตไม่สำเร็จ: " + error.message); return; }
  setAllowedDupKeys(prev => new Set([...prev, key]));
}
async function revokeAllowedDuplicate(key: string) {
  const { error } = await (supabase.from("allowed_schedule_duplicates") as any).delete().eq("dup_key", key);
  if (error) { alert("❌ ยกเลิกไม่สำเร็จ: " + error.message); return; }
  setAllowedDupKeys(prev => { const n = new Set(prev); n.delete(key); return n; });
}
useEffect(() => { loadClubs(); }, [loadClubs]);

  // ── Init ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) { setLoading(false); return; }

      const meta  = authUser.user_metadata ?? {};
      const email = authUser.email || meta.email || meta.preferred_username || meta.upn || "";

      let profileData: any = null;
      const { data: byAuthId } = await supabase.from("users")
        .select("id,first_name,last_name,full_name,email,role,position,grade_level,extra_roles,department_id,can_arrange_schedule")
        .eq("auth_id", authUser.id).maybeSingle();
      profileData = byAuthId;

      if (!profileData && email) {
        const { data: byEmail } = await supabase.from("users")
          .select("id,first_name,last_name,full_name,email,role,position,grade_level,extra_roles,department_id,can_arrange_schedule")
          .eq("email", email).maybeSingle();
        profileData = byEmail;
        if (profileData) await (supabase.from("users") as any).update({ auth_id: authUser.id }).eq("id", profileData.id);
      }
      if (!profileData) profileData = { id: authUser.id, email: authUser.email ?? "", first_name: "", last_name: "", role: "subject_teacher" };

      setUser({ ...profileData, full_name: profileData.full_name || `${profileData.first_name ?? ""} ${profileData.last_name ?? ""}`.trim() });

      
      // ★ FIX: ดึง time_slots แบบง่าย ไม่ filter schedule_type
      const [yearsRes, slotsRes, subjectsRes, teachersRes, classroomsRes] = await Promise.all([
        supabase.from("academic_years")
          .select("id,year_name,semester,is_current")
          .order("year_name", { ascending: false })
          .order("semester", { ascending: false }),
        supabase.from("time_slots").select("*").order("start_time"),
supabase.from("subjects").select("id,subject_code,name_th,subject_group,periods_per_week").order("subject_code"),
supabase.from("users")
  .select("id,title,first_name,last_name,full_name,position,role,grade_level,department_id,extra_roles,can_arrange_schedule")
  .order("first_name"),
        // ★ FIX: ดึงห้องทั้งหมด ไม่ filter
        supabase.from("classrooms")
          .select("id,room_number,room_name,grade_group,academic_year_id,schedule_type,homeroom_teacher_id,homeroom_teacher_2_id,split_by_semester")
          .order("grade_group").order("room_number"),
      ]);

      const yearsRaw = (yearsRes.data ?? []) as AcademicYearRaw[];
      const allRooms = (classroomsRes.data ?? []) as Classroom[];
      const allSlots = (slotsRes.data ?? []) as TimeSlot[];

      setAcademicYearsRaw(yearsRaw);
      setTimeSlots(allSlots);
      setSubjects((subjectsRes.data ?? []) as Subject[]);
      setTeachers(((teachersRes.data ?? []) as any[])
        .filter(t => !NON_TEACHING_ROLES.includes(t.role ?? ""))  // ← กรองตรงนี้
        .map(t => ({ ...t, full_name: t.full_name || `${t.first_name ?? ""} ${t.last_name ?? ""}`.trim() })));
      setAllClassrooms(allRooms);

      const uniqueYearMap = new Map<string, string>();
      yearsRaw.forEach(y => { if (!uniqueYearMap.has(y.year_name)) uniqueYearMap.set(y.year_name, y.id); });
      const uniqueYears = Array.from(uniqueYearMap.entries()).map(([year_name, id]) => ({ id, year_name }));
      setAcademicYears(uniqueYears);

      const currentYearRow = yearsRaw.find(y => y.is_current) ?? yearsRaw[0];

      if (currentYearRow) {
        const initYearId = uniqueYearMap.get(currentYearRow.year_name) ?? currentYearRow.id;
        setSelectedYear(initYearId);

        // ★ FIX: หาห้องที่ตรงปี ถ้าไม่มีเลย → แสดงทั้งหมด
        const sameYearIds = yearsRaw.filter(y => y.year_name === currentYearRow.year_name).map(y => y.id);
        const matched      = allRooms.filter(r => sameYearIds.includes(r.academic_year_id ?? ""));
        const baseRoomList = matched.length > 0 ? matched : allRooms; // ★ fallback แสดงทั้งหมด

        const initSemester = currentYearRow.semester ?? 1;
        setSelectedSemester(initSemester);
        const roomList = filterRoomsBySemester(baseRoomList, initSemester, yearsRaw); // ★ ใหม่

        setClassrooms(roomList);

        const myHomeroomRoom = profileData?.id
          ? roomList.find((r: Classroom) => r.homeroom_teacher_id === profileData.id || r.homeroom_teacher_2_id === profileData.id)
          : null;
        const initRoom = myHomeroomRoom?.id ?? (roomList[0]?.id ?? "");
        setSelectedRoom(initRoom);

      } else {
        // ★ ไม่มี academic_years → แสดงห้องทั้งหมด
        setClassrooms(allRooms);
        if (allRooms.length > 0) setSelectedRoom(allRooms[0].id);
      }

      setLoading(false);
    })();
  }, []);

  // ── Re-filter classrooms ──────────────────────────────────────────────────
  useEffect(() => {
  if (!selectedYear || academicYearsRaw.length === 0 || allClassrooms.length === 0) return;
  const selRow  = academicYearsRaw.find(y => y.id === selectedYear);
  if (!selRow) return;
  const sameIds  = academicYearsRaw.filter(y => y.year_name === selRow.year_name).map(y => y.id);
  const matched  = allClassrooms.filter(r => sameIds.includes(r.academic_year_id ?? ""));
  const baseList = matched.length > 0 ? matched : allClassrooms;
  const list = filterRoomsBySemester(baseList, selectedSemester, academicYearsRaw); // ★ ใหม่
  setClassrooms(list);
  if (list.length > 0 && !list.find(r => r.id === selectedRoom)) setSelectedRoom(list[0].id);
}, [selectedYear, selectedSemester, academicYearsRaw, allClassrooms]); // ★ เพิ่ม selectedSemester

  // ── roomTimeSlots ─────────────────────────────────────────────────────────
  useEffect(() => {
    const room = classrooms.find(c => c.id === selectedRoom);
    setRoomTimeSlots(buildRoomSlots(room?.schedule_type, timeSlots));
  }, [selectedRoom, classrooms, timeSlots]);

  // ── Load entries ──────────────────────────────────────────────────────────
  // ★ FIX: ดึง entries ทั้งหมดของปีนั้น (ไม่ filter classroom) เพื่อไม่ตกหล่น
  const loadEntries = useCallback(async () => {
    if (!selectedYear) return;
    const selRow    = academicYearsRaw.find(y => y.id === selectedYear);
    const yearIds   = selRow
      ? academicYearsRaw.filter(y => y.year_name === selRow.year_name).map(y => y.id)
      : [selectedYear];

    // ★ FIX: ใช้ simple select แล้ว join ใน JS เพื่อหลีกเลี่ยง foreign key alias ผิด
    const entriesData = await fetchAllRows<TimetableEntry>(
  supabase.from("timetable_entries").select("*").in("academic_year_id", yearIds)
);

if (!entriesData) return;
let allEntries = entriesData as TimetableEntry[];
// ในบรรทัดถัดจากขั้น 2
if (allEntries.length === 0) {
  allEntries = await fetchAllRows<TimetableEntry>(supabase.from("timetable_entries").select("*"));
}

    // Join subjects + teachers ใน JS
    const subjectIds = [...new Set(allEntries.map(e => e.subject_id))];
    const teacherIds = [...new Set([
      ...allEntries.map(e => e.teacher_id),
      ...allEntries.map(e => e.teacher_id_2).filter(Boolean),
    ])];

    const { data: subjectData } = await supabase.from("subjects")
      .select("id,subject_code,name_th,subject_group").in("id", subjectIds.length ? subjectIds : ["_none_"]);
    const { data: teacherData } = await supabase.from("users")
      .select("id,first_name,last_name,full_name").in("id", teacherIds.length ? teacherIds : ["_none_"]);

    const subjectMap: Record<string, Subject> = {};
    (subjectData ?? []).forEach((s: any) => { subjectMap[s.id] = s; });
    const teacherMap: Record<string, Teacher> = {};
    (teacherData ?? []).forEach((t: any) => {
      teacherMap[t.id] = { ...t, full_name: t.full_name || `${t.first_name ?? ""} ${t.last_name ?? ""}`.trim() };
    });

    const enriched = allEntries.map(e => ({
      ...e,
      subject: subjectMap[e.subject_id],
      teacher: teacherMap[e.teacher_id],
      teacher2: e.teacher_id_2 ? teacherMap[e.teacher_id_2] : undefined,
    }));

    setEntries(enriched);
console.log("✅ loadEntries: total =", enriched.length, "for room:", enriched.filter(e => e.classroom_id === selectedRoom).length);
  }, [selectedYear, academicYearsRaw]);

  // ★ โหลด entries ของ "ทุกปีการศึกษา" แบบไม่กรอง เพื่อใช้ตรวจคาบซ้ำ/ครูซ้อนคาบ
// ป้องกันเคสที่คาบซ้ำถูกสร้างข้าม academic_year_id คนละค่ากัน แล้วมองไม่เห็นตอนดูเฉพาะปีที่เลือก
const loadAllEntriesForCheck = useCallback(async () => {
  setCheckingAllYears(true);
  // ใน loadAllEntriesForCheck
const allEntries = await fetchAllRows<TimetableEntry>(supabase.from("timetable_entries").select("*"));

  const subjectIds = [...new Set(allEntries.map(e => e.subject_id))];
  const teacherIds = [...new Set([
    ...allEntries.map(e => e.teacher_id),
    ...allEntries.map(e => e.teacher_id_2).filter(Boolean),
  ])];

  const { data: subjectData } = await supabase.from("subjects")
    .select("id,subject_code,name_th,subject_group").in("id", subjectIds.length ? subjectIds : ["_none_"]);
  const { data: teacherData } = await supabase.from("users")
    .select("id,first_name,last_name,full_name").in("id", teacherIds.length ? teacherIds : ["_none_"]);

  const subjectMap: Record<string, Subject> = {};
  (subjectData ?? []).forEach((s: any) => { subjectMap[s.id] = s; });
  const teacherMap: Record<string, Teacher> = {};
  (teacherData ?? []).forEach((t: any) => {
    teacherMap[t.id] = { ...t, full_name: t.full_name || `${t.first_name ?? ""} ${t.last_name ?? ""}`.trim() };
  });

  const enriched = allEntries.map(e => ({
    ...e,
    subject: subjectMap[e.subject_id],
    teacher: teacherMap[e.teacher_id],
    teacher2: e.teacher_id_2 ? teacherMap[e.teacher_id_2] : undefined,
  }));

  setAllEntriesForCheck(enriched);
  setCheckingAllYears(false);
}, []);

// โหลดตอนเข้าแท็บ "duplicates" (แอดมิน) หรือ "requests" (ทุกโรล — ใช้แสดงส่วนตรวจสอบครูสอนซ้อนคาบ)
useEffect(() => {
  if (viewMode === "duplicates" || viewMode === "requests") loadAllEntriesForCheck();
}, [viewMode, loadAllEntriesForCheck]);

  useEffect(() => { loadEntries(); }, [loadEntries]);

  function isApproverUser(user: UserProfile): boolean {
  if (isAdminRole(user.role)) return true;
  const extraRoles = user.extra_roles ?? [];
  return extraRoles.includes("grade_head") || extraRoles.includes("dept_head");
}

  // ── Load change requests ──────────────────────────────────────────────────
  const loadChangeRequests = useCallback(async () => {
    if (!user) return;
    const isApprover = isApproverUser(user);
    let query = (supabase.from("timetable_change_requests") as any)
      .select("*, requester:users!timetable_change_requests_requester_id_fkey(id,first_name,last_name,full_name,email)")
      .order("created_at", { ascending: false });
    if (!isApprover) query = query.eq("requester_id", user.id);
    const { data } = await query;
    setChangeRequests((data ?? []) as ChangeRequest[]);
  }, [user]);


  useEffect(() => { loadChangeRequests(); }, [loadChangeRequests]);

  // ── Load subject addition requests ────────────────────────────────────────
  const loadSubjectRequests = useCallback(async () => {
    if (!user) return;
    const isAdminUser = isAdminRole(user.role);
    let query = (supabase.from("subject_addition_requests") as any)
      .select("*, requester:users!subject_addition_requests_requester_id_fkey(id,first_name,last_name,full_name,email)")
      .order("created_at", { ascending: false });
    if (!isAdminUser) query = query.eq("requester_id", user.id);
    const { data } = await query;
    setSubjectRequests((data ?? []) as SubjectAdditionRequest[]);
  }, [user]);

  useEffect(() => { loadSubjectRequests(); }, [loadSubjectRequests]);

  // ── แจ้งเตือนครูผู้ขอ เมื่อคำขอเพิ่มรายวิชาของตัวเองได้รับการอนุมัติแล้ว ───────
  // (เก็บรายการที่แจ้งไปแล้วไว้ใน localStorage ต่อผู้ใช้ เพื่อไม่แจ้งซ้ำทุกครั้งที่โหลดหน้า)
  useEffect(() => {
    if (!user) return;
    const myApproved = subjectRequests.filter(r => r.requester_id === user.id && r.status === "approved");
    if (myApproved.length === 0) return;
    const seenKey = `subject_request_notified_${user.id}`;
    let seenIds: string[] = [];
    try { seenIds = JSON.parse(localStorage.getItem(seenKey) ?? "[]"); } catch { seenIds = []; }
    const newlyApproved = myApproved.filter(r => !seenIds.includes(r.id));
    if (newlyApproved.length > 0) {
      const names = newlyApproved.map(r => `${r.subject_code} ${r.name_th} (ชั้น ${r.grade_level})`).join("\n");
      alert(`✅ วิชาที่คุณขอเพิ่มได้รับการอนุมัติและถูกเพิ่มเข้าระบบแล้ว:\n${names}`);
      localStorage.setItem(seenKey, JSON.stringify([...seenIds, ...newlyApproved.map(r => r.id)]));
    }
  }, [subjectRequests, user]);

  // ── applyScheduleType ─────────────────────────────────────────────────────
  async function applyScheduleType(type: string) {
    await (supabase.from("classrooms") as any).update({ schedule_type: type }).eq("id", selectedRoom);
    const { data } = await supabase.from("classrooms")
      .select("id,room_number,room_name,grade_group,academic_year_id,schedule_type,homeroom_teacher_id,homeroom_teacher_2_id,split_by_semester").order("grade_group").order("room_number");
    const allRooms = (data ?? []) as Classroom[];
    setAllClassrooms(allRooms);
        const selRow  = academicYearsRaw.find(y => y.id === selectedYear);
    if (selRow) {
      const sameIds = academicYearsRaw.filter(y => y.year_name === selRow.year_name).map(y => y.id);
      const matched = allRooms.filter(r => sameIds.includes(r.academic_year_id ?? ""));
      setClassrooms(filterRoomsBySemester(matched.length > 0 ? matched : allRooms, selectedSemester, academicYearsRaw)); // ★ แก้บรรทัดนี้
    } else setClassrooms(allRooms);
  }
  async function checkAndNotifyConflict(classroomId: string, dayOfWeek: number, timeSlotId: string) {
    try {
      const { data, error } = await supabase
        .from("timetable_entries")
        .select("id")
        .eq("classroom_id", classroomId)
        .eq("day_of_week", dayOfWeek)
        .eq("time_slot_id", timeSlotId);
      if (error) { console.warn("[checkAndNotifyConflict] query error:", error.message); return; }
      if ((data ?? []).length > 1) {
        const room = classrooms.find(c => c.id === classroomId) ?? allClassrooms.find(c => c.id === classroomId);
        sendTeamsDM("academic", ADMIN_NOTIFY_EMAIL,
          `🧹 พบคาบซ้ำ! ห้อง ${room?.grade_group ?? ""} ${room?.room_name ?? ""} วัน${DAYS[(dayOfWeek ?? 1) - 1]} มีการจัดคาบซ้อนกัน — เข้าไปตรวจสอบที่หน้าตารางสอน`);
      }
    } catch (err) {
      console.warn("[checkAndNotifyConflict] error:", err);
    }
  }
  async function handleDeleteEntry(id: string) {
    const entry = entries.find(e => e.id === id) ?? allEntriesForCheck.find(e => e.id === id);
    await supabase.from("timetable_entries").delete().eq("id", id);
    await loadEntries();
    if (entry) {
      await desyncSubjectSection({
        subjectId: entry.subject_id, classroomId: entry.classroom_id,
        academicYearId: entry.academic_year_id, teacherId: entry.teacher_id,
      });
      if (entry.teacher_id_2) {
        await desyncSubjectSection({
          subjectId: entry.subject_id, classroomId: entry.classroom_id,
          academicYearId: entry.academic_year_id, teacherId: entry.teacher_id_2,
        });
      }
    }
  }
// หาห้อง "เทอม 1" ที่เป็นคู่ของห้องเทอม 2 (ปีเดียวกัน ชั้น+ชื่อห้องเดียวกัน)
function findPrevSemesterClassroom(room: Classroom): Classroom | null {
  const yr = academicYearsRaw.find(y => y.id === room.academic_year_id);
  if (!yr || (yr.semester ?? 1) !== 2) return null;
  const sem1Year = academicYearsRaw.find(y => y.year_name === yr.year_name && (y.semester ?? 1) === 1);
  if (!sem1Year) return null;
  return allClassrooms.find(c =>
    c.academic_year_id === sem1Year.id &&
    c.grade_group === room.grade_group &&
    (c.room_name ?? "").trim() === (room.room_name ?? "").trim()
  ) ?? null;
}

// ถ้ารหัสวิชาเดิมแต่ครูเปลี่ยน → ผูก section เทอม 2 เข้ากับเทอม 1 และให้ครูเดิมเป็น viewer
// คืน true ถ้ามีการผูกจริง
async function linkPreviousSemester(p: {
  sectionId: string; subjectId: string; classroomId: string; newTeacherIds: string[];
}): Promise<boolean> {
  const room = allClassrooms.find(c => c.id === p.classroomId);
  if (!room) return false;
  const prevRoom = findPrevSemesterClassroom(room);
  if (!prevRoom) return false;

  const code = subjects.find(s => s.id === p.subjectId)?.subject_code;
  const sameCodeIds = subjects.filter(s => s.subject_code === code).map(s => s.id);
  if (sameCodeIds.length === 0) return false;

  const { data: prevRows } = await supabase.from("subject_sections")
    .select("id, teacher_id, co_teacher_id")
    .eq("classroom_id", prevRoom.id).in("subject_id", sameCodeIds).limit(1);
  const prev = prevRows?.[0];
  if (!prev) return false; // รหัสวิชาใหม่ในเทอม 2 → section เปล่า ไม่ต้องดึงอะไร

  const oldTeachers = [prev.teacher_id, prev.co_teacher_id].filter(Boolean) as string[];
  const arrived  = p.newTeacherIds.filter(t => !oldTeachers.includes(t));
  const departed = oldTeachers.filter(t => !p.newTeacherIds.includes(t));
  if (arrived.length === 0) return false; // ไม่มีครูใหม่เข้ามา ไม่ต้องดึงคะแนน

  await (supabase.from("subject_sections") as any)
    .update({ previous_section_id: prev.id }).eq("id", p.sectionId);

  if (departed.length > 0) {
    await (supabase.from("section_teacher_access") as any).upsert(
      departed.map(tid => ({ section_id: p.sectionId, teacher_id: tid, access_level: "viewer" })),
      { onConflict: "section_id,teacher_id" }
    );
  }
  return true;
}

// ★ ครูที่สอนคาบนี้อยู่จริง (รวมนิสิต + ครูพี่เลี้ยง) ต้องไม่มีสิทธิ์ viewer ค้าง
// ไม่งั้นหน้า Smart Class จะเปิดเช็คชื่อ/คะแนนแบบดูอย่างเดียว
async function clearViewerAccess(sectionId: string, teacherIds: (string | null | undefined)[]) {
  const ids = teacherIds.filter(Boolean) as string[];
  if (!sectionId || ids.length === 0) return;
  const { error } = await (supabase.from("section_teacher_access") as any)
    .delete().eq("section_id", sectionId).eq("access_level", "viewer").in("teacher_id", ids);
  if (error) console.warn("[clearViewerAccess]", error.message);
}
  // ══════════════════════════════════════════════════════════════════════════
// ✅ syncSubjectSection — ทำให้ subject_sections ตรงกับ timetable_entries เสมอ
// เรียกทุกครั้งหลัง insert/update timetable_entries สำเร็จ
// ══════════════════════════════════════════════════════════════════════════
async function syncSubjectSection({
  subjectId, classroomId, academicYearId, teacherId, teacherId2, createdBy,
}: {
  subjectId: string; classroomId: string; academicYearId: string;
  teacherId: string; teacherId2?: string | null; createdBy: string;
}): Promise<{ carriedOver: boolean }> {
  let carriedOver = false;
  try {
    const entryRoom = allClassrooms.find(c => c.id === classroomId);
    const yearly = !!entryRoom && isYearlyRoom(entryRoom);
    const entrySemester = entryRoom ? getSemesterForClassroom(entryRoom, academicYearsRaw) : 1;

    // ★ อ./ป.: ใช้ห้อง+ปีของ "เทอม 1" เป็น section เดียวตลอดปี
    let secClassroomId = classroomId;
    let secYearId = academicYearId;
    if (yearly && entryRoom) {
      const canon = findPrevSemesterClassroom(entryRoom) ?? entryRoom;
      secClassroomId = canon.id;
      secYearId = canon.academic_year_id ?? academicYearId;
    }
    const semester = yearly ? 1 : entrySemester;
    const wantedTeachers = [teacherId, teacherId2].filter(Boolean) as string[];

    // ★ อ./ป. แก้จากห้องเทอม 2: ครูปัจจุบัน = ครูทุกคนที่สอนวิชานี้ในห้องเทอม 2
    let termTeachers: string[] = [];
    let handover = false;
    if (yearly && entrySemester === 2) {
      const { data: te } = await supabase.from("timetable_entries")
        .select("teacher_id, teacher_id_2").eq("classroom_id", classroomId).eq("subject_id", subjectId);
      termTeachers = [...new Set((te ?? []).flatMap((e: any) => [e.teacher_id, e.teacher_id_2]).filter(Boolean))] as string[];
      handover = termTeachers.length > 0 && termTeachers.length <= 2; // เกิน 2 คน → ใช้แบบเพิ่มอย่างเดียว
    }

    const { data: existing } = await supabase
      .from("subject_sections")
      .select("id, teacher_id, co_teacher_id, is_active, previous_section_id")
      .eq("subject_id", subjectId).eq("classroom_id", secClassroomId)
      .eq("academic_year_id", secYearId).maybeSingle();

    if (!existing) {
      const initial = handover ? termTeachers : wantedTeachers;
      const joinCode = Math.random().toString(36).slice(2, 8);
      const { data: inserted, error } = await (supabase.from("subject_sections") as any).insert([{
        subject_id: subjectId, classroom_id: secClassroomId, academic_year_id: secYearId,
        teacher_id: initial[0], co_teacher_id: initial[1] ?? null,
        join_code: joinCode, is_active: true, created_by: createdBy, semester,
      }]).select("id").single();
      if (error) { console.error("[syncSubjectSection] insert error:", error); throw error; }
            await clearViewerAccess(inserted.id, initial);
      if (!yearly && semester === 2) {
        carriedOver = await linkPreviousSemester({ sectionId: inserted.id, subjectId, classroomId, newTeacherIds: wantedTeachers });
      }
      return { carriedOver };
    }

    const currentTeachers = [existing.teacher_id, existing.co_teacher_id].filter(Boolean) as string[];

    // ★ ส่งมอบต่อครู (อ./ป. เทอม 2): ใช้ section เดิม คะแนนเดิมอยู่ครบ
    if (handover) {
      const departed = currentTeachers.filter(t => !termTeachers.includes(t));
      const arrived  = termTeachers.filter(t => !currentTeachers.includes(t));
      if (arrived.length > 0 || departed.length > 0 || !existing.is_active) {
        const { error } = await (supabase.from("subject_sections") as any).update({
          teacher_id: termTeachers[0], co_teacher_id: termTeachers[1] ?? null, is_active: true,
        }).eq("id", existing.id);
        if (error) throw error;
                if (departed.length > 0) {
          const yn = entryRoom ? getYearNameForClassroom(entryRoom, academicYearsRaw) : "";
          const sibIds = allClassrooms
            .filter(c => entryRoom
              && c.grade_group === entryRoom.grade_group
              && (c.room_name ?? "").trim() === (entryRoom.room_name ?? "").trim()
              && getYearNameForClassroom(c, academicYearsRaw) === yn)
            .map(c => c.id);
          const realDeparted: string[] = [];
          for (const tid of departed) {
            const { data: had } = await supabase.from("timetable_entries").select("id")
              .eq("subject_id", subjectId).in("classroom_id", sibIds)
              .or(`teacher_id.eq.${tid},teacher_id_2.eq.${tid}`).limit(1);
            if (had && had.length > 0) realDeparted.push(tid);
          }
          if (realDeparted.length > 0) {
            await (supabase.from("section_teacher_access") as any).upsert(
              realDeparted.map(tid => ({ section_id: existing.id, teacher_id: tid, access_level: "viewer" })),
              { onConflict: "section_id,teacher_id" }
            );
          }
        }
        carriedOver = arrived.length > 0;
      }
            await clearViewerAccess(existing.id, termTeachers);
      return { carriedOver };
    }

        // ★ เพิ่มครูที่ขาด — ถ้าช่องเต็ม ให้ถอดครูที่ไม่มีคาบวิชานี้ในห้องนี้แล้วออกก่อน
    //   และครูของคาบที่เพิ่งบันทึก (นิสิต + ครูพี่เลี้ยง) ได้ช่องก่อนเสมอ
    const missing = wantedTeachers.filter(t => !currentTeachers.includes(t));
    const patch: any = {};
    if (!existing.is_active) patch.is_active = true;
    if (missing.length > 0) {
      let next = [...currentTeachers, ...missing];
      if (next.length > 2) {
        const { data: te } = await supabase.from("timetable_entries")
          .select("teacher_id, teacher_id_2").eq("classroom_id", classroomId).eq("subject_id", subjectId);
        const active = new Set((te ?? []).flatMap((e: any) => [e.teacher_id, e.teacher_id_2]).filter(Boolean));
        next = next.filter(t => wantedTeachers.includes(t) || active.has(t));
        if (next.length > 2) {
          next = [...next.filter(t => wantedTeachers.includes(t)), ...next.filter(t => !wantedTeachers.includes(t))];
          const dropped = next.slice(2);
          console.warn("[syncSubjectSection] ครูเกิน 2 คน ย้ายเป็นผู้ดูอย่างเดียว:", { subjectId, classroomId }, dropped);
          await (supabase.from("section_teacher_access") as any).upsert(
            dropped.map(tid => ({ section_id: existing.id, teacher_id: tid, access_level: "viewer" })),
            { onConflict: "section_id,teacher_id" }
          );
        }
        next = next.slice(0, 2);
      }
      if (next[0] !== existing.teacher_id) patch.teacher_id = next[0];
      if ((next[1] ?? null) !== (existing.co_teacher_id ?? null)) patch.co_teacher_id = next[1] ?? null;
    }
    if (Object.keys(patch).length > 0) {
      const { error } = await (supabase.from("subject_sections") as any).update(patch).eq("id", existing.id);
      if (error) console.error("[syncSubjectSection] update error:", error);
    }
    await clearViewerAccess(existing.id, wantedTeachers);
    if (!yearly && semester === 2 && !existing.previous_section_id) {
      carriedOver = await linkPreviousSemester({ sectionId: existing.id, subjectId, classroomId, newTeacherIds: wantedTeachers });
    }
  } catch (err) {
    console.error("[syncSubjectSection] unexpected error:", err);
    throw err;
  }
  return { carriedOver };
}

// ══════════════════════════════════════════════════════════════════════════
// ✅ desyncSubjectSection — ถอดครูออกจาก section เมื่อไม่มีคาบสอนคู่นี้เหลือแล้ว
// เรียกหลังลบ/แก้ไข timetable_entries (เผื่อครูคนนั้นเลิกสอนคู่ subject+classroom นี้)
// ══════════════════════════════════════════════════════════════════════════
async function desyncSubjectSection({
  subjectId, classroomId, academicYearId, teacherId,
}: {
  subjectId: string; classroomId: string; academicYearId: string; teacherId: string;
}) {
  try {
    const r = allClassrooms.find(c => c.id === classroomId);
if (r && isYearlyRoom(r)) {
  const canon = findPrevSemesterClassroom(r) ?? r;
  const yn = getYearNameForClassroom(canon, academicYearsRaw);
  const siblingIds = allClassrooms
    .filter(c => c.grade_group === canon.grade_group
      && (c.room_name ?? "").trim() === (canon.room_name ?? "").trim()
      && getYearNameForClassroom(c, academicYearsRaw) === yn)
    .map(c => c.id);
  const { data: left } = await supabase.from("timetable_entries")
    .select("id").eq("subject_id", subjectId).in("classroom_id", siblingIds).limit(1);
  if (!left || left.length === 0) {
    await (supabase.from("subject_sections") as any).update({ is_active: false })
      .eq("subject_id", subjectId).eq("classroom_id", canon.id)
      .eq("academic_year_id", canon.academic_year_id);
  }
  return;
}
    // เช็คก่อนว่าครูคนนี้ยังมีคาบของ subject+classroom คู่นี้เหลืออยู่ไหม
    const { data: stillTeaching } = await supabase
      .from("timetable_entries")
      .select("id")
      .eq("subject_id", subjectId)
      .eq("classroom_id", classroomId)
      .or(`teacher_id.eq.${teacherId},teacher_id_2.eq.${teacherId}`)
      .limit(1);
    if (stillTeaching && stillTeaching.length > 0) return; // ยังสอนอยู่ ไม่ต้องทำอะไร

    const { data: section } = await supabase
      .from("subject_sections")
      .select("id, teacher_id, co_teacher_id")
      .eq("subject_id", subjectId)
      .eq("classroom_id", classroomId)
      .eq("academic_year_id", academicYearId)
      .maybeSingle();
    if (!section) return;

    if (section.co_teacher_id === teacherId) {
      await (supabase.from("subject_sections") as any).update({ co_teacher_id: null }).eq("id", section.id);
    } else if (section.teacher_id === teacherId) {
      if (section.co_teacher_id) {
        // เลื่อน co_teacher ขึ้นมาแทน
        await (supabase.from("subject_sections") as any)
          .update({ teacher_id: section.co_teacher_id, co_teacher_id: null })
          .eq("id", section.id);
      } else {
        // ไม่มีใครสอนเลย — ปิด section (ไม่ลบถาวร เผื่อมีข้อมูลนักเรียน/คะแนนผูกอยู่)
        await (supabase.from("subject_sections") as any).update({ is_active: false }).eq("id", section.id);
      }
    }
  } catch (err) {
    console.error("[desyncSubjectSection] unexpected error:", err);
  }
}
  // ══════════════════════════════════════════════════════════════════════════
  // ✅ syncAllSections — ปุ่มกดมือ ไล่ตรวจทั้งระบบให้ subject_sections ตรงกับ
  // timetable_entries ทั้งหมด (เผื่อ auto-sync พลาดหรือมีข้อมูลเก่าที่ยังไม่ตรงกัน)
  // เฉพาะแอดมินเท่านั้นที่กดได้
  // ══════════════════════════════════════════════════════════════════════════
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<{ created: number; updated: number; closed: number; carried: number } | null>(null);

    async function syncAllSections() {
    if (!user) return;
    setSyncing(true);
    setSyncResult(null);
    let created = 0, updated = 0, closed = 0, carried = 0;
    const skipped: string[] = [];

    try {
      // ดึง timetable_entries ทั้งหมดทุกปีการศึกษา
      const allEntries = await fetchAllRows<TimetableEntry>(
        supabase.from("timetable_entries").select("*")
      );

      const sections = await fetchAllRows<any>(
  supabase.from("subject_sections")
    .select("id, subject_id, classroom_id, academic_year_id, teacher_id, co_teacher_id, is_active")
    .order("id")
);

      // จัดกลุ่ม entries ตาม subject+classroom+ปี เพื่อหาว่าใครสอนคู่ไหนบ้าง (สูงสุด 2 คน)
      type GroupKey = string;
      const groups = new Map<string, {
  subjectId: string; classroomId: string; academicYearId: string;
  teacherIds: string[]; byRoom: Map<string, string[]>;
}>();
allEntries.forEach(e => {
  const raw = allClassrooms.find(c => c.id === e.classroom_id);
  const canon = raw && isYearlyRoom(raw) ? (findPrevSemesterClassroom(raw) ?? raw) : raw;
  const cId = canon?.id ?? e.classroom_id;
  const yId = canon?.academic_year_id ?? e.academic_year_id;
  const key = `${e.subject_id}|${cId}|${yId}`;
  if (!groups.has(key)) groups.set(key, { subjectId: e.subject_id, classroomId: cId, academicYearId: yId, teacherIds: [], byRoom: new Map() });
  const g = groups.get(key)!;
  const room = g.byRoom.get(e.classroom_id) ?? [];
  [e.teacher_id, e.teacher_id_2].filter(Boolean).forEach(t => {
    if (!room.includes(t as string)) room.push(t as string);
    if (!g.teacherIds.includes(t as string)) g.teacherIds.push(t as string);
  });
  g.byRoom.set(e.classroom_id, room);
});

for (const g of groups.values()) {
  // อ./ป. ถ้ามีห้องเทอม 2 ให้ยึดครูเทอม 2 เป็นปัจจุบัน
  const roomIds = [...g.byRoom.keys()];
  const sem2Room = roomIds.find(id => {
    const r = allClassrooms.find(c => c.id === id);
    return !!r && isYearlyRoom(r) && getSemesterForClassroom(r, academicYearsRaw) === 2;
  });
  const entryRoomId = sem2Room ?? roomIds[0];
  const teacherIds = g.byRoom.get(entryRoomId) ?? [];
    if (teacherIds.length > 2) {
    console.warn("[syncAllSections] ครูเกิน 2 คน ข้าม:", g);
    skipped.push(`${subjects.find(s => s.id === g.subjectId)?.name_th} / ${allClassrooms.find(c => c.id === entryRoomId)?.room_name}`);
    continue;
  }

  const existing = sections.find(s =>
    s.subject_id === g.subjectId && s.classroom_id === g.classroomId && s.academic_year_id === g.academicYearId);
  const before = existing ? JSON.stringify([existing.teacher_id, existing.co_teacher_id, existing.is_active]) : null;

  const res = await syncSubjectSection({
    subjectId: g.subjectId, classroomId: entryRoomId, academicYearId: g.academicYearId,
    teacherId: teacherIds[0], teacherId2: teacherIds[1] ?? null, createdBy: user.id,
  });
        if (res.carriedOver) carried++;

        if (!existing) {
          created++;
        } else {
          const { data: after } = await supabase
            .from("subject_sections").select("teacher_id, co_teacher_id, is_active")
            .eq("id", existing.id).maybeSingle();
          const afterStr = after ? JSON.stringify([after.teacher_id, after.co_teacher_id, after.is_active]) : null;
          if (afterStr !== before) updated++;
        }
      }

      // 2) desync: หา section ที่ active อยู่ แต่ครูไม่มีคาบคู่นี้ในตารางสอนแล้ว
      for (const s of sections) {
        if (!s.is_active) continue;
        // ★ เพิ่มตรงนี้ ★  ห้อง อ./ป. ไม่ถอดครู/ไม่ปิด section อัตโนมัติ
  const sRoom = allClassrooms.find(c => c.id === s.classroom_id);
if (sRoom && isYearlyRoom(sRoom)) {
  // ห้องรายปี: ปิด section เฉพาะเมื่อไม่มีคาบวิชานี้เหลือในตารางเลย (ไม่ถอดครู เพื่อรักษาสิทธิ์ viewer)
  if (!groups.get(`${s.subject_id}|${s.classroom_id}|${s.academic_year_id}`)) {
    await (supabase.from("subject_sections") as any).update({ is_active: false }).eq("id", s.id);
    closed++;
  }
  continue;
}
        const key = `${s.subject_id}|${s.classroom_id}|${s.academic_year_id}`;
        const g = groups.get(key);
        const stillTeaching = (tid: string) => g?.teacherIds.includes(tid) ?? false;

        if (s.teacher_id && !stillTeaching(s.teacher_id)) {
          await desyncSubjectSection({
            subjectId: s.subject_id, classroomId: s.classroom_id, academicYearId: s.academic_year_id,
            teacherId: s.teacher_id,
          });
          closed++;
        }
        if (s.co_teacher_id && !stillTeaching(s.co_teacher_id)) {
          await desyncSubjectSection({
            subjectId: s.subject_id, classroomId: s.classroom_id, academicYearId: s.academic_year_id,
            teacherId: s.co_teacher_id,
          });
          closed++;
        }
      }

      setSyncResult({ created, updated, closed, carried });
      if (skipped.length) alert("⚠️ ข้ามเพราะมีครูเกิน 2 คน (ตรวจคาบซ้ำ):\n" + skipped.join("\n"));
    } catch (err: any) {
      console.error("[syncAllSections] error:", err);
      alert("❌ ซิงค์ไม่สำเร็จ: " + (err?.message ?? "เกิดข้อผิดพลาดไม่ทราบสาเหตุ"));
    } finally {
      setSyncing(false);
    }
  }
  // ══════════════════════════════════════════════════════════════════════════
  // ✅ ใหม่: ensureRealTimeSlot — แก้ปัญหา "กดเพิ่มคาบแล้วไม่มีอะไรเกิดขึ้น"
  // สาเหตุ: บางคาบ (เช่นคาบเฉพาะของอนุบาล 09:30–09:50) เป็นแค่ "virtual slot" ที่สร้างจาก
  // template ในหน้าเว็บ (id ขึ้นต้นด้วย tmpl-) เพราะยังไม่มีแถวจริงในตาราง time_slots ของ DB
  // เวลาพยายามบันทึกคาบเรียนโดยใช้ id ปลอมนี้ Supabase จะปฏิเสธ (400 invalid input syntax for
  // type uuid) แต่โค้ดเดิมไม่ได้เช็ค error เลยดูเหมือน "กดแล้วเงียบ ไม่มีอะไรเกิดขึ้น"
  // ฟังก์ชันนี้จะสร้างแถวจริงใน time_slots ให้อัตโนมัติก่อนบันทึก แล้วคืน id จริงกลับมาใช้แทน
  // ══════════════════════════════════════════════════════════════════════════
  async function ensureRealTimeSlot(slotId: string, slotInfo?: TimeSlot): Promise<string> {
    if (!slotId || !slotId.startsWith("tmpl-")) return slotId; // เป็น id จริงอยู่แล้ว ไม่ต้องทำอะไร
    if (!slotInfo) {
      throw new Error("ไม่พบข้อมูลคาบเวลานี้ในระบบ (time_slots) กรุณาแจ้งผู้ดูแลระบบให้เพิ่มคาบเวลานี้ก่อน");
    }
    const { data, error } = await (supabase.from("time_slots") as any)
      .insert([{
        slot_number: slotInfo.slot_number,
        start_time: slotInfo.start_time,
        end_time: slotInfo.end_time,
        slot_label: slotInfo.slot_label,
        is_break: slotInfo.is_break,
        schedule_type: slotInfo.schedule_type,
      }])
      .select("id")
      .single();
    if (error) throw error;

    // รีเฟรช time_slots ในสถานะ ให้ทุกห้อง/ทุกตารางที่ใช้เวลานี้เห็น id จริงตัวเดียวกันทันที
    const { data: freshSlots } = await supabase.from("time_slots").select("*").order("start_time");
    setTimeSlots((freshSlots ?? []) as TimeSlot[]);

    return data.id as string;
  }

  async function desyncReplacedEntry(
  prev: TimetableEntry | null | undefined,
  next: { subject_id: string; teacher_id: string; teacher_id_2?: string | null }
) {
  if (!prev) return;
  const newTeachers = [next.teacher_id, next.teacher_id_2].filter(Boolean) as string[];
  const subjectChanged = prev.subject_id !== next.subject_id;
  const yearId = allClassrooms.find(c => c.id === prev.classroom_id)?.academic_year_id ?? prev.academic_year_id;
  for (const tid of [prev.teacher_id, prev.teacher_id_2].filter(Boolean) as string[]) {
    if (subjectChanged || !newTeachers.includes(tid)) {
      await desyncSubjectSection({
        subjectId: prev.subject_id, classroomId: prev.classroom_id,
        academicYearId: yearId, teacherId: tid,
      });
    }
    
  }
  
}


  // ── Save direct (admin) ───────────────────────────────────────────────────
  // ✅ เพิ่ม try/catch + alert ให้เห็น error จริงเสมอ (เดิมไม่เช็ค error เลย ทำให้ "กดแล้วเงียบ")
  // ── Save direct (admin) ───────────────────────────────────────────────────
  async function handleSaveDirect(data: any) {
  // ★ ใช้ปีการศึกษาของ "ห้อง" เสมอ (ห้องเทอม 1 กับเทอม 2 ผูกคนละแถว)
  data = { ...data, academic_year_id: allClassrooms.find(c => c.id === data.classroom_id)?.academic_year_id ?? data.academic_year_id };
    const prevEntry = data.id ? (entries.find(e => e.id === data.id) ?? null) : null;
  try {
      const realSlotId = await ensureRealTimeSlot(data.time_slot_id, data.time_slot);

      const { data: clash, error: clashErr } = await supabase
        .from("timetable_entries")
        .select("id")
        .eq("classroom_id", data.classroom_id)
        .eq("day_of_week", data.day_of_week)
        .eq("time_slot_id", realSlotId)
        .eq("academic_year_id", data.academic_year_id);
      if (clashErr) throw clashErr;
      const otherClash = (clash ?? []).filter(c => c.id !== data.id);
      if (otherClash.length > 0) {
        const confirmOverwrite = confirm(
          "⚠️ ช่องนี้มีคาบเรียนอยู่แล้วในระบบ (แต่หน้าจอไม่แสดง)\n\n" +
          "ต้องการบันทึกทับคาบเดิมด้วยข้อมูลใหม่นี้เลยหรือไม่?"
        );
        if (!confirmOverwrite) { await loadEntries(); return; }

        // ✅ แก้: ใส่ค่าจริงแทน /* ... */
        const { error: overwriteErr } = await (supabase.from("timetable_entries") as any)
          .update({
            subject_id: data.subject_id,
            teacher_id: data.teacher_id,
            teacher_id_2: data.teacher_id_2 ?? null,
            time_slot_id: realSlotId,
          })
          .eq("id", otherClash[0].id);
        if (overwriteErr) throw overwriteErr;
               await loadEntries();
        await syncSubjectSection({
          subjectId: data.subject_id, classroomId: data.classroom_id, academicYearId: data.academic_year_id,
          teacherId: data.teacher_id, teacherId2: data.teacher_id_2, createdBy: user!.id,
        });
        await desyncReplacedEntry(entries.find(e => e.id === otherClash[0].id), data);
        return;
      }

      if (data.id) {
        // ✅ แก้: ใส่ค่าจริงแทน /* ... */
        const { error } = await (supabase.from("timetable_entries") as any)
          .update({
            subject_id: data.subject_id, teacher_id: data.teacher_id, teacher_id_2: data.teacher_id_2 ?? null,
            time_slot_id: realSlotId,
          })
          .eq("id", data.id);
        if (error) throw error;
      } else {
        // ✅ แก้: ใส่ค่าจริงแทน /* ... */
        const { error } = await (supabase.from("timetable_entries") as any).insert([{
          classroom_id: data.classroom_id, subject_id: data.subject_id,
          teacher_id: data.teacher_id, teacher_id_2: data.teacher_id_2 ?? null,
          day_of_week: data.day_of_week, time_slot_id: realSlotId,
          academic_year_id: data.academic_year_id,
        }]);
        if (error) throw error;
      }
      await loadEntries();
            await checkAndNotifyConflict(data.classroom_id, data.day_of_week, realSlotId);
      await syncSubjectSection({
        subjectId: data.subject_id, classroomId: data.classroom_id, academicYearId: data.academic_year_id,
        teacherId: data.teacher_id, teacherId2: data.teacher_id_2, createdBy: user!.id,
      });
      await desyncReplacedEntry(prevEntry, data);
    } catch (err: any) {
      console.error("[handleSaveDirect] error:", err);

      // ✅ NEW: จับ unique constraint violation โดยเฉพาะ (เผื่อมีคนอื่นบันทึกแทรกพอดีระหว่างที่เช็ค)
      if (err?.code === "23505") {
        alert(
          "⚠️ บันทึกไม่สำเร็จ: ช่องนี้มีคาบเรียนอยู่แล้ว (อาจมีคนอื่นเพิ่งบันทึกไปพร้อมกัน)\n\n" +
          "ระบบจะโหลดตารางล่าสุดให้ กรุณาลองใหม่อีกครั้งหลังตรวจดูคาบที่มีอยู่"
        );
        await loadEntries();
        return;
      }

      alert(
        "❌ บันทึกคาบเรียนไม่สำเร็จ: " + (err?.message ?? "เกิดข้อผิดพลาดไม่ทราบสาเหตุ") +
        "\n\nถ้าปัญหายังเกิดซ้ำ ลองกดปุ่ม ⚙️ มุมขวาบนเพื่อเลือกตารางเวลาของห้องนี้ใหม่อีกครั้ง หรือแจ้งผู้ดูแลระบบ"
      );
    }
  }
  // ── Request change (teacher) ──────────────────────────────────────────────
  // ✅ เพิ่ม ensureRealTimeSlot เหมือนกัน กันคำขอพังด้วยสาเหตุเดียวกัน
  // ── Request change (teacher) ──────────────────────────────────────────────
  async function handleRequestChange(data: any) {
    if (!user) return;
    try {
      const realSlotId = await ensureRealTimeSlot(data.time_slot_id, data.time_slot);
      const { error } = await (supabase.from("timetable_change_requests") as any).insert([{
        requester_id: user.id, classroom_id: data.classroom_id,
        time_slot_id: realSlotId, day_of_week: data.day_of_week,
        academic_year_id: data.academic_year_id,
        old_subject_id: data.old_subject_id ?? null, old_teacher_id: data.old_teacher_id ?? null, old_teacher_id_2: data.old_teacher_id_2 ?? null,
        new_subject_id: data.subject_id, new_teacher_id: data.teacher_id, new_teacher_id_2: data.teacher_id_2 ?? null,
        note: data.note ?? null, status: "pending",
      }]);
      if (error) throw error;

      notifyTeams({
        title: "🗓️ มีคำขอแก้ไขตารางสอนใหม่",
        message: `${fullName(user)} ยื่นคำขอแก้ไขคาบเรียน`,
        facts: {
          ห้อง: classrooms.find(c => c.id === data.classroom_id)?.room_name ?? "-",
          วัน: DAYS[(data.day_of_week ?? 1) - 1],
        },
      });

      alert("✅ ส่งคำขอแก้ไขแล้ว รอการอนุมัติ");
      await loadChangeRequests();
    } catch (err: any) {
      console.error("[handleRequestChange] error:", err);
      if (err?.code === "23505") {
        alert("⚠️ ส่งคำขอไม่สำเร็จ: มีคำขอ/คาบเรียนซ้ำในช่องนี้อยู่แล้ว กรุณาลองใหม่");
        return;
      }
      alert("❌ ส่งคำขอไม่สำเร็จ: " + (err?.message ?? "เกิดข้อผิดพลาดไม่ทราบสาเหตุ"));
    }
  }

  // ── Approve request ───────────────────────────────────────────────────────
  async function handleApproveRequest(requestId: string) {
    if (!user) return;
    try {
      const req = changeRequests.find(r => r.id === requestId);
      if (!req) return;
      const existing = entries.find(e =>
        e.classroom_id === req.classroom_id &&
        e.time_slot_id === req.time_slot_id &&
        e.day_of_week  === req.day_of_week
      );
      if (existing) {
        const { error } = await (supabase.from("timetable_entries") as any)
          .update({ subject_id: req.new_subject_id, teacher_id: req.new_teacher_id, teacher_id_2: req.new_teacher_id_2 ?? null })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await (supabase.from("timetable_entries") as any).insert([{
          classroom_id: req.classroom_id, time_slot_id: req.time_slot_id, day_of_week: req.day_of_week,
          academic_year_id: req.academic_year_id,
          subject_id: req.new_subject_id, teacher_id: req.new_teacher_id, teacher_id_2: req.new_teacher_id_2 ?? null,
        }]);
        if (error) throw error;
      }
      const { error: updErr } = await (supabase.from("timetable_change_requests") as any)
        .update({ status: "approved", reviewed_by: user.id, reviewed_at: new Date().toISOString() })
        .eq("id", requestId);
      if (updErr) throw updErr;
      await Promise.all([loadEntries(), loadChangeRequests()]);
      await checkAndNotifyConflict(req.classroom_id, req.day_of_week, req.time_slot_id);
      // ✅ เพิ่มบรรทัดนี้ — sync section ให้ตรงกับที่อนุมัติไป
      await syncSubjectSection({
        subjectId: req.new_subject_id, classroomId: req.classroom_id, academicYearId: req.academic_year_id,
        teacherId: req.new_teacher_id, teacherId2: req.new_teacher_id_2, createdBy: user.id,
      });
      
      // ★ ถ้าวิชา/ห้องเดิมเปลี่ยนไป ให้ desync ของเก่าด้วย (ครูเก่าอาจไม่ได้สอนคู่เดิมแล้ว)
            if (req.old_subject_id) {
        const newT = [req.new_teacher_id, req.new_teacher_id_2].filter(Boolean);
        for (const tid of [req.old_teacher_id, req.old_teacher_id_2].filter(Boolean) as string[]) {
          if (req.old_subject_id !== req.new_subject_id || !newT.includes(tid)) {
            await desyncSubjectSection({
              subjectId: req.old_subject_id, classroomId: req.classroom_id,
              academicYearId: req.academic_year_id, teacherId: tid,
            });
          }
        }
      }
      if (req.requester?.email) {
        sendTeamsDM("academic", req.requester.email,
          `✅ คำขอแก้ไขตารางสอนของคุณได้รับการอนุมัติแล้ว (${DAYS[(req.day_of_week ?? 1) - 1]})`);
      } else {
        console.warn("[handleApproveRequest] ไม่ส่ง DM เพราะไม่มี email ของผู้ขอ:", req.requester);
      }
      alert("✅ อนุมัติและอัปเดตตารางสอนแล้ว");  
    } catch (err: any) {
      console.error("[handleApproveRequest] error:", err);
      alert("❌ อนุมัติไม่สำเร็จ: " + (err?.message ?? "เกิดข้อผิดพลาดไม่ทราบสาเหตุ"));
    }          
  }

  // ── Reject request ────────────────────────────────────────────────────────
  async function handleRejectRequest(requestId: string, reason: string) {
    if (!user) return;
    try {
      const req = changeRequests.find(r => r.id === requestId); 
      const { error } = await (supabase.from("timetable_change_requests") as any)
        .update({ status: "rejected", reject_reason: reason, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
        .eq("id", requestId);
      if (error) throw error;
      await loadChangeRequests();
      // ★ แจ้งเตือนครูผู้ขอผ่าน Teams DM
      if (req?.requester?.email) {
        sendTeamsDM("academic", req.requester.email,
          `❌ คำขอแก้ไขตารางสอนของคุณถูกปฏิเสธ เหตุผล: ${reason}`);
      } else {
        console.warn("[handleRejectRequest] ไม่ส่ง DM เพราะไม่มี email ของผู้ขอ:", req?.requester);
      }
    } catch (err: any) {
      console.error("[handleRejectRequest] error:", err);
      alert("❌ ปฏิเสธคำขอไม่สำเร็จ: " + (err?.message ?? "เกิดข้อผิดพลาดไม่ทราบสาเหตุ"));
    }
  }

  // ── Subject addition request: submit / approve / reject ───────────────────
  async function handleAddSubjectRequest(d: { subject_code: string; name_th: string; grade_level: string; subject_group: string }) {
    if (!user) return;
    try {
      const { error } = await (supabase.from("subject_addition_requests") as any).insert([{
        requester_id: user.id,
        subject_code: d.subject_code,
        name_th: d.name_th,
        grade_level: d.grade_level,
        subject_group: d.subject_group || null,
        status: "pending",
      }]);
      if (error) throw error;

        // ★ แจ้งเตือนผ่าน Teams
      notifyTeams({
        title: "📚 มีคำขอเพิ่มรายวิชาใหม่",
        message: `${fullName(user)} ขอเพิ่มวิชา ${d.subject_code} ${d.name_th} (ชั้น ${d.grade_level})`,
      });
      // ★ เพิ่มใหม่: DM ส่วนตัวถึง admin
      sendTeamsDM("academic", ADMIN_NOTIFY_EMAIL,
        `📚 ${fullName(user)} ขอเพิ่มรายวิชาใหม่: ${d.subject_code} ${d.name_th} (ชั้น ${d.grade_level}) — เข้าไปตรวจสอบที่หน้าคำขอ`);

      alert("✅ ส่งคำขอเพิ่มรายวิชาแล้ว รอแอดมินอนุมัติ");
      await loadSubjectRequests();
    } catch (err: any) {
      console.error("[handleAddSubjectRequest] error:", err);
      alert("❌ ส่งคำขอไม่สำเร็จ: " + (err?.message ?? "เกิดข้อผิดพลาดไม่ทราบสาเหตุ"));
    }
  }

 async function handleApproveSubjectRequest(requestId: string) {
    if (!user) return;
    try {
      const req = subjectRequests.find(r => r.id === requestId);
      if (!req) return;

      // ★ FIX: ไม่ insert ลงตาราง subjects อีกต่อไป เพราะแอดมินจะไปสร้างวิชาเองภายหลัง
      // (การ insert ตรงนี้ทำให้ชน unique constraint ถ้ารหัสวิชาซ้ำกับที่มีอยู่แล้ว
      // และทำให้อนุมัติไม่สำเร็จทั้งที่จริง ๆ ควรอนุมัติได้ปกติ)
      const { error: updErr } = await (supabase.from("subject_addition_requests") as any)
        .update({ status: "approved", reviewed_by: user.id, reviewed_at: new Date().toISOString() })
        .eq("id", requestId);
      if (updErr) throw updErr;

      await loadSubjectRequests();

      // ★ เพิ่มใหม่: DM แจ้งผู้ขอว่าอนุมัติแล้ว
      if (req.requester?.email) {
        sendTeamsDM("academic", req.requester.email,
          `✅ คำขอเพิ่มรายวิชา "${req.subject_code} ${req.name_th}" ของคุณได้รับการอนุมัติแล้ว`);
      } else {
        console.warn("[handleApproveSubjectRequest] ไม่มี email ผู้ขอ ส่ง DM ไม่ได้:", req.requester);
      }

      alert("✅ อนุมัติคำขอแล้ว (แอดมินจะเป็นผู้เพิ่มรายวิชาเข้าระบบเอง)");
    } catch (err: any) {
      console.error("[handleApproveSubjectRequest] error:", err);
      alert("❌ อนุมัติไม่สำเร็จ: " + (err?.message ?? "เกิดข้อผิดพลาดไม่ทราบสาเหตุ"));
    }
  }

  async function handleRejectSubjectRequest(requestId: string, reason: string) {
    if (!user) return;
    try {
      const req = subjectRequests.find(r => r.id === requestId);
      const { error } = await (supabase.from("subject_addition_requests") as any)
        .update({ status: "rejected", reject_reason: reason, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
        .eq("id", requestId);
      if (error) throw error;
      await loadSubjectRequests();

      // ★ เพิ่มใหม่: DM แจ้งผู้ขอ
      if (req?.requester?.email) {
        sendTeamsDM("academic", req.requester.email,
          `❌ คำขอเพิ่มรายวิชา "${req.subject_code} ${req.name_th}" ของคุณถูกปฏิเสธ เหตุผล: ${reason}`);
      } else {
        console.warn("[handleRejectSubjectRequest] ไม่มี email ผู้ขอ ส่ง DM ไม่ได้:", req?.requester);
      }
    } catch (err: any) {
      console.error("[handleRejectSubjectRequest] error:", err);
      alert("❌ ปฏิเสธคำขอไม่สำเร็จ: " + (err?.message ?? "เกิดข้อผิดพลาดไม่ทราบสาเหตุ"));
    }
  }

  // ── Derived values ────────────────────────────────────────────────────────
  if (loading) return <div className="min-h-screen bg-slate-50 flex items-center justify-center"><div className="text-blue-500 font-black text-lg animate-pulse">กำลังโหลดตารางสอน...</div></div>;
  if (!user)   return <div className="min-h-screen bg-slate-50 flex items-center justify-center"><p className="text-red-500 font-black">❌ กรุณาเข้าสู่ระบบก่อน</p></div>;

  const isAdmin           = isAdminRole(user.role);
const canManageGradeSchedule = isAdmin || ((user.extra_roles ?? []).includes("grade_head") && !!user.can_arrange_schedule);
const isGradeHead = user.role === "grade_head" || (user.extra_roles ?? []).includes("grade_head");
const canViewFreeTeachers = isAdmin || isGradeHead;
const isApprover        = APPROVER_ROLES.includes(user.role) || isApproverUser(user);
const gradeHeadOverride = getGradeHeadOverride(user.email);
const allowedGrades: string[] | undefined =
  !isAdmin && gradeHeadOverride ? [gradeHeadOverride.gradeLabel] : undefined;
  const canEditDirect     = isAdmin;
  const selectedClassroom = classrooms.find(c => c.id === selectedRoom);
  const roomEntries       = entries.filter(e => e.classroom_id === selectedRoom);
  const myEntries         = entries.filter(e => e.teacher_id === user.id || e.teacher_id_2 === user.id);
  const myClassroomIds    = [...new Set(myEntries.map(e => e.classroom_id))];
  const myClassrooms      = classrooms
  .filter(c => myClassroomIds.includes(c.id))
  .sort((a, b) => {
    const ga = gradeGroupSortKey(a.grade_group);
    const gb = gradeGroupSortKey(b.grade_group);
    if (ga !== gb) return ga - gb;
    return (a.room_name ?? "").localeCompare(b.room_name ?? "", "th", { numeric: true });
  });
  // ── ตารางของฉันแยกตามเทอม ─────────────────────────────────────────────
const uid = user.id;
const selYearRow  = academicYearsRaw.find(y => y.id === selectedYear);
const sameYearIds = selYearRow
  ? academicYearsRaw.filter(y => y.year_name === selYearRow.year_name).map(y => y.id)
  : [selectedYear];
const hasSemester2 = !!selYearRow && academicYearsRaw.some(
  y => y.year_name === selYearRow.year_name && (y.semester ?? 1) === 2
);

function roomsOfSemester(sem: number): Classroom[] {
  const matched = allClassrooms.filter(r => sameYearIds.includes(r.academic_year_id ?? ""));
  return filterRoomsBySemester(matched.length > 0 ? matched : allClassrooms, sem, academicYearsRaw);
}
function entriesOfTeacherSemester(tid: string, sem: number): TimetableEntry[] {
  const ids = new Set(roomsOfSemester(sem).map(r => r.id));
  return entries.filter(e => ids.has(e.classroom_id) && (e.teacher_id === tid || e.teacher_id_2 === tid));
}
function myEntriesOfSemester(sem: number): TimetableEntry[] {
  return entriesOfTeacherSemester(uid, sem);
}

const mySlotStart: Record<string, string> = {};
timeSlots.forEach(s => { mySlotStart[s.id] = (s.start_time ?? "").slice(0, 5); });

function mySignature(sem: number): string[] {
  const roomById = new Map(roomsOfSemester(sem).map(r => [r.id, r]));
  return myEntriesOfSemester(sem).map(e => {
    const r = roomById.get(e.classroom_id);
    return [
      r?.grade_group ?? "", (r?.room_name ?? "").trim(), e.day_of_week,
      mySlotStart[e.time_slot_id] ?? e.time_slot_id, e.subject_id, e.teacher_id, e.teacher_id_2 ?? "",
    ].join("|");
  }).sort();
}

// เทอม 2 ต้องมีข้อมูลห้องที่แยกเทอมอยู่จริง ไม่งั้นจะเข้าใจผิดว่าครูไม่มีคาบ
const sem2SplitRoomIds = new Set(roomsOfSemester(2).filter(isSecondaryClassroom).map(r => r.id));
const sem2HasData = entries.some(e => sem2SplitRoomIds.has(e.classroom_id));

const mySemesterChanged = hasSemester2 && sem2HasData &&
  JSON.stringify(mySignature(1)) !== JSON.stringify(mySignature(2));
const mySemesterViews: number[] = mySemesterChanged ? [2, 1] : [selectedSemester]; // เทอม 2 อยู่บนสุด
const topSemester = mySemesterViews[0];
const topEntries  = myEntriesOfSemester(topSemester);

type ClubBlock = { dayOfWeek: number; slotLabel: string; club: Club };
function clubBlocksOfTeacher(tid: string): ClubBlock[] {
  return clubs
    .filter(c => c.teacher_id === tid)
    .map(c => {
      const period = clubPeriods.find(cp => cp.grade_label === c.grade_label);
      return period ? { dayOfWeek: period.day_of_week, slotLabel: period.slot_label, club: c } : null;
    })
    .filter((b): b is ClubBlock => !!b);
}
const myClubBlocksAll = clubBlocksOfTeacher(uid);

const topTotalPeriods = topEntries.length + myClubBlocksAll.length;   // ✅ ย้ายลงมาหลังประกาศ

function renderTeacherSemesterTimetable(tid: string, sem: number, showChangeBadge: boolean) {
  const semEntries = entriesOfTeacherSemester(tid, sem);
  const semRooms   = roomsOfSemester(sem);
  const teacherClubBlocks = clubBlocksOfTeacher(tid);

  const tables = (["kindergarten", "primary", "junior", "senior"] as const).map(type => {
    const roomIds       = semRooms.filter(c => (c.schedule_type ?? "primary") === type).map(r => r.id);
    const entriesOfType = semEntries.filter(e => roomIds.includes(e.classroom_id));
    const clubBlocks    = teacherClubBlocks.filter(b => scheduleTypeForGradeLabel(b.club.grade_label) === type);
    if (entriesOfType.length === 0 && clubBlocks.length === 0) return null;

    const slots = buildRoomSlots(type, timeSlots);
    const label = SCHEDULE_TEMPLATES.find(t => t.key === type)?.label ?? type;
    return (
      <div key={type}>
        <p className="text-xs font-black text-slate-400 uppercase mb-2">{label}</p>
        <PersonalTimetableGrid
          myEntries={entriesOfType} myClubBlocks={clubBlocks} timeSlots={slots}
          allTimeSlots={timeSlots} subjects={subjects} teachers={teachers}
          classrooms={semRooms} userId={tid} traineeIds={traineeIds}
        />
      </div>
    );
  }).filter(Boolean);

  return (
    <section key={sem} className={showChangeBadge ? "rounded-2xl border-2 border-slate-200 bg-white/60 p-4" : ""}>
      <div className="flex items-center gap-2 flex-wrap mb-3">
        <h3 className="font-black text-slate-800 text-base">📘 ตารางสอน เทอม {sem}</h3>
        {showChangeBadge && sem === 2 && (
          <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-amber-100 text-amber-700 border border-amber-300">🔄 มีการเปลี่ยนแปลง</span>
        )}
        {showChangeBadge && sem === 1 && (
          <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-slate-100 text-slate-500 border border-slate-300">ตารางเดิม</span>
        )}
        <span className="text-xs text-slate-400 font-bold">
          {semEntries.length + teacherClubBlocks.length} คาบ/สัปดาห์
          {teacherClubBlocks.length > 0 && ` (รวมชุมนุม ${teacherClubBlocks.length})`}
        </span>
      </div>
      {tables.length === 0 ? (
        <div className="text-center py-10 text-slate-400 bg-white rounded-2xl border border-slate-200">
          <p className="text-3xl mb-2">📅</p>
          <p className="font-bold text-sm">ไม่มีคาบสอนในเทอมนี้</p>
        </div>
      ) : <div className="space-y-5">{tables}</div>}
    </section>
  );
}
function renderMySemesterTimetable(sem: number) {
  return renderTeacherSemesterTimetable(uid, sem, mySemesterChanged);
}
  const homeroomClassroom = classrooms.find(c => c.homeroom_teacher_id === user.id || c.homeroom_teacher_2_id === user.id) ?? null;
  const pendingCount      = changeRequests.filter(r => r.status === "pending").length;
  const pendingSubjectCount = subjectRequests.filter(r => r.status === "pending").length;

  const subjectColorMap: Record<string, typeof SUBJECT_COLORS[0]> = {};
  subjects.forEach((s, i) => { subjectColorMap[s.id] = SUBJECT_COLORS[i % SUBJECT_COLORS.length]; });

  // ★ FIX: gradeGroups จาก classrooms (ทั้งหมดที่โหลดมา)
  const gradeGroups = [...new Set(classrooms.map(c => c.grade_group).filter(Boolean))]
    .sort((a, b) => gradeGroupSortKey(a as string) - gradeGroupSortKey(b as string)) as string[];

  // ── ตรวจหาคาบซ้ำ (ห้อง+วัน+คาบเวลาเดียวกัน มากกว่า 1 แถว) ──
// ★ FIX: ใช้ allEntriesForCheck (ทุกปีการศึกษา, ไม่ผูกกับ selectedYear) เพื่อไม่ตกหล่นคาบซ้ำ
// ★ ROOT CAUSE: time_slots มีหลาย record ที่เวลาเดียวกันได้ (คนละ id)
// ระบบเดิม group ด้วย time_slot_id ดิบๆ เลยมองไม่เห็นคาบซ้ำที่จริงๆ เป็น "เวลาเดียวกัน"
// แต่ผูกกับ time_slot_id คนละตัว → ต้อง normalize เป็น start_time ก่อน group เสมอ
const timeSlotStartMap: Record<string, string> = {};
timeSlots.forEach(s => { timeSlotStartMap[s.id] = (s.start_time ?? "").slice(0, 5); });
function normalizedSlotKey(e: TimetableEntry): string {
  // ถ้าหา start_time ไม่เจอใน timeSlots (เช่น virtual slot จาก template) ให้ fallback ไปใช้ time_slot_id ดิบ
  return timeSlotStartMap[e.time_slot_id] || e.time_slot_id;
}
// ★ เทอมของ entry นั้น — ห้อง ม. อ้างจากปีการศึกษาของห้อง, ห้อง อ./ป. ที่ไม่แยกเทอมให้เป็น 0 (ใช้ร่วมทุกเทอม)
function entrySemesterKey(e: TimetableEntry): string {
  const room = allClassrooms.find(c => c.id === e.classroom_id);
  if (!room) {
    // ไม่พบห้อง → ใช้เทอมจากปีการศึกษาของ entry เอง แทนการถือว่าใช้ร่วมทุกเทอม
    const yr = academicYearsRaw.find(y => y.id === e.academic_year_id);
    return String(yr?.semester ?? 1);
  }
  if (!isSecondaryClassroom(room)) return "all";
  return String(getSemesterForClassroom(room, academicYearsRaw));
}
function entryYearName(e: TimetableEntry): string {
  const room = allClassrooms.find(c => c.id === e.classroom_id);
  const yrId = room?.academic_year_id ?? e.academic_year_id;
  return academicYearsRaw.find(y => y.id === yrId)?.year_name ?? "";
}

const duplicateGroups = (() => {
  const map = new Map<string, TimetableEntry[]>();
  allEntriesForCheck.forEach(e => {
    const key = `${e.classroom_id}|${e.day_of_week}|${normalizedSlotKey(e)}|${entryYearName(e)}|${entrySemesterKey(e)}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(e);
  });
  return Array.from(map.values()).filter(group => group.length > 1);
})();
const sameDaySubjectGroups = (() => {
  const map = new Map<string, TimetableEntry[]>();
  allEntriesForCheck.forEach(e => {
    const key = `${e.classroom_id}|${e.day_of_week}|${e.subject_id}|${entryYearName(e)}|${entrySemesterKey(e)}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(e);
  });
  return Array.from(map.entries()).map(([base, list]) => {
    const sorted = [...list].sort((a, b) =>
      (timeSlotStartMap[a.time_slot_id] ?? "").localeCompare(timeSlotStartMap[b.time_slot_id] ?? ""));
    const room = allClassrooms.find(c => c.id === sorted[0].classroom_id);
    const rs = buildRoomSlots(room?.schedule_type, timeSlots).filter(s => !s.is_break);
    const slotAt = (id: string) => rs.find(s => s.start_time.slice(0, 5) === timeSlotStartMap[id]);
    const adjacent = sorted.some((e, i) => {
      if (i === 0) return false;
      const a = slotAt(sorted[i - 1].time_slot_id), b = slotAt(e.time_slot_id);
      return !!a && !!b && areSlotsAdjacent(a, b);
    });
    // ใส่จำนวนคาบไว้ใน key — ถ้าภายหลังเพิ่มเป็น 3 คาบ จะแจ้งใหม่ (ดูทีละเคส)
    return { allowKey: `${base}|n${sorted.length}`, list: sorted, adjacent };
  }).filter(g => new Set(g.list.map(normalizedSlotKey)).size > 1); // ไม่รวมกรณี "ช่องเดียวกัน" ที่มีหัวข้อของมันเองอยู่แล้ว
})();
// ★ คาบติดกัน = ถือว่าอนุญาตอัตโนมัติ (คาบคู่) · ไม่ติดกัน = ต้องแอดมินกดอนุญาตเอง
const isAutoAllowed = (g: { allowKey: string; adjacent: boolean }) =>
  g.adjacent || allowedDupKeys.has(g.allowKey);

const sameDayActiveGroups  = sameDaySubjectGroups.filter(g => !isAutoAllowed(g));
const sameDayAllowedGroups = sameDaySubjectGroups.filter(g =>  isAutoAllowed(g));

const teacherConflictGroups = (() => {
  const map = new Map<string, { teacherId: string; entry: TimetableEntry }[]>();
  allEntriesForCheck.forEach(e => {
    // ★ ถ้าคาบนี้ครู 1 เป็นนิสิตฝึกสอน → ครู 2 คือครูพี่เลี้ยง ไม่นับเป็นการสอนซ้อน
const ids = [e.teacher_id, isMentorEntry(e, traineeIds) ? null : e.teacher_id_2].filter(Boolean) as string[];
    const slotKey = normalizedSlotKey(e);
    const sem = entrySemesterKey(e);
    // อ./ป. (all) ต้องนับรวมเข้าทั้งเทอม 1 และ 2 ส่วน ม. นับเฉพาะเทอมของตัวเอง
    const semsToCount = sem === "all" ? ["1", "2"] : [sem];
    ids.forEach(tid => {
      semsToCount.forEach(s => {
        const key = `${tid}|${e.day_of_week}|${slotKey}|${entryYearName(e)}|${s}`;
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push({ teacherId: tid, entry: e });
      });
    });
  });
    // ต่อท้ายก่อน return: ตัดกลุ่มที่เหมือนกันทุกประการ (อ./ป. ที่ถูกนับสองรอบ)
  const seen = new Set<string>();
  return Array.from(map.entries())
    .map(([key, list]) => ({ key, list, isConflict: list.length > 1 }))
    .filter(g => g.isConflict)
    .filter(g => {
      const sig = g.list.map(i => i.entry.id).sort().join(",");
      if (seen.has(sig)) return false;
      seen.add(sig);
      return true;
    });
})();

const duplicateClassroomGroups = (() => {
  const map = new Map<string, Classroom[]>();
  allClassrooms.forEach(c => {
    const yearName = getYearNameForClassroom(c, academicYearsRaw);
    const semesterPart = isSecondaryClassroom(c) ? `|เทอม${getSemesterForClassroom(c, academicYearsRaw)}` : "";
    const key = `${yearName}|${c.grade_group ?? ""}|${(c.room_name ?? "").trim()}${semesterPart}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(c);
  });
  return Array.from(map.values()).filter(group => group.length > 1);
})();

// ── สถิติสำหรับแดชบอร์ด (นับเฉพาะเทอมที่เลือก; ห้อง อ./ป. ที่ไม่แยกเทอมนับทั้งสองเทอม) ──
const dashEntries = filterEntriesBySemester(entries, allClassrooms, selectedSemester, academicYearsRaw);

// คาบชุมนุมของครูแต่ละคน (นับเฉพาะชั้นที่ตั้งคาบชุมนุมไว้แล้ว)
const clubCountByTeacher = new Map<string, number>();
clubs.forEach(c => {
  if (!clubPeriods.some(cp => cp.grade_label === c.grade_label)) return;
  clubCountByTeacher.set(c.teacher_id, (clubCountByTeacher.get(c.teacher_id) ?? 0) + 1);
});

const teacherHoursMap = (() => {
  const map = new Map<string, number>();
  dashEntries.forEach(e => {
    map.set(e.teacher_id, (map.get(e.teacher_id) ?? 0) + 1);
    if (e.teacher_id_2) map.set(e.teacher_id_2, (map.get(e.teacher_id_2) ?? 0) + 1);
  });
  clubCountByTeacher.forEach((n, tid) => map.set(tid, (map.get(tid) ?? 0) + n));
  return map;
})();

const dashGradeOptions = ([...new Set(teachers.map(t => t.grade_level).filter(Boolean))] as string[])
  .sort((a, b) => gradeLevelName(a).localeCompare(gradeLevelName(b), "th", { numeric: true }));

const teacherHoursList = teachers
  .filter(t => !dashGradeFilter || t.grade_level === dashGradeFilter)
  .map(t => ({ teacher: t, hours: teacherHoursMap.get(t.id) ?? 0 }))
  .sort((a, b) => b.hours - a.hours);
const maxTeacherHours = Math.max(1, ...teacherHoursList.map(t => t.hours));
const filteredTotalHours = teacherHoursList.reduce((s, t) => s + t.hours, 0);

const subjectGroupHoursMap = (() => {
  const map = new Map<string, number>();
  dashEntries.forEach(e => {
    const subj = subjects.find(s => s.id === e.subject_id);
    const group = subj?.subject_group ?? "ไม่ระบุ";
    map.set(group, (map.get(group) ?? 0) + 1);
  });
  return map;
})();
const subjectGroupList = Array.from(subjectGroupHoursMap.entries()).sort((a, b) => b[1] - a[1]);
const maxSubjectGroupHours = Math.max(1, ...subjectGroupList.map(([, v]) => v));

const gradeHoursMap = (() => {
  const map = new Map<string, number>();
  dashEntries.forEach(e => {
    const room = classrooms.find(c => c.id === e.classroom_id) ?? allClassrooms.find(c => c.id === e.classroom_id);
    const grade = room?.grade_group ?? "ไม่ระบุ";
    map.set(grade, (map.get(grade) ?? 0) + 1);
  });
  return map;
})();
const gradeHoursList = Array.from(gradeHoursMap.entries())
  .sort((a, b) => gradeGroupSortKey(a[0]) - gradeGroupSortKey(b[0]));
const maxGradeHours = Math.max(1, ...gradeHoursList.map(([, v]) => v));
const totalScheduledPeriods = dashEntries.length;

  const currentScheduleType = SCHEDULE_TEMPLATES.find(t => t.key === selectedClassroom?.schedule_type)?.label ?? "ประถม";

  return (
    <div className="min-h-screen bg-slate-50 print:bg-white">
      {showGradeHeadPermission && (
  <GradeHeadPermissionModal teachers={teachers} gradeLevelName={gradeLevelName} onClose={() => setShowGradeHeadPermission(false)} onToggle={toggleGradeHeadPermission} />
)}
      {showSettings && selectedClassroom && (
        <ScheduleSettingsModal onClose={() => setShowSettings(false)} onApply={applyScheduleType} />
      )}

      {selectedDayDetail !== null && (
  <DayDetailModal
    day={selectedDayDetail} entries={topEntries} timeSlots={timeSlots} traineeIds={traineeIds}
    subjects={subjects} teachers={teachers} classrooms={classrooms} userId={user.id}
    clubBlocks={myClubBlocksAll.filter(b => b.dayOfWeek === selectedDayDetail)}
    onClose={() => setSelectedDayDetail(null)}
  />
)}
{showAutoArrange && (
  <BatchAutoArrangeModal
    gradeLabel={selectedClassroom ? getClassroomGradeLabel(selectedClassroom) : undefined}
    classroomsAll={classrooms}
    allowedGrades={allowedGrades}
    subjects={subjects} teachers={teachers}
    entries={filterEntriesBySemester(entries, allClassrooms, selectedSemester, academicYearsRaw)}
    allTimeSlots={timeSlots} lockedPeriods={lockedPeriods}
    onClose={() => setShowAutoArrange(false)}
    onArrange={handleAutoArrangeConfirm}
  />
)}
{showClubAdmin && (
  <ClubManagementModal
    clubPeriods={clubPeriods} clubs={clubs} teachers={teachers} academicYearId={selectedYear}
    onClose={() => setShowClubAdmin(false)} onReload={loadClubs}
  />
)}
{syncResult && (
  <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setSyncResult(null)}>
    <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
      <div className="bg-teal-600 px-6 py-4">
        <h3 className="text-lg font-black text-white">✅ ซิงค์ Smart Class เสร็จแล้ว</h3>
      </div>
      <div className="p-5 space-y-2 text-sm">
        <p>🆕 สร้างใหม่: <b>{syncResult.created}</b> รายการ</p>
        <p>♻️ อัปเดต: <b>{syncResult.updated}</b> รายการ</p>
        <p>🔗 ดึงคะแนนเทอม 1 ให้ครูใหม่ (รหัสวิชาเดิม): <b>{syncResult.carried}</b> รายการ</p>
        <p>🔒 ปิด (ไม่มีคนสอนแล้ว): <b>{syncResult.closed}</b> รายการ</p>
      </div>
      <div className="px-5 pb-5">
        <button onClick={() => setSyncResult(null)} className="w-full py-2.5 rounded-xl bg-teal-600 text-white font-black text-sm">ปิด</button>
      </div>
    </div>
  </div>
)}
{showLockedPeriods && (
  <LockedPeriodsModal lockedPeriods={lockedPeriods} allowedGrades={allowedGrades} academicYearId={selectedYear} onClose={() => setShowLockedPeriods(false)} onReload={loadLockedPeriods} />
)}
{showAddSubjectRequest && (
  <AddSubjectRequestModal
    subjects={subjects}
    onClose={() => setShowAddSubjectRequest(false)}
    onSubmit={async (d) => { await handleAddSubjectRequest(d); setShowAddSubjectRequest(false); }}
  />
)}
{showSplitModal && (
  <SemesterSplitModal rooms={classrooms} onClose={() => setShowSplitModal(false)} onConfirm={enableSemesterSplit} />
)}
{dashTeacherId && (() => {
  const t = teachers.find(x => x.id === dashTeacherId);
  if (!t) return null;
  const tEntries = entriesOfTeacherSemester(dashTeacherId, selectedSemester);
  const tClubs   = clubBlocksOfTeacher(dashTeacherId);
  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setDashTeacherId(null)}>
      <div className="bg-slate-50 w-full max-w-6xl max-h-[92vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="bg-indigo-600 px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-lg font-black text-white truncate">📅 ตารางสอน: {displayNameWithTitle(t)}</h3>
            <p className="text-sm text-white/70">
              สาย {gradeLevelName(t.grade_level)} · {tEntries.length + tClubs.length} คาบ/สัปดาห์
              {tClubs.length > 0 && ` (รวมชุมนุม ${tClubs.length})`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex bg-white/20 rounded-xl p-1 gap-0.5">
              {[1, 2].map(s => (
                <button key={s} onClick={() => setSelectedSemester(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black ${selectedSemester === s ? "bg-white text-indigo-700" : "text-white"}`}>
                  เทอม {s}
                </button>
              ))}
            </div>
            <button onClick={() => setDashTeacherId(null)} className="w-8 h-8 rounded-lg bg-white/20 hover:bg-white/30 text-white font-black">✕</button>
          </div>
        </div>
        <div className="p-5 overflow-y-auto space-y-5">
          <div className="grid grid-cols-5 gap-3">
            {DAYS.map((day, i) => {
              const count = tEntries.filter(e => e.day_of_week === i + 1).length
                + tClubs.filter(b => b.dayOfWeek === i + 1).length;
              const dc = DAY_COLORS[i];
              return (
                <div key={day} className={`${dc.bg} border-2 ${dc.border} rounded-2xl p-3 text-center`}>
                  <p className={`text-xs font-black ${dc.text}`}>{day}</p>
                  <p className={`text-2xl font-black ${dc.text}`}>{count}</p>
                  <p className="text-slate-400 text-[10px] font-bold">คาบ</p>
                </div>
              );
            })}
          </div>
          {renderTeacherSemesterTimetable(dashTeacherId, selectedSemester, false)}
        </div>
      </div>
    </div>
  );
})()}
      {/* Top bar */}
      <div className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-sm px-4 py-3 print:hidden">
        <div className="flex items-center gap-3 flex-wrap">
          <button onClick={() => router.push("/dashboard")}
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 text-lg shrink-0">🏠</button>
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-black text-slate-800 leading-none">ตารางสอน</h1>
            <p className="text-slate-400 text-xs">โรงเรียนวัดเขียนเขต · {classrooms.length} ห้อง</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <select value={selectedYear} onChange={e => setSelectedYear(e.target.value)}
  className="bg-white border-2 border-slate-200 rounded-xl px-3 py-2 text-slate-700 text-sm font-bold focus:outline-none">
  {academicYears.map(y => <option key={y.id} value={y.id}>{y.year_name}</option>)}
</select>

{/* ★ ใหม่: สลับเทอม — มีผลเฉพาะห้อง ม.1–ม.6 / อ.-ป. แสดงรวมทุกเทอมเสมอ */}
<div className="flex bg-slate-100 rounded-xl p-1 gap-0.5" title="แยกเทอมเฉพาะ ม.1–ม.6 · อ./ป. แสดงรวมทุกเทอม">
  {[1, 2].map(s => (
    <button key={s} onClick={() => setSelectedSemester(s)}
      className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${selectedSemester === s ? "bg-white shadow text-slate-800" : "text-slate-500"}`}>
      เทอม {s}
    </button>
  ))}
</div>
            <div className="flex bg-slate-100 rounded-xl p-1 gap-0.5">
              <button onClick={() => setViewMode("room")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${viewMode === "room" ? "bg-white shadow text-slate-800" : "text-slate-500"}`}>
                🏫 ห้อง
              </button>
              {!isAdmin && (
                <button onClick={() => setViewMode("teacher")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${viewMode === "teacher" ? "bg-white shadow text-slate-800" : "text-slate-500"}`}>
                  👤 ของฉัน
                </button>
              )}
              <button onClick={() => setViewMode("requests")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all relative ${viewMode === "requests" ? "bg-white shadow text-slate-800" : "text-slate-500"}`}>
                📋 คำขอ
                {(pendingCount + pendingSubjectCount) > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[9px] font-black rounded-full flex items-center justify-center">{pendingCount + pendingSubjectCount}</span>
                )}
              </button>
              <button onClick={() => setViewMode("makeup")}
  className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${viewMode === "makeup" ? "bg-white shadow text-slate-800" : "text-slate-500"}`}>
  📆 สอนชดเชย
</button>
{canViewFreeTeachers && (
  <button onClick={() => setViewMode("freeTeachers")}
    className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${viewMode === "freeTeachers" ? "bg-white shadow text-slate-800" : "text-slate-500"}`}>
    🟢 ครูคาบว่าง
  </button>
)}
              {isAdmin && (
  <button onClick={() => setShowGradeHeadPermission(true)}
    className="px-3 py-2 rounded-xl border-2 border-indigo-200 bg-indigo-50 text-indigo-700 font-black text-sm hover:bg-indigo-100">
    🔑 สิทธิ์ หน.สาย
  </button>
)}
{isAdmin && (
  <button onClick={() => setShowSplitModal(true)}
    className="px-3 py-2 rounded-xl border-2 border-sky-200 bg-sky-50 text-sky-700 font-black text-sm hover:bg-sky-100">
    🔀 แยกเทอม อ./ป.
  </button>
)}
              {isAdmin && (
                <button onClick={() => setViewMode("dashboard")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${viewMode === "dashboard" ? "bg-white shadow text-slate-800" : "text-slate-500"}`}>
                  📊 แดชบอร์ด
                </button>
              )}
              {isAdmin && (
  <button onClick={() => setViewMode("duplicates")}
    className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all relative ${viewMode === "duplicates" ? "bg-white shadow text-slate-800" : "text-slate-500"}`}>
    🧹 คาบซ้ำ
    {(duplicateGroups.length + teacherConflictGroups.length + duplicateClassroomGroups.length + sameDayActiveGroups.length) > 0 && (
      <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[9px] font-black rounded-full flex items-center justify-center">
        {duplicateGroups.length + teacherConflictGroups.length + duplicateClassroomGroups.length + sameDayActiveGroups.length}
      </span>
    )}
  </button>
)}
{canManageGradeSchedule && (
  <button onClick={() => setViewMode("gradeSchedule")}
    className={`px-3 py-2 rounded-xl border-2 font-black text-sm
      ${viewMode === "gradeSchedule" ? "bg-indigo-600 border-indigo-600 text-white" : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"}`}>
    🧑‍🏫 จัดตารางสอนสายชั้น
  </button>
)}
{isAdmin && (
  <button onClick={() => setShowClubAdmin(true)}
    className="px-3 py-2 rounded-xl border-2 border-purple-200 bg-purple-50 text-purple-700 font-black text-sm hover:bg-purple-100">
    🎪 จัดการชุมนุม
  </button>
)}
{/* ✅ เพิ่มปุ่มนี้ — เฉพาะแอดมินเท่านั้น */}
{isAdmin && (
  <button onClick={async () => {
      if (!confirm("จะไล่ตรวจ Smart Class ทั้งระบบให้ตรงกับตารางสอนปัจจุบัน ต้องการดำเนินการต่อหรือไม่?")) return;
      await syncAllSections();
    }}
    disabled={syncing}
    className="px-3 py-2 rounded-xl border-2 border-teal-200 bg-teal-50 text-teal-700 font-black text-sm hover:bg-teal-100 disabled:opacity-50 flex items-center gap-1.5">
    {syncing ? "⏳ กำลังซิงค์..." : "🔄 ซิงค์ Smart Class"}
  </button>
)}
{(isAdmin || canManageGradeSchedule) && (
  <button onClick={() => setShowLockedPeriods(true)}
    className="px-3 py-2 rounded-xl border-2 border-rose-200 bg-rose-50 text-rose-700 font-black text-sm hover:bg-rose-100">
    🔒 ล็อกคาบ
  </button>
)}
{(isAdmin || canManageGradeSchedule) && (
  <button onClick={() => setShowAutoArrange(true)}
    className="px-3 py-2 rounded-xl border-2 border-violet-200 bg-violet-50 text-violet-700 font-black text-sm hover:bg-violet-100">
    ⚡ จัดอัตโนมัติ
  </button>
)}
            </div>
            {isAdmin && selectedClassroom && viewMode === "room" && (
              <button onClick={() => setShowSettings(true)}
                className="px-3 py-2 rounded-xl border-2 border-slate-200 bg-white text-slate-600 font-black text-sm hover:bg-slate-50 flex items-center gap-1">
                ⚙️ <span className="hidden sm:inline text-xs">{currentScheduleType}</span>
              </button>
            )}
            <button onClick={() => window.print()}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-black text-sm">🖨️ พิมพ์</button>
          </div>
        </div>
      </div>

      <div className="flex h-[calc(100vh-65px)] print:h-auto">
        {/* Sidebar */}
        <aside className="w-52 bg-white border-r border-slate-200 overflow-y-auto shrink-0 print:hidden">
          <div className="p-3">
            {/* ★ ห้องของครูประจำชั้น */}
            {!isAdmin && homeroomClassroom && (
              <div className="mb-3">
                <p className="text-[10px] font-black text-blue-500 uppercase px-2 mb-1">ห้องของฉัน</p>
                <button onClick={() => { setSelectedRoom(homeroomClassroom.id); setViewMode("room"); }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-sm font-bold transition-all mb-0.5
                    ${selectedRoom === homeroomClassroom.id && viewMode === "room" ? "bg-blue-600 text-white" : "bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"}`}>
                  ⭐ {homeroomClassroom.room_name ?? `ห้อง ${homeroomClassroom.room_number}`}
                </button>
              </div>
            )}

            {/* ★ ห้องที่ครูสอน */}
            {!isAdmin && myClassrooms.filter(c => c.id !== homeroomClassroom?.id).length > 0 && (
              <div className="mb-3">
                <p className="text-[10px] font-black text-slate-400 uppercase px-2 mb-1">ห้องที่ฉันสอน</p>
                {myClassrooms.filter(c => c.id !== homeroomClassroom?.id).map(room => (
                  <button key={room.id} onClick={() => { setSelectedRoom(room.id); setViewMode("room"); }}
                    className={`w-full text-left px-3 py-2 rounded-xl text-sm font-bold transition-all mb-0.5 flex items-center justify-between
                      ${selectedRoom === room.id && viewMode === "room" ? "bg-blue-600 text-white" : "hover:bg-slate-50 text-slate-700"}`}>
                    <span className="truncate">{room.room_name ?? `ห้อง ${room.room_number}`}</span>
                    <span className={`text-[9px] font-black px-1 py-0.5 rounded shrink-0 ml-1 ${selectedRoom === room.id && viewMode === "room" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-400"}`}>
                      {room.grade_group?.slice(0, 3)}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* ★ FIX: ห้องเรียนทั้งหมด — แสดงเสมอถ้ามีข้อมูล (ไม่ check isAdmin อย่างเดียว) */}
            <div>
              <p className="text-[10px] font-black text-slate-400 uppercase px-2 mb-1">
                {isAdmin ? "ห้องเรียนทั้งหมด" : "ทุกห้อง"}
              </p>
              {classrooms.length === 0 ? (
                <div className="px-2 py-4 text-center">
                  <p className="text-xs text-slate-400">ยังไม่มีข้อมูลห้องเรียน</p>
                  <p className="text-xs text-amber-600 font-bold mt-1">ตรวจสอบตาราง classrooms ใน Supabase</p>
                </div>
              ) : (
                gradeGroups.length > 0 ? gradeGroups.map(grade => {
                  const gradeRooms = classrooms
                    .filter(c => c.grade_group === grade)
                    .sort((a, b) => (a.room_name ?? "").localeCompare(b.room_name ?? "", "th", { numeric: true }));
                  return (
                    <div key={grade} className="mb-3">
                      <p className="text-[10px] font-black text-slate-400 uppercase px-2 mb-1">{grade}</p>
                      {gradeRooms.map(room => {
                        const tKey   = room.schedule_type ?? "primary";
                        const tLabel = tKey === "kindergarten" ? "อนุบาล"
  : tKey === "primary" ? "ป."
  : tKey === "junior" ? "ม.ต้น" : "ม.ปลาย";
                        const active = selectedRoom === room.id && viewMode === "room";
                        return (
                          <button key={room.id} onClick={() => { setSelectedRoom(room.id); setViewMode("room"); }}
                            className={`w-full text-left px-3 py-2 rounded-xl text-sm font-bold transition-all mb-0.5 flex items-center justify-between
                              ${active ? "bg-blue-600 text-white" : "hover:bg-slate-50 text-slate-700"}`}>
                            <span className="truncate">{room.room_name ?? `ห้อง ${room.room_number}`}</span>
                            {isAdmin && <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-md shrink-0 ml-1 ${active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-400"}`}>{tLabel}</span>}
                          </button>
                          
                        );
                      })}
                    </div>
                  );
                }) : (
                  // ★ fallback: ถ้า grade_group ว่างทั้งหมด แสดงเป็น list เดียว
                  classrooms.map(room => {
                    const active = selectedRoom === room.id && viewMode === "room";
                    return (
                      <button key={room.id} onClick={() => { setSelectedRoom(room.id); setViewMode("room"); }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-sm font-bold transition-all mb-0.5
                          ${active ? "bg-blue-600 text-white" : "hover:bg-slate-50 text-slate-700"}`}>
                        {room.room_name ?? `ห้อง ${room.room_number}`}
                      </button>
                    );
                  })
                )
              )}
            </div>
          </div>
        </aside>

        {/* Main */}
        <main className="flex-1 overflow-auto p-4 print:p-0">

          {/* ── ห้อง ── */}
          {viewMode === "room" && selectedClassroom && (
  <div>
    <div className="flex items-center justify-between mb-4 flex-wrap gap-2 print:hidden">
      <div>
        <h2 className="text-xl font-black text-slate-800">{selectedClassroom.grade_group} {selectedClassroom.room_name}</h2>
        <p className="text-slate-400 text-sm">
          {roomEntries.length} คาบ · ตาราง{currentScheduleType}
          {isSecondaryClassroom(selectedClassroom) && <span className="ml-2 text-indigo-500 font-bold">· เทอม {selectedSemester}</span>}
          {!canEditDirect && <span className="ml-2 text-amber-600 font-bold text-xs">· คลิกคาบที่คุณสอนเพื่อขอแก้ไข</span>}
        </p>
      </div>
    </div>
              <TimetableGrid
  key={`${selectedRoom}-${roomEntries.length}`}
  classroom={selectedClassroom} entries={roomEntries} timeSlots={roomTimeSlots}
      allTimeSlots={timeSlots}
      subjects={subjects} teachers={teachers} academicYearId={selectedYear}
      currentUser={user}
      clubPeriod={clubPeriods.find(cp => cp.grade_label === getClassroomGradeLabel(selectedClassroom))}
      clubsForGrade={clubs.filter(c => c.grade_label === getClassroomGradeLabel(selectedClassroom))}
      onSave={handleSaveDirect} traineeIds={traineeIds} 
      onRequestChange={handleRequestChange}
      onDelete={handleDeleteEntry}
    />
    </div>  
  )} 

  {/* ── จัดตารางสอนสายชั้น ── */}
{viewMode === "gradeSchedule" && canManageGradeSchedule && (
  <GradeScheduleManager
    currentUser={user}
    isAdmin={isAdmin}
    teachers={teachers}
    classrooms={classrooms}
    subjects={subjects}
    timeSlots={timeSlots}
    entries={entries}
    gradeLevelName={gradeLevelName}
    academicYearId={selectedYear}
    onSaveEntry={handleSaveDirect}
    onDeleteEntry={handleDeleteEntry}
  />
)}

          {/* ── ของฉัน ── */}
          {viewMode === "teacher" && (
  <div>
    <div className="mb-4">
      <h2 className="text-xl font-black text-slate-800">ตารางสอนของฉัน</h2>
      <p className="text-slate-400 text-sm">
        {fullName(user)} · {topTotalPeriods} คาบ/สัปดาห์{myClubBlocksAll.length > 0 && ` (รวมชุมนุม ${myClubBlocksAll.length})`}
        {mySemesterChanged && <span className="ml-1">(นับตามเทอม {topSemester})</span>}
      </p>
      {homeroomClassroom && <p className="text-blue-600 text-sm font-bold mt-1">⭐ ครูประจำชั้น: {homeroomClassroom.grade_group} {homeroomClassroom.room_name}</p>}
      {mySemesterChanged && (
        <p className="text-amber-600 text-xs font-bold mt-1">🔄 ตารางเทอม 2 ของคุณมีการเปลี่ยนแปลงจากเทอม 1 — แสดงเทอม 2 ไว้ด้านบน เทอม 1 ไว้ด้านล่าง</p>
      )}
    </div>

    <div className="grid grid-cols-5 gap-3 mb-5">
      {DAYS.map((day, i) => {
        const count = topEntries.filter(e => e.day_of_week === i + 1).length
  + myClubBlocksAll.filter(b => b.dayOfWeek === i + 1).length;
        const dc = DAY_COLORS[i];
        return (
          <button key={day} onClick={() => setSelectedDayDetail(i + 1)}
            className={`${dc.bg} border-2 ${dc.border} rounded-2xl p-3 text-center hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer`}>
            <p className={`text-xs font-black ${dc.text}`}>{day}</p>
            <p className={`text-2xl font-black ${dc.text}`}>{count}</p>
            <p className="text-slate-400 text-[10px] font-bold">คาบ</p>
          </button>
        );
      })}
    </div>

    <div className="mb-5 space-y-6">
      {mySemesterViews.map(sem => renderMySemesterTimetable(sem))}
    </div>
  </div>
          )}    

          {/* ── คำขอ ── */}
          {viewMode === "requests" && (
            <div>
              <div className="mb-4 flex items-start justify-between flex-wrap gap-3">
                <div>
                  <h2 className="text-xl font-black text-slate-800">📋 คำขอ</h2>
                  <p className="text-slate-400 text-sm">{isApprover ? "คุณสามารถอนุมัติหรือปฏิเสธคำขอได้" : "คำขอที่คุณส่งไป"}</p>
                </div>
                {/* ★ FIX: แอดมิน/ผู้บริหารเป็นผู้อนุมัติ ไม่ใช่ผู้ขอ จึงไม่แสดงปุ่มนี้ให้แอดมิน */}
                {!isAdmin && (
                  <button onClick={() => setShowAddSubjectRequest(true)}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shrink-0">
                    ➕ ขอเพิ่มรายวิชา
                  </button>
                )}               
              </div>
              <div className={`mb-4 rounded-2xl border-2 px-4 py-3 flex items-center gap-3 ${isApprover ? "bg-indigo-50 border-indigo-200" : "bg-blue-50 border-blue-200"}`}>
                <span className="text-xl">{isApprover ? "🔑" : "👤"}</span>
                <p className={`font-black text-sm ${isApprover ? "text-indigo-700" : "text-blue-700"}`}>
                  {isAdmin ? "ผู้บริหาร — อนุมัติได้ทุกคำขอ" :
                   user.role === "grade_head" ? `หัวหน้าสาย — อนุมัติคำขอในสาย` :
                   user.role === "subject_head" ? `หัวหน้าหมวด — อนุมัติคำขอในหมวด` :
                   "ครู — ดูสถานะคำขอของคุณ"}
                </p>
              </div>
              <ChangeRequestsPanel
                requests={changeRequests} subjects={subjects} teachers={teachers}
                classrooms={classrooms} timeSlots={timeSlots} currentUser={user}
                canApprove={isApprover}
                onApprove={handleApproveRequest}
                onReject={handleRejectRequest}
              />
              <div className="mt-6">
                <SubjectRequestsPanel
                  requests={subjectRequests}
                  canApprove={isAdmin}
                  onApprove={handleApproveSubjectRequest}
                  onReject={handleRejectSubjectRequest}
                />
              </div>
              {/* ★ FIX: ย้ายส่วนตรวจสอบครูสอนซ้อนคาบจากแท็บ "duplicates" (เดิมแอดมินเท่านั้น) มาแสดงในหน้าคำขอให้ทุกโรลเห็นด้วย */}
              <div className="mt-6">
                {checkingAllYears && (
                  <div className="bg-blue-50 border-2 border-blue-200 rounded-2xl px-4 py-3 text-blue-700 text-sm font-bold animate-pulse mb-4">
                    ⏳ กำลังโหลดข้อมูลเพื่อตรวจสอบครูสอนซ้อนคาบ...
                  </div>
                )}
                {/* ★ FIX: ครูทั่วไปเห็นเฉพาะคาบซ้อนของตัวเอง ส่วนแอดมินเห็นทุกคน */}
                <TeacherConflictPanel
                  groups={isAdmin ? teacherConflictGroups : teacherConflictGroups.filter(g => g.list.some(item => item.teacherId === user.id))}
                  classrooms={classrooms} allClassrooms={allClassrooms} subjects={subjects} teachers={teachers} timeSlots={timeSlots}
                  canManage={isAdmin}
                  scopeLabel={isAdmin ? undefined : "แสดงเฉพาะคาบสอนของคุณที่ถูกจัดซ้อนกัน (สอนพร้อมกัน 2 ห้องในเวลาเดียวกันไม่ได้)"}
                  onDeleteEntry={async (id) => { await handleDeleteEntry(id); await loadAllEntriesForCheck(); }}
                />
              </div>
            </div>
          )}
          {viewMode === "makeup" && (
  <MakeupSchedulePanel
  classrooms={classrooms} entries={entries} timeSlots={timeSlots}
  subjects={subjects} teachers={teachers} isAdmin={isAdmin} currentUserId={user.id}
/>
)}
{viewMode === "freeTeachers" && canViewFreeTeachers && (
  <FreeTeachersPanel
    teachers={teachers}
    entries={filterEntriesBySemester(entries, allClassrooms, selectedSemester, academicYearsRaw)}
    allClassrooms={allClassrooms} timeSlots={timeSlots}
    clubs={clubs} clubPeriods={clubPeriods} traineeIds={traineeIds}
    scopeGradeLevel={isAdmin ? undefined : (user.grade_level ?? "")}
    gradeLevelName={gradeLevelName} semester={selectedSemester}
  />
)}
          {viewMode === "room" && !selectedClassroom && (
            <div className="flex items-center justify-center h-full text-slate-400">
              <div className="text-center"><p className="text-4xl mb-3">🏫</p><p className="font-bold">เลือกห้องเรียนจากเมนูซ้าย</p></div>
            </div>
          )}

          {viewMode === "duplicates" && isAdmin && (
  <div className="space-y-8">

    {checkingAllYears && (
      <div className="bg-blue-50 border-2 border-blue-200 rounded-2xl px-4 py-3 text-blue-700 text-sm font-bold animate-pulse">
        ⏳ กำลังโหลดข้อมูลทุกปีการศึกษาเพื่อตรวจสอบ...
      </div>
    )}

    {/* ★ ใหม่: ห้องเรียนชื่อซ้ำ — สาเหตุหลักที่ทำให้คาบซ้ำ "มองไม่เห็น" */}
    <div>
      <div className="mb-4">
        <h2 className="text-xl font-black text-slate-800">🏫 ตรวจสอบห้องเรียนชื่อซ้ำ</h2>
        <p className="text-slate-400 text-sm">
          ห้องที่มีสายชั้น+ชื่อห้องเหมือนกัน แต่เป็นคนละ record — ถ้ามี มักทำให้คาบซ้ำที่แท้จริงตรวจไม่เจอ เพราะระบบผูกด้วย ID คนละตัว
        </p>
      </div>
      {duplicateClassroomGroups.length === 0 ? (
        <div className="text-center py-10 text-slate-400 bg-white rounded-2xl border border-slate-200">
          <p className="text-3xl mb-2">✅</p>
          <p className="font-bold text-sm">ไม่พบห้องเรียนชื่อซ้ำ</p>
        </div>
      ) : (
        <div className="space-y-4">
          {duplicateClassroomGroups.map((group, gi) => (
            <div key={gi} className="bg-white rounded-2xl border-2 border-purple-200 shadow-sm overflow-hidden">
              <div className="bg-purple-50 border-b border-purple-200 px-5 py-3">
                <p className="font-black text-purple-700 text-sm">
                  ⚠️ {group[0].grade_group} {group[0].room_name} — พบ {group.length} record ที่ชื่อซ้ำกัน
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {group.map(room => {
  const entryCount = allEntriesForCheck.filter(e => e.classroom_id === room.id).length;
  const yearName = getYearNameForClassroom(room, academicYearsRaw);
  const semLabel = isSecondaryClassroom(room) ? ` · เทอม ${getSemesterForClassroom(room, academicYearsRaw)}` : "";
  return (
    <div key={room.id} className="px-5 py-3 flex items-center justify-between gap-3">
      <div>
        <p className="font-bold text-slate-800 text-sm">ปีการศึกษา {yearName || "—"}{semLabel}</p>
        <p className="text-slate-500 text-xs">มีคาบสอนผูกอยู่ {entryCount} คาบ · ประเภทตาราง: {room.schedule_type ?? "primary"}</p>
      </div>
                      {entryCount === 0 && (
                        <button
                          onClick={async () => {
                            if (confirm(`ห้องนี้ไม่มีคาบสอนผูกอยู่เลย ลบ record ที่ซ้ำนี้ทิ้ง?`)) {
                              await supabase.from("classrooms").delete().eq("id", room.id);
                              const { data } = await supabase.from("classrooms")
                                .select("id,room_number,room_name,grade_group,academic_year_id,schedule_type,homeroom_teacher_id,homeroom_teacher_2_id,split_by_semester")
                                .order("grade_group").order("room_number");
                              setAllClassrooms((data ?? []) as Classroom[]);
                            }
                          }}
                          className="px-3 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white font-black text-xs shrink-0">
                          🗑️ ลบ record ว่างนี้
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>

    {/* ── ส่วนเดิม: คาบซ้ำในห้องเดียวกัน ── */}
    <div>
      <div className="mb-4">
        <h2 className="text-xl font-black text-slate-800">🧹 ตรวจสอบคาบซ้ำในห้องเดียวกัน</h2>
        <p className="text-slate-400 text-sm">คาบที่ลงห้อง/วัน/เวลาเดียวกันซ้ำกันมากกว่า 1 รายการ (ทุกปีการศึกษา)</p>
      </div>
      {duplicateGroups.length === 0 ? (
        <div className="text-center py-10 text-slate-400 bg-white rounded-2xl border border-slate-200">
          <p className="text-3xl mb-2">✅</p>
          <p className="font-bold text-sm">ไม่พบคาบซ้ำในห้องเดียวกัน</p>
        </div>
      ) : (
        <div className="space-y-4">
          {duplicateGroups.map((group, gi) => {
            const room = classrooms.find(c => c.id === group[0].classroom_id) ?? allClassrooms.find(c => c.id === group[0].classroom_id);
            const slot = timeSlots.find(s => s.id === group[0].time_slot_id);
            return (
              <div key={gi} className="bg-white rounded-2xl border-2 border-amber-200 shadow-sm overflow-hidden">
                <div className="bg-amber-50 border-b border-amber-200 px-5 py-3">
                  <p className="font-black text-amber-700 text-sm">
                    ⚠️ ห้อง {room?.grade_group} {room?.room_name} · {DAYS[(group[0].day_of_week ?? 1) - 1]} · {slot?.slot_label ?? "—"} ({formatTime(slot?.start_time ?? "")}–{formatTime(slot?.end_time ?? "")})
                  </p>
                  <p className="text-amber-600 text-xs font-bold">พบ {group.length} รายการซ้ำในช่องเดียวกัน</p>
                </div>
                <div className="divide-y divide-slate-100">
                  {group.map(e => {
                    const subject  = subjects.find(s => s.id === e.subject_id) ?? (e as any).subject;
                    const teacher1 = teachers.find(t => t.id === e.teacher_id) ?? (e as any).teacher;
                    const teacher2 = e.teacher_id_2 ? (teachers.find(t => t.id === e.teacher_id_2) ?? (e as any).teacher2) : null;
                    return (
                      <div key={e.id} className="px-5 py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-bold text-slate-800 text-sm">{(subject as any)?.name_th ?? "—"}</p>
                          <p className="text-slate-500 text-xs">{displayName(teacher1)}{teacher1?.is_active === false && <span className="text-[9px] font-black bg-red-500 text-white px-1.5 py-0.5 rounded">⚠️ ครูย้ายออก</span>} {teacher2 ? ` + ${displayName(teacher2)}` : ""}</p>
                        </div>
                        <button
                          onClick={async () => { if (confirm("ลบรายการนี้?")) { await handleDeleteEntry(e.id); await loadAllEntriesForCheck(); } }}
                          className="px-3 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white font-black text-xs shrink-0">
                          🗑️ ลบรายการนี้
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
    <div>
  <div className="mb-4">
    <h2 className="text-xl font-black text-slate-800">⏱️ วิชาเดียวกันซ้ำในวันเดียวกัน</h2>
    <p className="text-slate-400 text-sm">
      วิชาเดียวกันถูกจัดมากกว่า 1 คาบในวันเดียว (เช่น วิชาที่สอน 2 ชม.) — กด “อนุญาต” ถ้าตั้งใจจัดแบบนี้ ระบบจะไม่แจ้งเคสนี้อีก
    </p>
  </div>

  {sameDayActiveGroups.length === 0 ? (
    <div className="text-center py-10 text-slate-400 bg-white rounded-2xl border border-slate-200">
      <p className="text-3xl mb-2">✅</p>
      <p className="font-bold text-sm">ไม่พบวิชาซ้ำในวันเดียวกัน</p>
    </div>
  ) : (
    <div className="space-y-4">
      {sameDayActiveGroups.map(g => {
        const first = g.list[0];
        const room = allClassrooms.find(c => c.id === first.classroom_id);
        const subject = subjects.find(s => s.id === first.subject_id) ?? (first as any).subject;
        const rs = buildRoomSlots(room?.schedule_type, timeSlots);
        return (
          <div key={g.allowKey} className="bg-white rounded-2xl border-2 border-orange-200 shadow-sm overflow-hidden">
            <div className="bg-orange-50 border-b border-orange-200 px-5 py-3">
              <p className="font-black text-orange-700 text-sm">
                ⚠️ ห้อง {room?.grade_group} {room?.room_name} · {DAYS[(first.day_of_week ?? 1) - 1]} · {(subject as any)?.name_th ?? "—"}
                <span className={`ml-2 text-[10px] font-black px-1.5 py-0.5 rounded ${g.adjacent ? "bg-orange-200 text-orange-800" : "bg-slate-200 text-slate-700"}`}>
                  {g.adjacent ? "คาบติดกัน" : "ไม่ติดกัน"}
                </span>
              </p>
              <p className="text-orange-600 text-xs font-bold">พบ {g.list.length} คาบในวันเดียวกัน</p>
            </div>
            <div className="divide-y divide-slate-100">
              {g.list.map(e => {
                const slot = rs.find(s => s.start_time.slice(0, 5) === timeSlotStartMap[e.time_slot_id])
                  ?? timeSlots.find(s => s.id === e.time_slot_id);
                const t1 = teachers.find(t => t.id === e.teacher_id) ?? (e as any).teacher;
                const t2 = e.teacher_id_2 ? (teachers.find(t => t.id === e.teacher_id_2) ?? (e as any).teacher2) : null;
                return (
                  <div key={e.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-slate-800 text-sm">
                        {slot?.slot_label ?? "—"} ({formatTime(slot?.start_time ?? "")}–{formatTime(slot?.end_time ?? "")})
                      </p>
                      <p className="text-slate-500 text-xs">
                        {displayName(t1)}{t2 ? ` + ${isMentorEntry(e, traineeIds) ? "ครูพี่เลี้ยง " : ""}${displayName(t2)}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => allowDuplicate(g.allowKey)}
                        className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-xs">
                        ✅ อนุญาต
                      </button>
                      <button
                        onClick={async () => { if (confirm("ลบรายการนี้?")) { await handleDeleteEntry(e.id); await loadAllEntriesForCheck(); } }}
                        className="px-3 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white font-black text-xs">
                        🗑️ ลบรายการนี้
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  )}

  {sameDayAllowedGroups.length > 0 && (
    <details className="mt-3 bg-white rounded-2xl border border-slate-200 p-4">
      <summary className="cursor-pointer text-sm font-black text-slate-600">
        ✅ เคสที่อนุญาตแล้ว ({sameDayAllowedGroups.length})
      </summary>
      <div className="mt-3 divide-y divide-slate-100">
        {sameDayAllowedGroups.map(g => {
          const first = g.list[0];
          const room = allClassrooms.find(c => c.id === first.classroom_id);
          const subject = subjects.find(s => s.id === first.subject_id) ?? (first as any).subject;
          return (
            <div key={g.allowKey} className="py-2 flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-600">
                {room?.grade_group} {room?.room_name} · {DAYS[(first.day_of_week ?? 1) - 1]} · {(subject as any)?.name_th ?? "—"} ({g.list.length} คาบ)
              </p>
                            {allowedDupKeys.has(g.allowKey) ? (
                <button onClick={() => revokeAllowedDuplicate(g.allowKey)}
                  className="px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-black shrink-0">
                  ยกเลิกอนุญาต
                </button>
              ) : (
                <span className="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-black shrink-0">
                  อัตโนมัติ (คาบติดกัน)
                </span>
              )}
            </div>
          );
        })}
      </div>
    </details>
  )}
</div>

    {/* ── ★ ครูสอนซ้อนคาบ (คนละห้อง) — ใช้ component เดียวกับที่แสดงในหน้าคำขอ ── */}
    <TeacherConflictPanel
      groups={teacherConflictGroups}
      classrooms={classrooms} allClassrooms={allClassrooms} subjects={subjects} teachers={teachers} timeSlots={timeSlots}
      canManage={true}
      onDeleteEntry={async (id) => { await handleDeleteEntry(id); await loadAllEntriesForCheck(); }}
    />
  </div>
)}

{viewMode === "dashboard" && isAdmin && (
  <div className="space-y-6">
    <div>
      <h2 className="text-xl font-black text-slate-800">📊 แดชบอร์ดสรุปตารางสอน</h2>
      <p className="text-slate-400 text-sm">ภาพรวมชั่วโมงสอนและการจัดตารางทั้งโรงเรียน</p>
    </div>

    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[
        { label: "คาบที่จัดแล้ว", value: totalScheduledPeriods, unit: "คาบ", color: "text-blue-600", bg: "bg-blue-50", border: "border-blue-200" },
        { label: "ครูทั้งหมด", value: teachers.length, unit: "คน", color: "text-emerald-600", bg: "bg-emerald-50", border: "border-emerald-200" },
        { label: "ห้องเรียน", value: classrooms.length, unit: "ห้อง", color: "text-amber-600", bg: "bg-amber-50", border: "border-amber-200" },
        { label: "คำขอรออนุมัติ", value: pendingCount, unit: "รายการ", color: "text-rose-600", bg: "bg-rose-50", border: "border-rose-200" },
      ].map(c => (
        <div key={c.label} className={`${c.bg} border-2 ${c.border} rounded-2xl p-4 text-center`}>
          <div className={`text-3xl font-black ${c.color}`}>{c.value}</div>
          <div className="text-slate-500 text-xs font-bold mt-1">{c.unit}</div>
          <div className="text-slate-400 text-[10px] font-bold">{c.label}</div>
        </div>
      ))}
    </div>

    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
  <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
    <h3 className="font-black text-slate-700 text-sm">
      👩‍🏫 ชั่วโมงสอนรายบุคคล · เทอม {selectedSemester} (คาบ/สัปดาห์ รวมชุมนุม)
    </h3>
    <div className="flex items-center gap-2">
      <select value={dashGradeFilter} onChange={e => setDashGradeFilter(e.target.value)}
        className="bg-white border-2 border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold focus:outline-none">
        <option value="">ทุกสายชั้น</option>
        {dashGradeOptions.map(g => <option key={g} value={g}>{gradeLevelName(g)}</option>)}
      </select>
      <span className="text-xs font-bold text-slate-400">{teacherHoursList.length} คน · รวม {filteredTotalHours} คาบ</span>
    </div>
  </div>
  <p className="text-[11px] text-slate-400 mb-3">💡 คลิกชื่อครูเพื่อดูตารางสอนของครูคนนั้น</p>
  <div className="space-y-1 max-h-[420px] overflow-y-auto pr-1">
    {teacherHoursList.map(({ teacher, hours }) => (
      <button key={teacher.id} onClick={() => setDashTeacherId(teacher.id)}
        className="w-full flex items-center gap-3 text-left rounded-lg px-1 py-1 hover:bg-slate-50 transition-colors">
        <span className="w-44 shrink-0 text-xs font-bold text-slate-600 truncate">{displayNameWithTitle(teacher)}</span>
        <div className="flex-1 bg-slate-100 rounded-full h-5 overflow-hidden">
          <div className="bg-blue-500 h-full rounded-full flex items-center justify-end pr-2 transition-all"
            style={{ width: `${Math.max(4, (hours / maxTeacherHours) * 100)}%` }}>
            {hours > 0 && <span className="text-white text-[10px] font-black">{hours}</span>}
          </div>
        </div>
      </button>
    ))}
    {teacherHoursList.length === 0 && <p className="text-center text-slate-400 text-sm py-6">ไม่พบครูในสายชั้นนี้</p>}
  </div>
</div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <h3 className="font-black text-slate-700 text-sm mb-4">📚 คาบสอนตามกลุ่มสาระ</h3>
        <div className="space-y-2">
          {subjectGroupList.map(([group, hours]) => (
            <div key={group} className="flex items-center gap-3">
              <span className="w-28 shrink-0 text-xs font-bold text-slate-600 truncate">{group}</span>
              <div className="flex-1 bg-slate-100 rounded-full h-5 overflow-hidden">
                <div className="bg-emerald-500 h-full rounded-full flex items-center justify-end pr-2"
                  style={{ width: `${Math.max(4, (hours / maxSubjectGroupHours) * 100)}%` }}>
                  <span className="text-white text-[10px] font-black">{hours}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <h3 className="font-black text-slate-700 text-sm mb-4">🏫 คาบสอนตามระดับชั้น</h3>
        <div className="space-y-2">
          {gradeHoursList.map(([grade, hours]) => (
            <div key={grade} className="flex items-center gap-3">
              <span className="w-28 shrink-0 text-xs font-bold text-slate-600 truncate">{grade}</span>
              <div className="flex-1 bg-slate-100 rounded-full h-5 overflow-hidden">
                <div className="bg-amber-500 h-full rounded-full flex items-center justify-end pr-2"
                  style={{ width: `${Math.max(4, (hours / maxGradeHours) * 100)}%` }}>
                  <span className="text-white text-[10px] font-black">{hours}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
)}
        </main>
      </div>

      <style jsx global>{`
        @media print {
          aside, .print\\:hidden { display: none !important; }
          body { font-size: 10px; }
          table { page-break-inside: avoid; }
        }
      `}</style>
    </div>
  );
}