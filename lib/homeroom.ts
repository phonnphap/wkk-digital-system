import type { SupabaseClient } from "@supabase/supabase-js";

const TEACHER_TABLE = "users";

export type HRTeacher = { id: string; name: string; phone: string | null };
export type HRClassroom = { id: string; name: string; grade: string; teachers: HRTeacher[] };
export type DirTeacher = {
  id: string; name: string; nick: string | null; position: string | null;
  phone: string | null; rooms: string[];
};

// เรียงชั้น: อ. -> ป. -> ม. แล้วตามเลขชั้น
const LEVEL_ORDER: Record<string, number> = { "อ": 0, "ป": 1, "ม": 2 };
export function gradeRank(g: string) {
  const m = g.match(/^([ก-ฮ])\.?\s*(\d+)/);
  if (!m) return 9999;
  return (LEVEL_ORDER[m[1]] ?? 9) * 100 + Number(m[2]);
}
const cmpTh = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });

function teacherName(t: any): string {
  return (
    (t.full_name ?? "").trim() ||
    `${t.title ?? ""}${t.first_name ?? ""} ${t.last_name ?? ""}`.trim() ||
    (t.nick_name ?? "").trim() ||
    "(ไม่ระบุชื่อ)"
  );
}

const TEACHER_COLS = "id, full_name, first_name, last_name, title, nick_name, phone, position";

export async function loadClassrooms(sb: SupabaseClient, opts: { id?: string } = {}): Promise<HRClassroom[]> {
  const cols = "id, room_name, room_number, grade_group, homeroom_teacher_id, homeroom_teacher_2_id, academic_year_id, created_at";

  let rows: any[] = [];
  if (opts.id) {
    const { data, error } = await sb.from("classrooms").select(cols).eq("id", opts.id);
    if (error) throw error;
    rows = data ?? [];
  } else {
    const { data, error } = await sb
      .from("classrooms")
      .select(cols)
      .order("created_at", { ascending: false }) // ใหม่สุดมาก่อน = เทอม 2 มาก่อนเทอม 1
      .limit(3000);
    if (error) throw error;

    // ตัดซ้ำตามชื่อห้อง: เจอชื่อแรกสุด (ใหม่สุด) ก็ใช้อันนั้น
    const seen = new Map<string, any>();
    for (const r of data ?? []) {
      const key = String(r.room_name ?? `#${r.id}`).trim();
      if (!seen.has(key)) seen.set(key, r);
    }
    rows = [...seen.values()];
  }

  const ids = [...new Set(rows.flatMap(r => [r.homeroom_teacher_id, r.homeroom_teacher_2_id]).filter(Boolean))] as string[];

  const tmap = new Map<string, HRTeacher>();
  if (ids.length) {
    const { data, error } = await sb.from(TEACHER_TABLE).select(TEACHER_COLS).in("id", ids);
    if (error) throw error;
    for (const t of data ?? []) tmap.set(t.id, { id: t.id, name: teacherName(t), phone: t.phone ?? null });
  }

  return rows
    .map(r => {
      const name: string = String(r.room_name ?? `ห้อง ${r.room_number}`).trim();
      const grade = name.includes("/") ? name.split("/")[0].trim() : (r.grade_group ?? name);
      const teachers = [r.homeroom_teacher_id, r.homeroom_teacher_2_id]
        .map((id: string | null) => (id ? tmap.get(id) : undefined))
        .filter(Boolean) as HRTeacher[];
      return { id: r.id, name, grade, teachers };
    })
    .sort((a, b) => gradeRank(a.grade) - gradeRank(b.grade) || cmpTh(a.name, b.name));
}

// รายชื่อครู/บุคลากรทั้งหมดที่ยังทำงานอยู่ (ใช้ค้นหา) พร้อมห้องที่เป็นครูประจำชั้น
export async function loadTeacherDirectory(sb: SupabaseClient, rooms: HRClassroom[]): Promise<DirTeacher[]> {
  const { data, error } = await sb
    .from(TEACHER_TABLE)
    .select(`${TEACHER_COLS}, left_date, is_active`)
    .or("is_active.is.null,is_active.eq.true")
    .limit(2000);
  if (error) throw error;

  const today = new Date().toISOString().slice(0, 10);
  const roomsOf = new Map<string, string[]>();
  for (const r of rooms) for (const t of r.teachers) roomsOf.set(t.id, [...(roomsOf.get(t.id) ?? []), r.name]);

  return (data ?? [])
    .filter((t: any) => !t.left_date || t.left_date > today)
    .map((t: any) => ({
      id: t.id as string,
      name: teacherName(t),
      nick: (t.nick_name ?? "").trim() || null,
      position: (t.position ?? "").trim() || null,
      phone: (t.phone ?? null) as string | null,
      rooms: roomsOf.get(t.id) ?? [],
    }))
    .filter(t => t.name !== "(ไม่ระบุชื่อ)")
    .sort((a, b) => cmpTh(a.name, b.name));
}

// ใช้ตอนแจ้งเตือนโดยระบุครูตรง ๆ (ไม่ผ่านห้อง)
export async function loadTeachersByIds(sb: SupabaseClient, ids: string[]): Promise<{ id: string; name: string }[]> {
  if (!ids.length) return [];
  const { data, error } = await sb.from(TEACHER_TABLE).select(TEACHER_COLS).in("id", ids);
  if (error) throw error;
  return (data ?? []).map((t: any) => ({ id: t.id as string, name: teacherName(t) }));
}