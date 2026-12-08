import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js"; // TODO: ใช้ client เดียวกับ route อื่นของคุณ
import { loadClassrooms } from "@/lib/homeroom";

const PHOTO_BUCKET = "visitor-photos";      // TODO: ใช้ bucket เดียวกับที่ route /api/visitors/guard เก็บรูปอยู่ (หรือสร้างใหม่แบบ Private)
const PHOTO_URL_SECONDS = 7 * 24 * 3600;    // ลิงก์รูปในการ์ด Teams ใช้ได้ 7 วัน

const ipHits = new Map<string, number[]>();
const roomLast = new Map<string, number>();

function limited(ip: string, roomId: string) {
  const now = Date.now();
  const hits = (ipHits.get(ip) ?? []).filter(t => now - t < 10 * 60_000);
  if (hits.length >= 3) return "ส่งบ่อยเกินไป กรุณารอสักครู่ หรือแจ้ง รปภ.";
  if (now - (roomLast.get(roomId) ?? 0) < 60_000) return "ห้องนี้เพิ่งถูกแจ้งไปแล้ว กรุณารอครูสักครู่";
  hits.push(now); ipHits.set(ip, hits); roomLast.set(roomId, now);
  return null;
}

// TODO: ถ้าคุณมีฟังก์ชันส่ง Teams อยู่แล้ว (ตัวที่ route /api/visitors ใช้) ให้เรียกตัวนั้นแทนฟังก์ชันนี้
async function sendTeams(card: any): Promise<{ ok: boolean; reason?: string }> {
  const url = process.env.TEAMS_WEBHOOK_URL; // TODO: ใช้ชื่อ env เดิมของคุณ
  if (!url) return { ok: false, reason: "ยังไม่ได้ตั้งค่า Teams webhook" };
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "message",
      attachments: [{ contentType: "application/vnd.microsoft.card.adaptive", content: card }],
    }),
  });
  return res.ok ? { ok: true } : { ok: false, reason: `Teams ตอบ ${res.status}` };
}

export async function POST(req: NextRequest) {
  const fd = await req.formData().catch(() => null);
  if (!fd) return NextResponse.json({ ok: false, error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });

  let body: any = {};
  try { body = JSON.parse(String(fd.get("data") ?? "{}")); } catch { /* ignore */ }

  const classroomId = String(body?.classroom_id ?? "");
  const visitor = String(body?.visitor_name ?? "").trim().slice(0, 100);
  const purpose = String(body?.purpose ?? "").trim().slice(0, 300);
  const student = String(body?.student_name ?? "").trim().slice(0, 100);
  const teacherIds: string[] = Array.isArray(body?.teacher_ids) ? body.teacher_ids.map(String) : [];
  if (!classroomId || !visitor || !purpose) {
    return NextResponse.json({ ok: false, error: "ข้อมูลไม่ครบ" }, { status: 400 });
  }

  const photo = fd.get("photo");
  if (photo instanceof File) {
    if (!photo.type.startsWith("image/")) return NextResponse.json({ ok: false, error: "ไฟล์รูปไม่ถูกต้อง" }, { status: 400 });
    if (photo.size > 3 * 1024 * 1024) return NextResponse.json({ ok: false, error: "รูปใหญ่เกินไป" }, { status: 400 });
  }

  const isGuard = req.headers.get("x-guard-key") === process.env.GUARD_PIN; // TODO: ใช้วิธีตรวจรหัสเดิม
  if (!isGuard) {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const lim = limited(ip, classroomId);
    if (lim) return NextResponse.json({ ok: false, error: lim }, { status: 429 });
  }

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

  let c: { name: string; teachers: { id: string; name: string }[] };
  try {
    const [room] = await loadClassrooms(sb, { id: classroomId });
    if (!room) return NextResponse.json({ ok: false, error: "ไม่พบห้องเรียน" }, { status: 404 });
    c = room;
  } catch {
    return NextResponse.json({ ok: false, error: "โหลดข้อมูลห้องไม่สำเร็จ" }, { status: 500 });
  }

  // เลือกเฉพาะครูที่ผู้ใช้กดเลือก (ถ้าไม่ได้ส่งมา = ทุกคน)
  const chosen = teacherIds.length ? c.teachers.filter(t => teacherIds.includes(t.id)) : c.teachers;
  const teacherNames = chosen.map(t => t.name).join(", ") || "-";

  // อัปโหลดรูป -> ทำลิงก์ชั่วคราวให้ Teams แสดง
  let photoUrl: string | null = null;
  let warning = "";
  if (photo instanceof File) {
    try {
      const path = `teacher-notify/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.jpg`;
      const buf = Buffer.from(await photo.arrayBuffer());
      const up = await sb.storage.from(PHOTO_BUCKET).upload(path, buf, { contentType: "image/jpeg" });
      if (up.error) throw up.error;
      const { data: s, error: se } = await sb.storage.from(PHOTO_BUCKET).createSignedUrl(path, PHOTO_URL_SECONDS);
      if (se || !s?.signedUrl) throw se ?? new Error("no url");
      photoUrl = s.signedUrl;
    } catch (e) {
      console.error("notify-teacher photo:", e);
      warning = "แนบรูปไม่สำเร็จ (ส่งแจ้งเตือนโดยไม่มีรูป)";
    }
  }

  const time = new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

  const facts = [
    { title: "ผู้มาติดต่อ", value: visitor },
    { title: "ติดต่อครู", value: teacherNames },
    ...(student ? [{ title: "มาพบนักเรียน", value: student }] : []),
    { title: "เรื่อง", value: purpose },
    { title: "แจ้งโดย", value: isGuard ? "รปภ. (ป้อมยาม)" : "ผู้มาติดต่อ (สแกน QR)" },
    { title: "เวลา", value: `${time} น.` },
  ];

  const card: any = {
    $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
    type: "AdaptiveCard",
    version: "1.4",
    msteams: { width: "Full" },
    body: [
      { type: "TextBlock", size: "Large", weight: "Bolder", wrap: true, text: `🔔 มีผู้มาติดต่อ ${c.name}` },
      { type: "FactSet", facts },
      ...(photoUrl ? [{ type: "Image", url: photoUrl, size: "Large", altText: "รูปผู้มาติดต่อ" }] : []),
    ],
    ...(photoUrl ? { actions: [{ type: "Action.OpenUrl", title: "เปิดรูปเต็ม", url: photoUrl }] } : {}),
  };

  const n = await sendTeams(card);
  if (!n.ok) return NextResponse.json({ ok: false, error: n.reason ?? "ส่ง Teams ไม่สำเร็จ" }, { status: 502 });
  return NextResponse.json({ ok: true, ...(warning ? { warning } : {}) });
}