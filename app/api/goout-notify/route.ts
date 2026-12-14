// app/api/goout-notify/route.ts — รูปแบบเดียวกับ /api/leave-notify
import { NextRequest, NextResponse } from "next/server";
import { admin } from "@/lib/leave-server";
import { notifyGooutTeams, gradeHeadsOfRequester, GOOUT_APPROVER_2_EMAIL, GOOUT_APPROVER_3_EMAIL, type GooutEvent } from "@/lib/goout-server";

const no = (error?: string, status = 403) => NextResponse.json({ ok: false, error }, { status });

async function send(outId: string, event: GooutEvent, slot?: 1 | 2 | 3, reason?: string) {
  try {
    const sent = await notifyGooutTeams(outId, event, slot, reason);
    return NextResponse.json({ ok: true, sent });
  } catch (e: any) {
    console.error("[goout-notify]", e);
    return NextResponse.json({ ok: false, error: e?.message ?? String(e) }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  const jwt = req.headers.get("authorization")?.replace("Bearer ", "");
  const { data: { user } } = await admin.auth.getUser(jwt ?? "");
  if (!user?.email) return no(undefined, 401);
  const email = user.email.toLowerCase();

  const { outId, event, slot, reason } = await req.json().catch(() => ({} as any));
  const { data: row } = await admin.from("out_requests").select("*").eq("id", outId).maybeSingle();
  const out: any = row;
  if (!out) return no("ไม่พบคำขอ", 404);
  const { data: me } = await admin.from("users").select("id,role,email").ilike("email", email).maybeSingle();
  if (!me) return no();
  const isOwner = out.user_id === (me as any).id;

  // ── ส่ง / แก้ไข / ยกเลิก: เจ้าของคำขอเท่านั้น ──
  if (["submitted", "edited", "cancelled"].includes(event)) {
    if (!isOwner) return no();
    return send(outId, event);
  }

  const { data: requester } = await admin.from("users").select("id,grade_level").eq("id", out.user_id).maybeSingle();
  const heads = requester ? await gradeHeadsOfRequester(requester as any) : [];
  const isHead = heads.some(h => h.id === (me as any).id);

  // ── จัดสอนแทน: เจ้าของ / หัวหน้าสายชั้นของผู้ขอ / รอง ผอ. / ผอ. / admin ──
  if (event === "substituted") {
    const ok = isOwner || isHead || [GOOUT_APPROVER_2_EMAIL, GOOUT_APPROVER_3_EMAIL].includes(email) || ((me as any).role ?? "").toLowerCase().includes("admin");
    if (!ok) return no();
    return send(outId, "substituted");
  }

  // ── อนุมัติ / ไม่อนุมัติ (กดในเว็บ) ──
  if (event === "approved" || event === "rejected") {
    const s = Number(slot) as 1 | 2 | 3;
    if (![1, 2, 3].includes(s)) return no(undefined, 400);
    const isApprover = s === 1 ? isHead : s === 2 ? email === GOOUT_APPROVER_2_EMAIL : email === GOOUT_APPROVER_3_EMAIL;
    if (!isApprover) return no("ไม่ใช่ผู้อนุมัติลำดับนี้");
    if (out[`approver_${s}_status`] !== event) return no("สถานะใน DB ไม่ตรง", 409);
    return send(outId, event, s, reason);
  }
  return no(undefined, 400);
}