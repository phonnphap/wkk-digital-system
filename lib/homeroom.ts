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

// หาปีการศึกษาปัจจุบัน: 1) env  2) academic_years.is_current  3) ไม่รู้ -> ไม่กรองปี
async function currentYearId(sb: SupabaseClient): Promise<string | null> {
  if (process.env.CURRENT_ACADEMIC_YEAR_ID) return process.env.CURRENT_ACADEMIC_YEAR_ID;
  try {
    const { data, error } = await sb.from("academic_years").select("id").eq("is_current", true).limit(1).maybeSingle();
    if (!error && data?.id) return data.id as string;
  } catch { /* ไม่มีตาราง/คอลัมน์นี้ ก็ข้าม */ }
  return null;
}

export async function loadClassrooms(sb: SupabaseClient, opts: { id?: string } = {}): Promise<HRClassroom[]> {
  const cols = "id, room_name, room_number, grade_group, homeroom_teacher_id, homeroom_teacher_2_id, academic_year_id, created_at";

  let rows: any[] = [];
  if (opts.id) {
    const { data, error } = await sb.from("classrooms").select(cols).eq("id", opts.id);
    if (error) throw error;
    rows = data ?? [];
  } else {
    const yearId = await currentYearId(sb);
    const fetchRows = async (withYear: boolean) => {
      let q = sb.from("classrooms").select(cols).order("created_at", { ascending: false }).limit(3000);
      if (withYear && yearId) q = q.eq("academic_year_id", yearId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    };
    rows = await fetchRows(true);
    if (yearId && rows.length === 0) rows = await fetchRows(false);

    // ถ้าชื่อห้องซ้ำกัน (หลายปี) เลือกอันที่มีครูประจำชั้นก่อน แล้วค่อยเอาอันใหม่สุด
    const best = new Map<string, { r: any; score: number }>();
    for (const r of rows) {
      const key = String(r.room_name ?? `#${r.id}`).trim();
      const score = (r.homeroom_teacher_id ? 1 : 0) + (r.homeroom_teacher_2_id ? 1 : 0);
      const cur = best.get(key);
      if (!cur || score > cur.score) best.set(key, { r, score });
    }
    rows = [...best.values()].map(v => v.r);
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