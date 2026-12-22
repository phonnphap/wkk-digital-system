import { NextRequest, NextResponse } from "next/server";
import { admin, SITE, tb, facts, wrapCard, openUrl, nm, thDate } from "@/lib/leave-server";

export async function POST(req: NextRequest) {
  const secret = process.env.SV_CRON_SECRET;
  if (!secret || req.headers.get("x-cron-secret") !== secret) return NextResponse.json({ ok: false }, { status: 401 });
  const flow = process.env.TEAMS_LEAVE_WEBHOOK_URL;
  if (!flow) return NextResponse.json({ ok: false, error: "no webhook" }, { status: 500 });

  const day = (ms: number) => new Date(Date.now() + ms).toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
  const { data: sessions, error } = await admin.from("sv_sessions").select("*")
    .eq("status", "booked").in("supervise_date", [day(0), day(86400000)]);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  let sent = 0;
  for (const s of sessions ?? []) {
    const m = String(s.time_text ?? "").match(/(\d{1,2})[.:](\d{2})/);
    if (!m) continue; // ยังไม่เลือกคาบ
    const start = new Date(`${s.supervise_date}T${m[1].padStart(2, "0")}:${m[2]}:00+07:00`);
    const mins = (start.getTime() - Date.now()) / 60000;
    if (mins <= 0 || mins > 1440) continue;
    const stage = mins <= 30 ? "30m" : mins <= 60 ? "1h" : "1d";
    const key = { session_id: s.id, stage, starts_at: start.toISOString() };
    if ((await admin.from("sv_reminders").insert(key)).error) continue; // ส่งไปแล้ว

    const { data: before } = await admin.from("sv_reminders").select("stage").eq("session_id", s.id).neq("stage", stage);
    const { data: links } = await admin.from("sv_session_evaluators").select("user_id").eq("session_id", s.id);
    const ids = [s.teacher_id, ...(links ?? []).map(l => l.user_id)];
    const { data: users } = await admin.from("users").select("id,title,first_name,last_name,email").in("id", ids);
    const teacher = users?.find(u => u.id === s.teacher_id);
    const when = stage === "30m" ? "อีก 30 นาที" : stage === "1h" ? "อีก 1 ชั่วโมง" : "ภายใน 1 วัน";

    const messages = (users ?? []).filter(u => u.email).map(u => {
      const title = `⏰ ${u.id === s.teacher_id ? "คุณจะได้รับการนิเทศ" : "คุณมีนัดนิเทศ"} ${when}`;
      return {
        key: `sv:${s.id}:${u.email.toLowerCase()}`, // key เดิม = อัปเดตการ์ดใบเดิม
        recipient: u.email,
        card: wrapCard([
          tb(title, { weight: "Bolder", size: "Large", color: stage === "1d" ? "Accent" : "Warning" }),
          facts([["ผู้รับการนิเทศ", nm(teacher)], ["วันที่", thDate(s.supervise_date)], ["เวลา", s.time_text], ["ห้อง", s.room || "-"], ["แผนการสอน", s.plan_item_id ? "ส่งแล้ว" : "ยังไม่ส่ง"]]),
        ], [openUrl("เปิดในระบบ", `${SITE}/supervision`)], "ระบบนิเทศการสอน · โรงเรียนวัดเขียนเขต"),
        notify: !!before?.length,
        notifyText: `🔔 ${title}`,
      };
    });
    const ok = await fetch(flow, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages }) })
      .then(r => r.ok).catch(() => false);
    if (ok) sent += messages.length; else await admin.from("sv_reminders").delete().match(key);
  }
  // เตือนครูที่ยังไม่ส่งแผน: 5, 4 และ 3 วันก่อนนิเทศ (วันที่ 3 = วันสุดท้าย ก่อนระบบล็อก) หลัง 08:00 น.
  const hour = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Bangkok" }));
  if (hour >= 8) {
    const { data: noPlan } = await admin.from("sv_sessions").select("*").eq("status", "booked").is("plan_item_id", null)
      .in("supervise_date", [day(3 * 86400000), day(4 * 86400000), day(5 * 86400000)]);
    for (const s of noPlan ?? []) {
      const left = Math.round((new Date(s.supervise_date + "T00:00:00+07:00").getTime() - new Date(day(0) + "T00:00:00+07:00").getTime()) / 86400000);
      const key = { session_id: s.id, stage: `plan${left}`, starts_at: new Date(s.supervise_date + "T00:00:00+07:00").toISOString() };
      if ((await admin.from("sv_reminders").insert(key)).error) continue;
      const { data: u } = await admin.from("users").select("email").eq("id", s.teacher_id).single();
      if (!u?.email) continue;
      const title = left === 3 ? "📄 วันนี้เป็นวันสุดท้ายในการส่งแผนการสอนสำหรับนิเทศ" : `📄 ยังไม่ได้ส่งแผนการสอนสำหรับนิเทศ (เหลือ ${left - 3} วัน)`;
      const ok = await fetch(flow, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [{
        key: `svplan:${s.id}:${u.email.toLowerCase()}`, recipient: u.email,
        card: wrapCard([tb(title, { weight: "Bolder", size: "Large", color: "Warning" }),
          facts([["วันนิเทศ", thDate(s.supervise_date)], ["เวลา", s.time_text ?? "-"]]),
          tb("ระบบล็อกการส่งแผนก่อนวันนิเทศ 3 วัน", { isSubtle: true, size: "Small" })],
          [openUrl("ส่งแผนในระบบ", `${SITE}/supervision`)], "ระบบนิเทศการสอน · โรงเรียนวัดเขียนเขต"),
        notify: true, notifyText: `🔔 ${title}` }] }) }).then(r => r.ok).catch(() => false);
      if (ok) sent++; else await admin.from("sv_reminders").delete().match(key);
    }
  }
  return NextResponse.json({ ok: true, sent });
}
