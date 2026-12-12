// app/api/goout-notify/route.ts — รูปแบบเดียวกับ /api/leave-notify
import { NextRequest, NextResponse } from "next/server";
import { admin } from "@/lib/leave-server";
import {
  notifyGooutTeams, pingGooutFlow, gradeHeadsOfRequester,
  GOOUT_APPROVER_2_EMAIL, GOOUT_APPROVER_3_EMAIL, type GooutEvent,
} from "@/lib/goout-server";

const forbid = (error?: string, status = 403) => NextResponse.json({ ok: false, error }, { status });

/** ส่งเข้า flow และรายงานผลจริง (เดิมกลืน error ทำให้มองไม่ออกว่าพังตรงไหน) */
async function send(outId: string, event: GooutEvent, slot?: 1 | 2 | 3, reason?: string) {
  try {
    const sent = await notifyGooutTeams(outId, event, slot, reason);
    console.log(`[goout-notify] ${event} → flow ok, recipients=${sent}`);
    return NextResponse.json({ ok: true, sent });
  } catch (e: any) {
    console.error("[goout-notify] flow error:", e);
    return NextResponse.json({ ok: false, error: e?.message ?? String(e) }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));

  // ── ping จาก cron: กัน flow ถูกปิดเพราะไม่ถูกเรียก 90 วัน ──
  if (body.event === "ping") {
    if (!process.env.CRON_SECRET || req.headers.get("x-cron-secret") !== process.env.CRON_SECRET) return forbid(undefined, 401);
    try { await pingGooutFlow(); return NextResponse.json({ ok: true }); }
    catch (e: any) { console.error("[goout-notify ping]", e); return NextResponse.json({ ok: false, error: e?.message }, { status: 502 }); }
  }

  const jwt = req.headers.get("authorization")?.replace("Bearer ", "");
  const { data: { user } } = await admin.auth.getUser(jwt ?? "");
  if (!user?.email) return forbid(undefined, 401);
  const email = user.email.toLowerCase();

  const { outId, event, slot, reason } = body as { outId: string; event: GooutEvent; slot?: number; reason?: string };
  const { data: row } = await admin.from("out_requests").select("*").eq("id", outId).maybeSingle();
  const out: any = row;
  if (!out) return forbid("not found", 404);
  const { data: me } = await admin.from("users").select("id,role,email,grade_level,extra_roles").eq("email", user.email).maybeSingle();
  if (!me) return forbid();
  const isOwner = out.user_id === (me as any).id;

  // ── ส่ง / แก้ไข / ยกเลิก: เจ้าของคำขอเท่านั้น ──
  if (["submitted", "edited", "cancelled"].includes(event)) {
    if (!isOwner) return forbid();
    return send(outId, event);
  }

  // ── จัดสอนแทน: เจ้าของ / หัวหน้าสายชั้นของผู้ขอ / รอง ผอ. / ผอ. / admin ──
  if (event === "substituted") {
    const { data: requester } = await admin.from("users").select("id,grade_level").eq("id", out.user_id).maybeSingle();
    const heads = requester ? await gradeHeadsOfRequester(requester as any) : [];
    const ok = isOwner
      || heads.some(h => h.id === (me as any).id)
      || [GOOUT_APPROVER_2_EMAIL, GOOUT_APPROVER_3_EMAIL].includes(email)
      || ((me as any).role ?? "").toLowerCase().includes("admin");
    if (!ok) return forbid();
    return send(outId, "substituted");
  }

  // ── อนุมัติ / ไม่อนุมัติ ──
  if (event === "approved" || event === "rejected") {
    const s = Number(slot) as 1 | 2 | 3;
    if (![1, 2, 3].includes(s)) return forbid(undefined, 400);

    // ผู้เรียกต้องเป็นผู้อนุมัติลำดับนี้ (ขั้น 1 = หัวหน้าสายชั้นของผู้ขอ · ขั้น 2/3 = อีเมลประจำตำแหน่ง)
    let isApprover = false;
    if (s === 2) isApprover = email === GOOUT_APPROVER_2_EMAIL;
    else if (s === 3) isApprover = email === GOOUT_APPROVER_3_EMAIL;
    else {
      const { data: requester } = await admin.from("users").select("id,grade_level").eq("id", out.user_id).maybeSingle();
      const heads = requester ? await gradeHeadsOfRequester(requester as any) : [];
      isApprover = heads.some(h => h.id === (me as any).id);
    }
    if (!isApprover) return forbid("ไม่ใช่ผู้อนุมัติลำดับนี้");

    // สถานะใน DB ต้องตรงกับที่แจ้งมา (กันยิงแจ้งเตือนปลอม)
    if (out[`approver_${s}_status`] !== event) return forbid("สถานะใน DB ไม่ตรง", 409);
    // approved: แจ้งเมื่ออนุมัติครบ (→ ผู้ขอ + หัวหน้าสาย) หรือเมื่อหัวหน้าสายอนุมัติขั้น 1 (→ ส่งการ์ดปุ่มให้รองฝ่ายบุคคล)
    if (event === "approved" && out.status !== "approved" && s !== 1) return NextResponse.json({ ok: true, skipped: "not final" });

    return send(outId, event, s, reason);
  }

  return forbid(undefined, 400);
}