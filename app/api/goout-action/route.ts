// app/api/goout-action/route.ts
// Power Automate เรียกที่นี่ เมื่อผู้อนุมัติกดปุ่ม ✅/❌ บนการ์ดใน Teams
// ตรวจสิทธิ์ด้วยรหัสลับ x-flow-secret + ตรวจว่าอีเมลเป็นผู้อนุมัติลำดับนั้นจริง (เหมือนกดในเว็บทุกประการ)
//
// ต้องตั้ง env:  FLOW_ACTION_SECRET (สุ่มยาวๆ ตั้งเอง — ใส่ค่าเดียวกันใน header ของ flow)
// หมายเหตุ: ตอบ HTTP 200 เสมอ (พร้อม ok:true/false) เพราะ flow จะหยุดทำงานถ้า HTTP action ได้ 4xx/5xx
import { NextRequest, NextResponse } from "next/server";
import { admin } from "@/lib/leave-server";
import {
  gradeHeadsOfRequester, notifyGooutTeams, SITE_URL,
  GOOUT_APPROVER_2_EMAIL, GOOUT_APPROVER_3_EMAIL,
} from "@/lib/goout-server";
import { notifyApproved, notifyRejected, type UserProfile } from "@/lib/goout-core";

const reply = (ok: boolean, message: string) => NextResponse.json({ ok, message });

export async function POST(req: NextRequest) {
  const secret = process.env.FLOW_ACTION_SECRET;
  if (!secret || req.headers.get("x-flow-secret") !== secret) {
    return NextResponse.json({ ok: false, message: "unauthorized" }, { status: 401 });
  }

  const b = await req.json().catch(() => ({} as any));
  const outId = String(b.outId ?? "");
  const slot = Number(b.slot) as 1 | 2 | 3;
  const decision = b.decision as "approved" | "rejected";
  const email = String(b.approverEmail ?? "").toLowerCase().trim();
  // เหตุผลส่งมาเป็น base64 (กัน JSON พังจากเครื่องหมายคำพูดในข้อความของผู้ใช้)
  const reason = b.reasonB64 ? Buffer.from(String(b.reasonB64), "base64").toString("utf8").trim() : "";

  if (!outId || ![1, 2, 3].includes(slot) || !["approved", "rejected"].includes(decision) || !email) {
    return reply(false, "❌ ข้อมูลที่ส่งมาไม่ครบ");
  }

  const { data: row } = await admin.from("out_requests").select("*").eq("id", outId).maybeSingle();
  const r: any = row;
  if (!r) return reply(false, "❌ ไม่พบคำขอนี้ (อาจถูกลบหรือยกเลิกไปแล้ว)");

  const { data: me } = await admin.from("users").select("id,email,signature_url").ilike("email", email).maybeSingle();
  if (!me) return reply(false, "❌ ไม่พบบัญชีของคุณในระบบ");

  // ── ตรวจสิทธิ์ตามลำดับ ──
  let eligible = false;
  if (slot === 2) eligible = email === GOOUT_APPROVER_2_EMAIL;
  else if (slot === 3) eligible = email === GOOUT_APPROVER_3_EMAIL;
  else {
    const { data: requester } = await admin.from("users").select("id,grade_level").eq("id", r.user_id).maybeSingle();
    const heads = requester ? await gradeHeadsOfRequester(requester as any) : [];
    eligible = heads.some(h => h.id === (me as any).id);
  }
  if (!eligible) return reply(false, "❌ คุณไม่ใช่ผู้อนุมัติลำดับนี้ของคำขอนี้");

  // ── ตรวจสถานะ ──
  if (r.status !== "pending") {
    const t = r.status === "approved" ? "อนุญาตแล้ว" : r.status === "rejected" ? "ไม่อนุญาตแล้ว" : r.status === "cancelled" ? "ถูกยกเลิกแล้ว" : "ไม่อยู่ในสถานะรออนุมัติ";
    return reply(false, `ℹ️ คำขอนี้${t}`);
  }
  if (r[`approver_${slot}_status`] !== "pending") return reply(false, "ℹ️ มีผู้ดำเนินการรายการนี้ไปแล้ว");
  if ((slot === 2 && r.approver_1_status !== "approved") || (slot === 3 && r.approver_2_status !== "approved")) {
    return reply(false, "⏳ ยังไม่ถึงลำดับของคุณ — ระบบจะส่งปุ่มให้อีกครั้งหลังขั้นก่อนหน้าอนุญาต");
  }

  const now = new Date().toISOString();
  const upd: any = { [`approver_${slot}_status`]: decision, [`approver_${slot}_id`]: (me as any).id, [`approver_${slot}_at`]: now };
  let final = false;

  if (decision === "approved") {
    const sig = (me as any).signature_url as string | null;
    if (slot !== 3 && !sig) {
      return reply(false, `⚠️ คุณยังไม่มีลายเซ็นในระบบ กรุณาเข้า ${SITE_URL}/goout เพื่อเพิ่มลายเซ็นแล้วกดอนุญาตที่เว็บ`);
    }
    upd[`approver_${slot}_signature`] = sig ?? "";
    let s3ok = slot === 3 || r.approver_3_status === "approved" || !r.approver_3_id;
    if (slot === 2 && r.approver_3_id) { // รองฝ่ายบุคคลอนุญาต → ผอ.อนุญาตอัตโนมัติ (เหมือนระบบลา)
      const { data: d } = await admin.from("users").select("signature_url").eq("id", r.approver_3_id).maybeSingle();
      upd.approver_3_status = "approved"; upd.approver_3_signature = (d as any)?.signature_url ?? ""; upd.approver_3_at = now;
      s3ok = true;
    }
    const s1 = slot === 1 || r.approver_1_status === "approved";
    const s2 = slot === 2 || r.approver_2_status === "approved";
    if (s1 && s2 && s3ok) { upd.status = "approved"; final = true; }
  } else {
    if (!reason) return reply(false, "⚠️ กรุณาระบุเหตุผลเมื่อไม่อนุญาต — กดปุ่มจากข้อความใหม่หรือดำเนินการในเว็บ " + SITE_URL + "/goout");
    upd[`approver_${slot}_note`] = reason; upd.reject_reason = reason; upd.status = "rejected";
  }

  // กันกดซ้ำพร้อมกัน: อัปเดตเฉพาะเมื่อขั้นนี้ยัง pending
  const { data: updated, error } = await (admin.from("out_requests") as any)
    .update(upd).eq("id", outId).eq(`approver_${slot}_status`, "pending").select("id");
  if (error) return reply(false, "❌ บันทึกไม่สำเร็จ: " + error.message);
  if (!updated?.length) return reply(false, "ℹ️ มีผู้ดำเนินการรายการนี้ไปแล้ว");

  // ── แจ้งเตือนต่อ (ไม่ให้ error ตรงนี้ทำให้การอนุมัติล้ม) ──
  try {
    const { data: ts } = await admin.from("users").select("id,title,first_name,last_name,email,role,grade_level,extra_roles");
    const teachers = (ts ?? []) as unknown as UserProfile[];
    const requester = teachers.find(t => t.id === r.user_id);
    const full = { ...r, ...upd };
    if (decision === "rejected") {
      await (admin.from("substitution_records") as any).update({ status: "cancelled" }).eq("out_request_id", outId);
      if (requester) await notifyRejected(full, requester, teachers, reason);
      await notifyGooutTeams(outId, "rejected", slot, reason);
    } else if (final) {
      if (requester) await notifyApproved(full, requester, teachers); // อีเมล → ผู้ขอ + หัวหน้าสายชั้น
      await notifyGooutTeams(outId, "approved", slot);                // Teams → ผู้ขอ + หัวหน้าสายชั้น
    } else if (slot === 1) {
      await notifyGooutTeams(outId, "approved", 1);                   // ส่งการ์ดปุ่มต่อให้รองฝ่ายบุคคล
    }
  } catch (e) { console.warn("[goout-action notify]", e); }

  return reply(true,
    decision === "rejected" ? "❌ บันทึกการไม่อนุญาตแล้ว — แจ้งผู้ขอและหัวหน้าสายชั้นเรียบร้อย"
    : final ? "✅ อนุญาตเรียบร้อย (ผอ.อนุญาตอัตโนมัติ) — แจ้งผู้ขอและหัวหน้าสายชั้นแล้ว"
    : "✅ อนุญาตแล้ว — ส่งต่อให้รองผู้อำนวยการฝ่ายบุคคลพิจารณา");
}