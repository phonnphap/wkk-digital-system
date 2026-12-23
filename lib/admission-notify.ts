// 📁 วางที่: lib/admission-notify.ts  [ใหม่]
import { LEVELS, PROGRAMS, ZONES, type Level, type Program } from "@/lib/admission-config";

export type NotifyEvent = "submitted" | "need_fix" | "approved" | "rejected";
export const NOTIFY_EVENTS: NotifyEvent[] = ["submitted", "need_fix", "approved", "rejected"];

const esc = (s: any) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const THEME: Record<NotifyEvent, { color: string; icon: string; title: string }> = {
  submitted: { color: "linear-gradient(135deg,#3b82f6,#4f46e5)", icon: "📝", title: "รับใบสมัครเรียบร้อยแล้ว" },
  need_fix: { color: "linear-gradient(135deg,#f97316,#ea580c)", icon: "⚠️", title: "ใบสมัครต้องแก้ไขเอกสาร" },
  approved: { color: "linear-gradient(135deg,#10b981,#059669)", icon: "✅", title: "เอกสารผ่านการตรวจสอบแล้ว" },
  rejected: { color: "linear-gradient(135deg,#ef4444,#dc2626)", icon: "❌", title: "ใบสมัครไม่ผ่านการตรวจสอบ" },
};

export function composeEmail(app: any, event: NotifyEvent, site: string) {
  const t = THEME[event];
  const who = `${app.prefix ?? ""}${app.first_name} ${app.last_name}`.trim();
  const what = `${LEVELS[app.level as Level]?.label ?? ""} ${PROGRAMS[app.program as Program] ?? ""} (${ZONES[app.zone as "in" | "out"] ?? ""})`;
  const link = `${site}/admission`;

  const body: Record<NotifyEvent, string> = {
    submitted: `<p>โรงเรียนได้รับใบสมัครของ <b>${esc(who)}</b> แล้ว</p>
      <p><b>ขั้นตอนต่อไป:</b> อัปโหลดเอกสารให้ครบ (หากยังไม่ครบ กลับมาอัปโหลดต่อได้ทุกเมื่อ) จากนั้นรอเจ้าหน้าที่ตรวจสอบ</p>`,
    need_fix: `<p>เจ้าหน้าที่ตรวจเอกสารของ <b>${esc(who)}</b> แล้ว พบว่า<b>ต้องแก้ไข</b>ตามรายการนี้:</p>
      <div style="background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:10px 14px;white-space:pre-line;font-weight:700;color:#9a3412">${esc(app.fix_note || "กรุณาตรวจสอบเอกสารที่มีเครื่องหมาย ⚠️ ในระบบ")}</div>
      <p><b>วิธีแก้ไข:</b> เข้าเว็บ → แท็บ “ตรวจสอบสถานะ” → กรอกเลขบัตรประชาชนและวันเกิดนักเรียน → อัปโหลดเอกสารที่ต้องแก้ไข → กด “ส่งให้เจ้าหน้าที่ตรวจอีกครั้ง”</p>`,
    approved: `<p>เอกสารการสมัครของ <b>${esc(who)}</b> <b>ผ่านการตรวจสอบ</b>แล้ว</p>
      <p>โปรดติดตามกำหนดการสอบ/ประกาศผลได้ที่หน้าเว็บ แท็บ “ตรวจสอบสถานะ” และ “ประกาศคะแนน”</p>`,
    rejected: `<p>ใบสมัครของ <b>${esc(who)}</b> <b>ไม่ผ่านการตรวจสอบ</b></p>
      ${app.fix_note ? `<div style="background:#fef2f2;border:1px solid #fca5a5;border-radius:8px;padding:10px 14px;white-space:pre-line;font-weight:700;color:#991b1b">${esc(app.fix_note)}</div>` : ""}
      <p>หากมีข้อสงสัย กรุณาติดต่อโรงเรียน</p>`,
  };

  const html = `<div style="font-family:Sarabun,Arial,sans-serif;max-width:600px;margin:0 auto">
    <div style="background:${t.color};padding:22px;border-radius:12px 12px 0 0;color:white">
      <h2 style="margin:0">${t.icon} ${t.title}</h2>
      <p style="margin:4px 0 0;opacity:.9;font-size:13px">ระบบรับสมัครนักเรียน โรงเรียนวัดเขียนเขต</p></div>
    <div style="padding:22px;background:white;border:1px solid #e2e8f0;border-radius:0 0 12px 12px;font-size:14px;line-height:1.7;color:#1e293b">
      <table style="font-size:13px;margin-bottom:10px"><tr><td style="color:#64748b;padding-right:12px">เลขที่ใบสมัคร</td><td><b>${esc(app.application_no)}</b></td></tr>
        <tr><td style="color:#64748b">สมัครเข้าเรียน</td><td>${esc(what)}</td></tr></table>
      ${body[event]}
      <p style="margin-top:16px"><a href="${link}" style="background:#2563eb;color:white;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700">เปิดหน้าระบบรับสมัคร</a></p>
      <p style="font-size:11px;color:#94a3b8;margin-top:16px">อีเมลนี้ส่งโดยอัตโนมัติ กรุณาอย่าตอบกลับ</p></div></div>`;
  return { subject: `[รับสมัครนักเรียน] ${t.title} · ${app.application_no}`, html };
}

/** ส่งผ่าน /api/send-email ตัวเดิมของระบบ (ฝั่ง server → server) */
export async function sendAdmissionEmail(app: any, event: NotifyEvent, origin: string): Promise<{ ok: boolean; reason?: string }> {
  if (!app.contact_email) return { ok: false, reason: "ผู้สมัครไม่ได้ระบุอีเมล" };
  const { subject, html } = composeEmail(app, event, origin);
  try {
    const r = await fetch(`${origin}/api/send-email`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: [app.contact_email], subject, html }),
    });
    return r.ok ? { ok: true } : { ok: false, reason: `ส่งอีเมลไม่สำเร็จ (HTTP ${r.status})` };
  } catch (e: any) { return { ok: false, reason: e?.message ?? "ส่งอีเมลไม่สำเร็จ" }; }
}
