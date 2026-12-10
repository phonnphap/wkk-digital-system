import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js"; // TODO: ใช้ client เดียวกับ route อื่นของคุณ
import { loadClassrooms, loadTeacherDirectory, gradeRank } from "@/lib/homeroom";

export async function GET(req: NextRequest) {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const isGuard = req.headers.get("x-guard-key") === process.env.GUARD_PIN; // TODO: ใช้วิธีตรวจรหัสเดิม

  try {
    const rooms = await loadClassrooms(sb);

    const map = new Map<string, any[]>();
    for (const c of rooms) {
      const list = map.get(c.grade) ?? [];
      list.push({
        id: c.id,
        name: c.name,
        teachers: c.teachers.map(t => ({ id: t.id, name: t.name, phone: isGuard ? t.phone : null })),
      });
      map.set(c.grade, list);
    }
    const grades = [...map]
      .map(([grade, classrooms]) => ({ grade, classrooms }))
      .sort((a, b) => gradeRank(a.grade) - gradeRank(b.grade));

    let teachers: any[] = [];
    try {
      const dir = await loadTeacherDirectory(sb, rooms);
      teachers = dir.map(t => ({ ...t, phone: isGuard ? t.phone : null }));
    } catch (e) {
      console.error("teacher directory:", e); // ค้นหาไม่ได้ แต่ส่วนเลือกชั้น/ห้องยังใช้ได้
    }

    return NextResponse.json({ grades, teachers });
  } catch (e: any) {
    console.error("homeroom:", e);
    return NextResponse.json({ error: e.message, hint: e.hint, details: e.details }, { status: 500 });
  }
}