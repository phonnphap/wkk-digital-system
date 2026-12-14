// lib/goout-server.ts — ฝั่งเซิร์ฟเวอร์ (รูปแบบเดียวกับ notifyLeaveTeams ใน leave-server)
// ส่งการ์ด Teams เข้า flow "leave" เดิม (TEAMS_LEAVE_WEBHOOK_URL) โดยไม่ต้องแก้ flow:
//   { messages: [{ key, recipient, card, notify, notifyText }] }
//   key เคยมีใน SharePoint → อัปเดตการ์ดใบเดิม · key ใหม่ → โพสต์การ์ดใหม่
import { admin, SITE, APPROVER_EMAILS, nm, thDate, tb, facts, wrapCard, openUrl } from "@/lib/leave-server";
import { notifyApproved, notifyRejected, type UserProfile } from "@/lib/goout-core";

export type GooutEvent = "submitted" | "edited" | "cancelled" | "approved" | "rejected" | "substituted";

export const GOOUT_APPROVER_2_EMAIL = APPROVER_EMAILS[2].toLowerCase();
export const GOOUT_APPROVER_3_EMAIL = APPROVER_EMAILS[3].toLowerCase();
const SRC = "ขออนุญาตออกนอกโรงเรียน · โรงเรียนวัดเขียนเขต";
const NAME2 = "นางสาวฐิติมา กาบแก้ว";

type Role = "approver1" | "approver2" | "director" | "requester" | "substitute";
type Send = { to: string; role: Role; card: any };
type Ctx = {
  r: any; requester: any; event: GooutEvent; slot?: 1 | 2 | 3; reason?: string;
  heads: any[]; duties: any[]; people: Record<string, any>; progress: string;
};

const icon = (s?: string | null) => (s === "approved" ? "✅" : s === "rejected" ? "❌" : "⏳");
const hhmm = (t?: string | null) => (t ?? "").slice(0, 5);
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
const rejectedSlot = (r: any): 1 | 2 | 3 | null => ([1, 2, 3] as const).find(s => r[`approver_${s}_status`] === "rejected") ?? null;
const slotName = (s: 1 | 2 | 3) => (s === 1 ? "หัวหน้าสายชั้น" : s === 2 ? NAME2 : "ผู้อำนวยการ");

/** หัวหน้าสายชั้นของผู้ขอ (ไม่นับผู้ขอเอง) */
export async function gradeHeadsOfRequester(requester: { id: string; grade_level?: string | null }) {
  if (!requester.grade_level) return [] as any[];
  const { data } = await admin.from("users").select("id,title,first_name,last_name,email,grade_level,extra_roles")
    .eq("grade_level", requester.grade_level).neq("id", requester.id).contains("extra_roles", ["grade_head"]);
  return (data ?? []) as any[];
}

// ───────────── context ─────────────
async function loadCtx(outId: string, event: GooutEvent, slot?: 1 | 2 | 3, reason?: string): Promise<Ctx | null> {
  const { data: r } = await admin.from("out_requests").select("*").eq("id", outId).maybeSingle();
  if (!r) return null;
  const { data: requester } = await admin.from("users")
    .select("id,title,first_name,last_name,email,position,grade_level").eq("id", (r as any).user_id).single();
  const heads = await gradeHeadsOfRequester(requester as any);
  const duties: any[] = (r as any).duties ?? [];
  const ids = [...new Set(duties.flatMap(d => [d.substitute_teacher_id, d.co_teacher_id]).filter(Boolean))] as string[];
  const { data: us } = ids.length
    ? await admin.from("users").select("id,title,first_name,last_name,email").in("id", ids)
    : { data: [] as any[] };
  const q: any = r;
  const n = [q.approver_1_status, q.approver_2_status, q.approver_3_status].filter(s => s === "approved").length;
  return {
    r: q, requester, event, slot, reason, heads, duties,
    people: Object.fromEntries((us ?? []).map((u: any) => [u.id, u])),
    progress: `① ${icon(q.approver_1_status)} → ② ${icon(q.approver_2_status)} → ③ ${icon(q.approver_3_status)}  (${n}/3)`,
  };
}

// ───────────── card blocks ─────────────
const baseFacts = (c: Ctx, detail: boolean): [string, string][] => {
  const rows: [string, string][] = [
    ["ผู้ขอ", `${nm(c.requester)} (${c.requester?.position ?? "-"})`],
    ["วันที่", thDate(c.r.request_date)],
    ["เวลา", `${hhmm(c.r.planned_start)}–${hhmm(c.r.planned_end)} น. (${c.r.planned_hours} ชม.)`],
    ["สถานที่", c.r.destination],
  ];
  if (detail) rows.push(["เพื่อ", c.r.purpose]);
  if (c.r.actual_out_at)
    rows.push(["เวลาจริง", `ออก ${clock(c.r.actual_out_at)} น.${c.r.actual_back_at ? ` → กลับ ${clock(c.r.actual_back_at)} น.` : " (ยังไม่กลับ)"}`]);
  return rows;
};

const needCount = (d: any[]) => d.filter(x => !x.co_teacher_id).length;
const missCount = (d: any[]) => d.filter(x => !x.co_teacher_id && !x.substitute_teacher_id).length;

function dutyLines(c: Ctx) {
  return c.duties.slice(0, 10).map(d => {
    const who = d.co_teacher_id ? "👥 มีครูคู่สอนอยู่แล้ว"
      : d.substitute_teacher_id ? `→ ${nm(c.people[d.substitute_teacher_id])}` : "→ ⚠️ ยังไม่จัด";
    return tb(`• ${hhmm(d.start_time)}–${hhmm(d.end_time)} · ${d.subject_name ?? "ไม่ระบุวิชา"} · ${`${d.grade_group ?? ""} ${d.room_name ?? ""}`.trim()} ${who}`,
      { size: "Small", spacing: "None" });
  });
}
function swapSummary(c: Ctx) {
  const need = needCount(c.duties), miss = missCount(c.duties);
  if (c.duties.length === 0) return tb("ไม่มีคาบสอนในช่วงเวลาที่ออก", { isSubtle: true });
  if (need === 0) return tb("👥 ทุกคาบมีครูคู่สอนอยู่แล้ว ไม่ต้องจัดสอนแทน", { color: "Good" });
  if (miss === 0) return tb(`🔄 จัดครูสอนแทนครบแล้ว ${need} คาบ`, { color: "Good" });
  return tb(`⚠️ ยังไม่ได้จัดสอนแทน ${miss}/${need} คาบ — หัวหน้าสายชั้นกรุณาจัดให้`, { color: "Warning" });
}

// ───────────── การ์ดแต่ละบทบาท ─────────────
function approverCard(c: Ctx, slot: 1 | 2) {
  const { r, event } = c;
  const mine = r[`approver_${slot}_status`];
  const prevOk = slot === 1 || r.approver_1_status === "approved";
  const live = event !== "cancelled" && r.status === "pending" && mine === "pending" && prevOk;
  const rej = rejectedSlot(r);
  let title: string, color: string;
  if (event === "cancelled") { title = "🗑️ ผู้ขอยกเลิกคำขอนี้แล้ว — ไม่ต้องดำเนินการ"; color = "Attention"; }
  else if (r.status === "rejected") { title = `❌ ${rej ? slotName(rej) : "ผู้อนุมัติ"}ไม่อนุญาตคำขอนี้`; color = "Attention"; }
  else if (r.status === "approved") { title = "✅ อนุญาตครบทุกขั้นแล้ว"; color = "Good"; }
  else if (mine === "approved") { title = `✅ อนุญาตแล้ว (ลำดับ ${slot}) — รอผู้อนุมัติท่านถัดไป`; color = "Good"; }
  else if (!prevOk) { title = "⏳ มีคำขอใหม่ — รอหัวหน้าสายชั้นพิจารณาก่อน (ปุ่มจะปรากฏเมื่อถึงคิวคุณ)"; color = "Warning"; }
  else { title = `${event === "edited" ? "✏️ (แก้ไขแล้ว) " : "⏳ "}คำขอออกนอกโรงเรียนรอคุณพิจารณา (ลำดับ ${slot})`; color = "Accent"; }

  const body: any[] = [
    tb(title, { weight: "Bolder", size: "Large", color }),
    tb(`ขั้นตอนอนุมัติ: ${c.progress}`, { weight: "Bolder" }),
    facts(baseFacts(c, true)),
  ];
  const reason = c.reason ?? r.reject_reason;
  if (r.status === "rejected" && reason) body.push(tb(`เหตุผลที่ไม่อนุญาต: ${reason}`, { color: "Attention" }));
  if (event !== "cancelled" && r.status !== "rejected") {
    body.push(swapSummary(c));
    if (c.duties.length) body.push(...dutyLines(c));
  }
  const actions: any[] = [];
  if (live) {
    const base = `${SITE}/goout/action?id=${r.id}&slot=${slot}`;
    actions.push(
      openUrl("✅ อนุญาต", `${base}&action=approved`, "positive"),
      openUrl("❌ ไม่อนุญาต (ระบุเหตุผล)", `${base}&action=rejected`, "destructive"),
      openUrl("เปิดในระบบ", `${SITE}/goout`),
    );
  }
  return wrapCard(body, actions, SRC);
}

function requesterCard(c: Ctx) {
  const { r, event } = c;
  const rej = rejectedSlot(r);
  const n = [r.approver_1_status, r.approver_2_status, r.approver_3_status].filter(s => s === "approved").length;
  const cancelled = event === "cancelled", rejected = r.status === "rejected", final = r.status === "approved";
  const title =
    cancelled ? "🗑️ ยกเลิกคำขอแล้ว" :
    rejected ? `❌ ไม่ได้รับอนุญาต${rej ? ` (โดย ${slotName(rej)})` : ""}` :
    final ? "✅ อนุญาตให้ออกนอกบริเวณโรงเรียนแล้ว" :
    n > 0 ? `✅ อนุญาตแล้ว ${n}/3 — รอผู้อนุมัติท่านถัดไป` :
    event === "edited" ? "✏️ แก้ไขคำขอแล้ว รอผู้อนุมัติ" : "📝 ส่งคำขอแล้ว รอผู้อนุมัติ";
  const color = cancelled || rejected ? "Attention" : final || n > 0 ? "Good" : "Accent";
  const body: any[] = [
    tb(title, { weight: "Bolder", size: "Large", color }),
    tb(`ขั้นตอนอนุมัติ: ${c.progress}`, { weight: "Bolder" }),
    facts(baseFacts(c, false)),
  ];
  const reason = c.reason ?? r.reject_reason;
  if (rejected && reason) body.push(tb(`เหตุผลที่ไม่อนุญาต: ${reason}`, { color: "Attention" }));
  if (!cancelled && !rejected) {
    body.push(swapSummary(c)); if (c.duties.length) body.push(...dutyLines(c));
    if (final) body.push(tb("อย่าลืมกดบันทึกเวลา ออก/กลับ ในระบบทุกครั้ง", { isSubtle: true, size: "Small" }));
  }
  return wrapCard(body, cancelled ? [] : [openUrl(final ? "📍 บันทึกเวลาออก/กลับ ในระบบ" : "เปิดในระบบ", `${SITE}/goout`)], SRC);
}

function directorCard(c: Ctx) {
  const cancelled = c.event === "cancelled";
  return wrapCard([
    tb(cancelled ? "🗑️ ผู้ขอยกเลิกคำขอนี้แล้ว" : "✅ อนุญาตครบแล้ว (แจ้งให้ทราบ)", { weight: "Bolder", size: "Large", color: cancelled ? "Attention" : "Good" }),
    tb(`ขั้นตอนอนุมัติ: ${c.progress}`, { weight: "Bolder" }),
    facts(baseFacts(c, false)),
  ], cancelled ? [] : [openUrl("เปิดในระบบ", `${SITE}/goout`)], SRC);
}

function substituteCard(c: Ctx, list: any[], mode: "assign" | "cancel") {
  const title = mode === "cancel" ? "🗑️ ยกเลิกการสอนแทน — คุณไม่ต้องสอนแทนแล้ว" : "🔄 คุณถูกจัดให้สอนแทน (ครูออกนอกโรงเรียน)";
  return wrapCard([
    tb(title, { weight: "Bolder", size: "Large", color: mode === "cancel" ? "Attention" : "Accent" }),
    tb(`สอนแทน: ${nm(c.requester)} · ${thDate(c.r.request_date)}`, { weight: "Bolder" }),
    ...(mode === "assign" && c.r.status === "pending" ? [tb("คำขอยังอยู่ระหว่างรออนุมัติ", { isSubtle: true, size: "Small" })] : []),
    ...list.map(d => tb(
      `• ${hhmm(d.start_time)}–${hhmm(d.end_time)} · ${d.subject_name ?? "ไม่ระบุวิชา"} · ${`${d.grade_group ?? ""} ${d.room_name ?? ""}`.trim()}${d.task ? ` — งาน: ${d.task}` : ""}`,
      { size: "Small", spacing: "None" })),
  ], [openUrl("เปิดในระบบ", `${SITE}/goout`)], SRC);
}

// ───────────── ใครได้การ์ดอะไร ─────────────
const dutiesOfSub = (c: Ctx, email: string) =>
  c.duties.filter(d => d.substitute_teacher_id && c.people[d.substitute_teacher_id]?.email?.toLowerCase() === email.toLowerCase());

function cardForRole(c: Ctx, role: Role, email: string) {
  switch (role) {
    case "approver1": return approverCard(c, 1);
    case "approver2": return approverCard(c, 2);
    case "director": return directorCard(c);
    case "requester": return requesterCard(c);
    case "substitute": {
      const list = dutiesOfSub(c, email);
      return substituteCard(c, list, list.length === 0 || c.event === "cancelled" || c.r.status === "rejected" ? "cancel" : "assign");
    }
  }
}

function buildSends(c: Ctx): Send[] {
  const { r, event } = c;
  const out: Send[] = [];
  const final = r.status === "approved";
  const add = (to: string | null | undefined, role: Role, card: any) => {
    if (!to || !card) return;
    if (out.some(o => o.to.toLowerCase() === to.toLowerCase())) return; // 1 คน 1 การ์ด
    out.push({ to, role, card });
  };

  // ครูที่ถูกจัดสอนแทน
  const bySub = new Map<string, any[]>();
  c.duties.forEach(d => { if (d.substitute_teacher_id) bySub.set(d.substitute_teacher_id, [...(bySub.get(d.substitute_teacher_id) ?? []), d]); });
  const subMode: "assign" | "cancel" | null =
    event === "submitted" || event === "edited" || event === "substituted" ? "assign" :
    event === "cancelled" || event === "rejected" ? "cancel" : null;
  if (subMode) for (const [sid, list] of bySub) add(c.people[sid]?.email, "substitute", substituteCard(c, list, subMode));
  if (event === "substituted") return out; // คนอื่นถูกรีเฟรชเงียบๆ ในขั้น stale

  // หัวหน้าสายชั้น (ลำดับ 1) + รองฝ่ายบุคคล (ลำดับ 2) — รองได้การ์ดตั้งแต่ตอนยื่น ปุ่มจะโผล่เมื่อหัวหน้าอนุญาต (การ์ดใบเดิมอัปเดต)
  for (const h of c.heads) add(h.email, "approver1", approverCard(c, 1));
  add(APPROVER_EMAILS[2], "approver2", approverCard(c, 2));

  add(c.requester?.email, "requester", requesterCard(c));
  if (event === "approved" && final) add(APPROVER_EMAILS[3], "director", directorCard(c));
  return out;
}

// ───────────── ส่งเข้า flow ─────────────
type FlowMessage = { key: string; recipient: string; card: any; notify: boolean; notifyText: string };
const cardKey = (outId: string, email: string) => `goout:${outId}:${email.toLowerCase()}`;
const cardTitle = (card: any): string => card?.body?.[1]?.text ?? "อัปเดตคำขอออกนอกโรงเรียน";

async function sendToFlow(url: string, messages: FlowMessage[]) {
  if (messages.length === 0) return;
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages }) });
  if (!r.ok) throw new Error(`flow HTTP ${r.status}: ${await r.text().catch(() => "")}`);
}

async function remember(outId: string, sends: Send[]) {
  if (sends.length === 0) return;
  const now = new Date().toISOString();
  await admin.from("goout_teams_messages").upsert(
    sends.map(s => ({ out_id: outId, email: s.to.toLowerCase(), role: s.role, message_id: cardKey(outId, s.to), updated_at: now })),
    { onConflict: "out_id,email" }
  );
}

export async function notifyGooutTeams(outId: string, event: GooutEvent, slot?: 1 | 2 | 3, reason?: string): Promise<number> {
  const url = process.env.TEAMS_LEAVE_WEBHOOK_URL;
  if (!url) throw new Error("TEAMS_LEAVE_WEBHOOK_URL is not set");
  const c = await loadCtx(outId, event, slot, reason);
  if (!c) return 0;

  const { data: stored } = await admin.from("goout_teams_messages").select("email,role").eq("out_id", outId);
  const storedBy = new Map<string, { email: string; role: Role }>((stored ?? []).map((m: any) => [m.email.toLowerCase(), m]));

  const sends = buildSends(c);
  // คนที่เคยได้การ์ดแต่ไม่อยู่ในรอบนี้ (เช่น ครูที่ถูกถอดจากการสอนแทน) → รีเฟรชการ์ดเงียบๆ
  const silent = new Set<string>();
  const have = new Set(sends.map(s => s.to.toLowerCase()));
  for (const m of storedBy.values()) {
    if (have.has(m.email.toLowerCase())) continue;
    const card = cardForRole(c, m.role, m.email);
    if (card) { sends.push({ to: m.email, role: m.role, card }); silent.add(m.email.toLowerCase()); }
  }

  const who = `${nm(c.requester)} · ${thDate(c.r.request_date)}`;
  const messages: FlowMessage[] = sends.map(s => {
    const email = s.to.toLowerCase();
    return {
      key: cardKey(outId, email), recipient: s.to, card: s.card,
      notify: storedBy.has(email) && !silent.has(email), // การ์ดใหม่เด้งเองอยู่แล้ว
      notifyText: `🔔 ${cardTitle(s.card)} (${who})`,
    };
  });
  await sendToFlow(url, messages);
  await remember(outId, sends);
  return messages.length;
}

// ───────────── อนุมัติ/ไม่อนุมัติ (เรียกจากหน้า /goout/action) ─────────────
export async function applyGooutApproval(outId: string, slot: 1 | 2, actorEmail: string, action: "approved" | "rejected", reason?: string) {
  const { data: row } = await admin.from("out_requests").select("*").eq("id", outId).maybeSingle();
  const r: any = row;
  if (!r) throw new Error("ไม่พบคำขอนี้ (อาจถูกลบหรือยกเลิกไปแล้ว)");
  if (r.status !== "pending") throw new Error("คำขอนี้ไม่อยู่ในสถานะรออนุมัติแล้ว");
  if (r[`approver_${slot}_status`] !== "pending") throw new Error("มีผู้ดำเนินการขั้นนี้ไปแล้ว");
  if (slot === 2 && r.approver_1_status !== "approved") throw new Error("หัวหน้าสายชั้นยังไม่ได้พิจารณา");

  const { data: me } = await admin.from("users").select("id,email,signature_url").ilike("email", actorEmail).maybeSingle();
  if (!me) throw new Error("ไม่พบบัญชีของคุณในระบบ");
  const { data: requester } = await admin.from("users").select("id,grade_level").eq("id", r.user_id).maybeSingle();
  if (slot === 2) {
    if (actorEmail.toLowerCase() !== GOOUT_APPROVER_2_EMAIL) throw new Error("คุณไม่ใช่ผู้อนุมัติลำดับ 2");
  } else {
    const heads = requester ? await gradeHeadsOfRequester(requester as any) : [];
    if (!heads.some(h => h.id === (me as any).id)) throw new Error("คุณไม่ใช่หัวหน้าสายชั้นของผู้ขอรายนี้");
  }

  const now = new Date().toISOString();
  const upd: any = { [`approver_${slot}_status`]: action, [`approver_${slot}_id`]: (me as any).id, [`approver_${slot}_at`]: now };
  let final = false;
  if (action === "approved") {
    const sig = (me as any).signature_url as string | null;
    if (!sig) throw new Error(`ยังไม่มีลายเซ็นของคุณในระบบ กรุณาเข้า ${SITE}/goout เพื่อเพิ่มลายเซ็นก่อน`);
    upd[`approver_${slot}_signature`] = sig;
    let s3ok = r.approver_3_status === "approved" || !r.approver_3_id;
    if (slot === 2 && r.approver_3_id) { // รองฝ่ายบุคคลอนุญาต → ผอ.อนุญาตอัตโนมัติ (เหมือนระบบลา)
      const { data: d } = await admin.from("users").select("signature_url").eq("id", r.approver_3_id).maybeSingle();
      upd.approver_3_status = "approved"; upd.approver_3_signature = (d as any)?.signature_url ?? ""; upd.approver_3_at = now; s3ok = true;
    }
    if ((slot === 1 || r.approver_1_status === "approved") && (slot === 2 || r.approver_2_status === "approved") && s3ok) {
      upd.status = "approved"; final = true;
    }
  } else {
    if (!reason?.trim()) throw new Error("กรุณาระบุเหตุผลที่ไม่อนุญาต");
    upd[`approver_${slot}_note`] = reason.trim(); upd.reject_reason = reason.trim(); upd.status = "rejected";
  }

  // กันกดซ้ำพร้อมกัน: อัปเดตเฉพาะเมื่อขั้นนี้ยัง pending
  const { data: updated, error } = await (admin.from("out_requests") as any)
    .update(upd).eq("id", outId).eq(`approver_${slot}_status`, "pending").select("id");
  if (error) throw new Error(error.message);
  if (!updated?.length) throw new Error("มีผู้ดำเนินการขั้นนี้ไปแล้ว");

  try {
    const { data: ts } = await admin.from("users").select("id,title,first_name,last_name,email,role,grade_level,extra_roles");
    const teachers = (ts ?? []) as unknown as UserProfile[];
    const rq = teachers.find(t => t.id === r.user_id);
    const full = { ...r, ...upd };
    if (action === "rejected") {
      await (admin.from("substitution_records") as any).update({ status: "cancelled" }).eq("out_request_id", outId);
      if (rq) await notifyRejected(full, rq, teachers, upd.reject_reason);
    } else if (final && rq) await notifyApproved(full, rq, teachers);
  } catch (e) { console.warn("[goout approval mail]", e); }
  try { await notifyGooutTeams(outId, action === "approved" ? "approved" : "rejected", slot, upd.reject_reason); }
  catch (e) { console.warn("[goout approval teams]", e); }

  return { fullyApproved: final };
}