import type { SupabaseClient } from "@supabase/supabase-js";

const TEACHER_TABLE = "users";

export type HRTeacher = { id: string; name: string; phone: string | null };
export type HRClassroom = { id: string; name: string; grade: string; teachers: HRTeacher[] };

// เรียงชั้น: อ. -> ป. -> ม. แล้วตามเลขชั้น
const LEVEL_ORDER: Record<string, number> = { "อ": 0, "ป": 1, "ม": 2 };
export function gradeRank(g: string) {
  const m = g.match(/^([ก-ฮ])\.?\s*(\d+)/);
  if (!m) return 9999;
  return (LEVEL_ORDER[m[1]] ?? 9) * 100 + Number(m[2]);
}
const cmpTh = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });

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
    // ห้องที่มีแค่เทอม 1 จะถูกเก็บไว้ ห้องที่มีทั้งสองเทอมจะใช้ของเทอม 2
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
    const { data, error } = await sb
      .from(TEACHER_TABLE)
      .select("id, full_name, first_name, last_name, title, nick_name, phone")
      .in("id", ids);
    if (error) throw error;
    for (const t of data ?? []) {
      const name =
        (t.full_name ?? "").trim() ||
        `${t.title ?? ""}${t.first_name ?? ""} ${t.last_name ?? ""}`.trim() ||
        (t.nick_name ?? "").trim() ||
        "(ไม่ระบุชื่อ)";
      tmap.set(t.id, { id: t.id, name, phone: t.phone ?? null });
    }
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