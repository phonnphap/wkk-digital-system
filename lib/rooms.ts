// lib/rooms.ts
// ตัวช่วยร่วมเรื่องห้องเรียน: แปลงชื่อห้อง → ระดับ/สายชั้น (ชื่อเต็ม) และโหลดห้องหลักทั้งโรงเรียน
import type { createClient } from "@/lib/supabase/client";

type Sb = ReturnType<typeof createClient>;

export type Level = "kindergarten" | "primary" | "lower" | "upper" | "other";
export const LEVEL_ORDER: Level[] = ["kindergarten", "primary", "lower", "upper", "other"];
export const LEVEL_LABEL: Record<Level, string> = {
  kindergarten: "อนุบาล",
  primary: "ประถมศึกษา",
  lower: "มัธยมศึกษาตอนต้น (ม.1-3)",
  upper: "มัธยมศึกษาตอนปลาย (ม.4-6)",
  other: "อื่นๆ",
};

export type Room = {
  id: string;       // main classroom id (นักเรียนผูกกับ id นี้)
  name: string;     // ชื่อเดิมในฐานข้อมูล (ใช้กับ parseGrade ของระบบวันหยุด)
  fullName: string; // ชื่อเต็ม เช่น "ประถมศึกษาปีที่ 1/2"
  level: Level;
  grade: string;    // สายชั้นแบบเต็ม เช่น "ประถมศึกษาปีที่ 1"
};

// รองรับทั้งชื่อย่อ (อ./ป./ม.) และชื่อเต็ม ที่อาจมีอยู่ในฐานข้อมูล แล้วแสดงผลเป็นชื่อเต็มเสมอ
//   อ.2/1 | อนุบาล 2/1 | อนุบาลปีที่ 2/1       → อนุบาลปีที่ 2/1
//   ป.1/2 | ประถม 1/2 | ประถมศึกษาปีที่ 1/2    → ประถมศึกษาปีที่ 1/2
//   ม.4/1 | มัธยม 4/1 | มัธยมศึกษาปีที่ 4/1    → มัธยมศึกษาปีที่ 4/1
export function parseRoom(raw: string): { level: Level; grade: string; fullName: string } {
  const n = raw.trim().replace(/\s+/g, "");
  const m = n.match(
    /^(อนุบาลปีที่|อนุบาล|อ|ประถมศึกษาปีที่|ประถม|ป|มัธยมศึกษาปีที่|มัธยม|ม)\.?(\d+)(?:\/(\d+))?/
  );
  if (!m) return { level: "other", grade: raw.trim(), fullName: raw.trim() };

  const p = m[1];
  const num = Number(m[2]);
  const sub = m[3];

  let level: Level;
  let prefix: string;
  if (p.startsWith("อ")) {
    level = "kindergarten";
    prefix = "อนุบาลปีที่";
  } else if (p.startsWith("ป")) {
    level = "primary";
    prefix = "ประถมศึกษาปีที่";
  } else {
    level = num <= 3 ? "lower" : "upper";
    prefix = "มัธยมศึกษาปีที่";
  }
  const grade = `${prefix} ${num}`;
  return { level, grade, fullName: sub ? `${grade}/${sub}` : grade };
}

export async function loadRooms(
  sb: Sb
): Promise<{ rooms: Room[]; mainOf: Map<string, string>; error: string | null }> {
  const { data, error } = await sb.from("classrooms").select("id, room_name, student_room_id");
  if (error) return { rooms: [], mainOf: new Map(), error: error.message };

  type Row = { id: string; room_name: string; student_room_id: string | null };
  const rows = (data ?? []) as Row[];

  // นักเรียนผูกกับ "ห้องหลัก" (student_room_id ?? id) → รวมห้องซ้ำข้ามเทอมให้เหลือห้องเดียว
  const mainOf = new Map<string, string>();
  const nameOf = new Map<string, string>();
  for (const c of rows) {
    const main = c.student_room_id ?? c.id;
    mainOf.set(c.id, main);
    if (c.id === main) nameOf.set(main, c.room_name.trim());
  }
  for (const c of rows) {
    const main = c.student_room_id ?? c.id;
    if (!nameOf.has(main)) nameOf.set(main, c.room_name.trim());
  }

  const rooms: Room[] = [...new Set(mainOf.values())].map((id) => {
    const name = nameOf.get(id) ?? "-";
    return { id, name, ...parseRoom(name) };
  });
  rooms.sort((a, b) => {
    const l = LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level);
    return l !== 0 ? l : a.fullName.localeCompare(b.fullName, "th", { numeric: true });
  });

  return { rooms, mainOf, error: null };
}