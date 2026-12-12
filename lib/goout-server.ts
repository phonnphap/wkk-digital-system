// lib/goout-server.ts  (ฝั่งเซิร์ฟเวอร์เท่านั้น — เทียบเท่า notifyLeaveTeams ใน leave-server)
import { admin } from "@/lib/leave-server";

export type GooutEvent = "submitted" | "edited" | "approved" | "rejected" | "substituted" | "cancelled";

export const GOOUT_APPROVER_2_EMAIL = "titima@khienkhet.ac.th";
export const GOOUT_APPROVER_3_EMAIL = "thananut@khienkhet.ac.th";
export const SITE_URL = process.env.SITE_URL ?? "https://system.khienkhet.ac.th";

const nameOf = (u: any) => `${u?.title ?? ""}${u?.first_name ?? ""} ${u?.last_name ?? ""}`.replace(/\s+/g, " ").trim();
const thDate = (d: string) =>
  new Date(d).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bangkok" });
/** escape ให้ฝังใน JSON string ของ Adaptive Card ได้ (ขึ้นบรรทัดใหม่ = \n, เครื่องหมายคำพูด = \") */
const cardEsc = (s: string) => JSON.stringify(s).slice(1, -1);

/** หัวหน้าสายชั้นของผู้ขอ (ไม่นับผู้ขอเอง) */
export async function gradeHeadsOfRequester(requester: { id: string; grade_level?: string | null }) {
  if (!requester.grade_level) return [] as { id: string; email: string }[];
  const { data } = await admin.from("users").select("id,email,extra_roles")
    .eq("grade_level", requester.grade_level).neq("id", requester.id);
  return ((data ?? []) as any[]).filter(h => (h.extra_roles ?? []).includes("grade_head")) as { id: string; email: string }[];
}

async function postToFlow(payload: unknown) {
  const url = process.env.POWER_AUTOMATE_GOOUT_URL;
  if (!url) throw new Error("POWER_AUTOMATE_GOOUT_URL is not set");
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  if (!res.ok) throw new Error(`flow HTTP ${res.status}: ${await res.text().catch(() => "")}`);
}

/** ยิง ping ให้ flow นับว่ามีการทำงาน (กันถูกปิดเพราะไม่ถูกเรียก 90 วัน) */
export async function pingGooutFlow() {
  await postToFlow({ event: "ping", outId: "", title: "", message: "", cardTitle: "", cardMessage: "", recipients: [], approvers: [] });
}

type Approver = { email: string; slot: 1 | 2 | 3 };

/**
 * ส่งแจ้งเตือนเข้า flow
 *  - recipients = ข้อความธรรมดา (อ่านอย่างเดียว)
 *  - approvers  = การ์ดที่มีปุ่ม ✅ อนุญาต / ❌ ไม่อนุญาต + ช่องกรอกเหตุผล (flow จะเรียก /api/goout-action ต่อ)
 */
export async function notifyGooutTeams(outId: string, event: GooutEvent, slot?: 1 | 2 | 3, reason?: string): Promise<number> {
  const { data: r } = await admin.from("out_requests").select("*").eq("id", outId).maybeSingle();
  if (!r) throw new Error("out_request not found");
  const q: any = r;
  const { data: requester } = await admin.from("users")
    .select("id,title,first_name,last_name,email,grade_level").eq("id", q.user_id).maybeSingle();
  if (!requester) throw new Error("requester not found");

  const heads = await gradeHeadsOfRequester(requester as any);
  const headEmails = heads.map(h => h.email);

  const duties: any[] = q.duties ?? [];
  const unassigned = duties.filter(d => !d.substitute_teacher_id && !d.co_teacher_id).length;
  const lines = [
    nameOf(requester),
    `📅 ${thDate(q.request_date)} เวลา ${String(q.planned_start).slice(0, 5)}–${String(q.planned_end).slice(0, 5)} น. (${q.planned_hours} ชม.)`,
    `📍 ${q.destination}`,
    `📝 ${q.purpose}`,
    ...(duties.length ? [`📚 ภาระงาน ${duties.length} คาบ${unassigned ? ` (ยังไม่จัดครูสอนแทน ${unassigned} คาบ)` : ""}`] : []),
  ];
  const detail = lines.join("<br>");

  let recipients: (string | null | undefined)[] = [];
  let approvers: Approver[] = [];
  let title = ""; let message = detail;
  let cardTitle = ""; let cardMessage = lines.join("\n");

  switch (event) {
    case "submitted": case "edited": {
      title = event === "submitted" ? "🚪 มีคำขอออกนอกบริเวณโรงเรียน" : "✏️ มีการแก้ไขคำขอออกนอกโรงเรียน";
      cardTitle = title;
      if (q.approver_1_status === "pending" && heads.length) {
        // ลำดับ 1: หัวหน้าสายชั้นได้การ์ดมีปุ่ม · รองฝ่ายบุคคลได้ข้อความแจ้งให้ทราบก่อน (ปุ่มจะตามไปหลังหัวหน้าอนุมัติ)
        approvers = heads.map(h => ({ email: h.email, slot: 1 as const }));
        recipients = [GOOUT_APPROVER_2_EMAIL];
        message += `<br>⏳ รอหัวหน้าสายชั้นพิจารณาก่อน ระบบจะส่งปุ่มอนุญาตให้คุณถัดไป`;
      } else {
        approvers = [{ email: GOOUT_APPROVER_2_EMAIL, slot: 2 }]; // ไม่มีหัวหน้าสายชั้น → ข้ามไปรองฝ่ายบุคคลเลย
      }
      break;
    }
    case "approved": {
      if (q.status === "approved") { // อนุมัติครบ → แจ้งผู้ขอ + หัวหน้าสายชั้น
        recipients = [requester.email, ...headEmails];
        title = "✅ อนุญาตให้ออกนอกบริเวณโรงเรียนแล้ว";
        message += "<br>อย่าลืมกดบันทึกเวลา ออก/กลับ ในระบบ";
      } else if (slot === 1 && q.approver_2_status === "pending") { // หัวหน้าอนุมัติแล้ว → ส่งการ์ดให้รองฝ่ายบุคคล
        approvers = [{ email: GOOUT_APPROVER_2_EMAIL, slot: 2 }];
        cardTitle = "🚪 รอพิจารณา: ขอออกนอกบริเวณโรงเรียน";
        cardMessage += "\n✅ หัวหน้าสายชั้นอนุญาตแล้ว";
      } else return 0;
      break;
    }
    case "rejected":
      recipients = [requester.email, ...headEmails]; title = "❌ ไม่อนุญาตให้ออกนอกบริเวณโรงเรียน";
      message += `<br>เหตุผล: ${reason ?? q.reject_reason ?? "-"}`; break;
    case "cancelled":
      recipients = [requester.email, ...headEmails, GOOUT_APPROVER_2_EMAIL]; title = "🚫 ยกเลิกคำขอออกนอกโรงเรียน"; break;
    case "substituted": {
      const { data: subs } = await admin.from("substitution_records").select("substitute_teacher_id")
        .eq("out_request_id", outId).neq("status", "cancelled");
      const ids = Array.from(new Set(((subs ?? []) as any[]).map(s => s.substitute_teacher_id).filter(Boolean)));
      const { data: tu } = ids.length ? await admin.from("users").select("email").in("id", ids) : { data: [] as any[] };
      recipients = [...((tu ?? []) as any[]).map(t => t.email), requester.email, ...headEmails];
      title = "🔄 มีการจัดครูสอนแทน (ออกนอกโรงเรียน)"; break;
    }
  }
  const list = Array.from(new Set(recipients.filter(Boolean))) as string[];
  const total = list.length + approvers.length;
  if (total > 0) {
    await postToFlow({
      event, outId, title, message, cardTitle: cardEsc(cardTitle), cardMessage: cardEsc(cardMessage),
      recipients: list, approvers,
    });
  }
  return total;
}