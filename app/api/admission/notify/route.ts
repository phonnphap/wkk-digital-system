// 📁 วางที่: app/api/admission/notify/route.ts  [ใหม่]
import { NextResponse } from "next/server";
import { db, requireAdmin } from "@/lib/admission-server";
import { sendAdmissionEmail, NOTIFY_EVENTS, type NotifyEvent } from "@/lib/admission-notify";

export const runtime = "nodejs";

/** เจ้าหน้าที่สั่งส่งอีเมลแจ้งผู้ปกครอง (ผู้รับ/เนื้อหาถูกกำหนดจากข้อมูลในฐานข้อมูลเท่านั้น ผู้เรียกกำหนดได้แค่ id กับประเภทเหตุการณ์) */
export async function POST(req: Request) {
  if (!(await requireAdmin(req))) return NextResponse.json({ ok: false, error: "ไม่มีสิทธิ์" }, { status: 401 });
  const { applicationId, event } = await req.json().catch(() => ({}));
  if (!applicationId || !NOTIFY_EVENTS.includes(event)) return NextResponse.json({ ok: false, error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });

  const { data: app } = await db.from("admission_applications").select("*").eq("id", applicationId).maybeSingle();
  if (!app) return NextResponse.json({ ok: false, error: "ไม่พบใบสมัคร" }, { status: 404 });

  const origin = (process.env.NEXT_PUBLIC_SITE_URL || "").trim().replace(/\/+$/, "") || new URL(req.url).origin;
  const r = await sendAdmissionEmail(app, event as NotifyEvent, origin);
  if (r.ok) await db.from("admission_applications").update({ last_notified_at: new Date().toISOString(), last_notified_status: event }).eq("id", app.id);
  return NextResponse.json({ ok: r.ok, error: r.reason, line_id: app.line_id ?? null });
}
