// 📁 วางที่: app/api/admission/whoami/route.ts  [ใหม่]
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admission-server";

export const runtime = "nodejs";

/** หน้าสมัครใช้ถามว่าผู้ที่ล็อกอินอยู่เป็นเจ้าหน้าที่หรือไม่ (เพื่อเปิดโหมดทดลองสมัคร) */
export async function POST(req: Request) {
  return NextResponse.json({ admin: !!(await requireAdmin(req)) });
}