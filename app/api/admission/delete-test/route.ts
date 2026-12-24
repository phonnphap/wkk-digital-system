// 📁 วางที่: app/api/admission/delete-test/route.ts  [ใหม่]
import { NextResponse } from "next/server";
import { db, requireAdmin, graphToken, odUrl, safe } from "@/lib/admission-server";
import { folderFor } from "@/lib/admission-config";

export const runtime = "nodejs";
export const maxDuration = 60;

/** ลบใบสมัครทดสอบ (is_test = true) ทั้งหมด พร้อมโฟลเดอร์เอกสารใน OneDrive — เฉพาะเจ้าหน้าที่ */
export async function POST(req: Request) {
  if (!(await requireAdmin(req))) return NextResponse.json({ ok: false, error: "ไม่มีสิทธิ์" }, { status: 401 });
  const { data: apps } = await db.from("admission_applications").select("id,application_no,first_name,last_name,level,program,zone").eq("is_test", true);
  const list = apps ?? [];
  const token = list.length ? await graphToken() : "";
  let files = 0;
  for (const a of list) {
    const folder = `${folderFor(a.level, a.program, a.zone)}/${a.application_no}_${safe(a.first_name)}_${safe(a.last_name)}`;
    try {
      const r = await fetch(odUrl(folder), { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      if (r.ok || r.status === 404) files++;
    } catch { /* ข้าม — ลบแถวในฐานข้อมูลต่อ */ }
  }
  if (list.length) await db.from("admission_applications").delete().in("id", list.map((a) => a.id));
  return NextResponse.json({ ok: true, deleted: list.length, folders: files });
}