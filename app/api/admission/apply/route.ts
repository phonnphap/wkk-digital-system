// 📁 วางที่: app/api/admission/apply/route.ts  [ทับของเดิม]
import { NextResponse } from "next/server";
import { db, limited, clientIp } from "@/lib/admission-server";
import { LEVELS, PROGRAMS, LEVEL_PROGRAMS, TALENTS, PDPA_VERSION, type Level, type Program } from "@/lib/admission-config";
import { sendAdmissionEmail } from "@/lib/admission-notify";
import {
  validThaiId, ageProblem, gpaProblem, parentNameProblem, studentPrefixProblem,
  zoneDecision, houseCutoffOf, PARENT_STATUS,
} from "@/lib/admission-rules";

export const runtime = "nodejs";
const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
const clip = (v: any, n = 200) => String(v ?? "").trim().slice(0, n);

/** เก็บเฉพาะคีย์ที่อนุญาตลง extra */
const EXTRA_KEYS = ["prev_school_district", "prev_school_amphoe", "prev_school_province", "ever_ours", "ours_level", "ours_year",
  "ours_student_id", "house_since_birth", "father_income", "mother_income", "guardian_income", "marital", "support_ready", "care_ready"];

export async function POST(req: Request) {
  if (limited("apply:" + clientIp(req), 10)) return bad("ส่งคำขอบ่อยเกินไป กรุณารอสักครู่", 429);
  const b = await req.json().catch(() => null);
  if (!b) return bad("ข้อมูลไม่ถูกต้อง");

  const need = ["level", "program", "idcard", "prefix", "first_name", "last_name", "birthdate", "sex", "student_phone", "gpa"];
  if (need.some((k) => !String(b[k] ?? "").trim())) return bad("กรอกข้อมูลไม่ครบ");
  const level = b.level as Level, program = b.program as Program;
  if (!(level in LEVELS) || !(program in PROGRAMS) || !LEVEL_PROGRAMS[level].includes(program)) return bad("ระดับชั้น/ห้องเรียนที่เลือกไม่ถูกต้อง");
  if (!validThaiId(b.idcard)) return bad("เลขประจำตัวประชาชนไม่ถูกต้อง");
  if (!/^0\d{9}$/.test(b.student_phone) || !/^0\d{9}$/.test(b.guardian?.phone ?? "")) return bad("เบอร์โทรไม่ถูกต้อง");
  const gpa = Number(b.gpa);
  if (!(gpa >= 0 && gpa <= 4)) return bad("เกรดเฉลี่ยต้องอยู่ระหว่าง 0.00 – 4.00");
  if (program === "talent" && !TALENTS.includes(b.talent_type)) return bad("เลือกประเภทความสามารถพิเศษ");

  // ── PDPA + ช่องทางติดต่อ ──
  if (b.pdpa !== true) return bad("ต้องติ๊กยอมรับประกาศความเป็นส่วนตัว (PDPA) ก่อนส่งใบสมัคร");
  const email = clip(b.contact_email, 120).toLowerCase(), lineId = clip(b.line_id, 60);
  if (!email && !lineId) return bad("กรอกอีเมล หรือ LINE ID ของผู้ปกครองอย่างน้อย 1 อย่าง");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return bad("รูปแบบอีเมลไม่ถูกต้อง");

  // ── รอบรับสมัครของ ระดับ+ห้อง นี้ ──
  const { data: round } = await db.from("admission_rounds").select("*")
    .eq("level", level).eq("program", program).order("academic_year", { ascending: false }).limit(1).maybeSingle();
  const now = Date.now();
  if (!round || !round.is_open
    || (round.open_at && now < +new Date(round.open_at))
    || (round.close_at && now > +new Date(round.close_at)))
    return bad(`ขณะนี้ไม่ได้เปิดรับสมัคร ${LEVELS[level].label} ${PROGRAMS[program]}`);

  // ── เกณฑ์อายุ/เกรด ──
  if (round.enforce_rules !== false) {
    const p = ageProblem(b.birthdate, round) || gpaProblem(gpa, round);
    if (p) return bad(`ไม่ผ่านเกณฑ์การรับสมัคร: ${p}`);
  }

  // ── คำนำหน้า / ชื่อผู้ปกครอง ──
  const pe = studentPrefixProblem(b.prefix, b.sex, level).error;
  if (pe) return bad(pe);
  const f = b.father ?? {}, m = b.mother ?? {}, g = b.guardian ?? {};
  for (const [who, x] of [["บิดา", f], ["มารดา", m]] as const) {
    if (x.status && !(x.status in PARENT_STATUS)) return bad(`สถานะ${who}ไม่ถูกต้อง`);
  }
  const fs = f.status || "alive", ms = m.status || "alive";
  if (fs !== "unknown" && !String(f.name ?? "").trim()) return bad("กรอกชื่อบิดา");
  if (ms !== "unknown" && !String(m.name ?? "").trim()) return bad("กรอกชื่อมารดา");
  const fe = parentNameProblem(f.name, "father"), me = parentNameProblem(m.name, "mother");
  if (fe) return bad(`ชื่อบิดา: ${fe}`);
  if (me) return bad(`ชื่อมารดา: ${me}`);
  if (!["father", "mother", "other"].includes(g.is)) return bad("ระบุว่าผู้ปกครองคือใคร");
  if (g.is === "father" && fs !== "alive") return bad("บิดาไม่สามารถเป็นผู้ปกครองได้");
  if (g.is === "mother" && ms !== "alive") return bad("มารดาไม่สามารถเป็นผู้ปกครองได้");
  if (!String(g.name ?? "").trim()) return bad("กรอกชื่อผู้ปกครอง");
  if (g.is === "other" && !String(g.relationship ?? "").trim()) return bad("ระบุความสัมพันธ์ของผู้ปกครองกับนักเรียน");
  const ge = parentNameProblem(g.name, "guardian");
  if (ge) return bad(`ชื่อผู้ปกครอง: ${ge}`);

  // ── ห้อง MEP ม.1: ข้อมูลเสริมและคำรับรองของผู้ปกครอง ──
  const ex = b.extra ?? {};
  if (level === "m1" && program === "mep") {
    if (!ex.marital) return bad("ระบุสถานะของบิดามารดา/ผู้ปกครอง");
    if (ex.support_ready !== "1" || ex.care_ready !== "1") return bad("ห้อง MEP ต้องรับรองว่าผู้ปกครองพร้อมสนับสนุนค่าใช้จ่ายและมีเวลาดูแลนักเรียน");
  }

  // ── ตัดสิน ในเขต/นอกเขต ที่ฝั่ง server (ไม่เชื่อค่าที่ส่งมาจากหน้าเว็บ) ──
  const { data: areas } = await db.from("admission_zone_areas").select("province,amphoe,district,village_nos");
  const sinceBirth = ex.house_since_birth === "1";
  const zd = zoneDecision({
    addr: b.address ?? {}, areas: areas ?? [], houseSince: b.house_since, sinceBirth, birthdate: b.birthdate,
    fromOurSchool: !!b.from_our_school, cutoff: houseCutoffOf(round),
  });
  if (!zd.zone) return bad(zd.reasons[0] ?? "ข้อมูลทะเบียนบ้านไม่ครบ");

  const extra: Record<string, string> = {};
  for (const k of EXTRA_KEYS) if (ex[k] !== undefined && ex[k] !== "") extra[k] = clip(ex[k]);

  const { data, error } = await db.from("admission_applications").insert({
    academic_year: round.academic_year,
    level, program, zone: zd.zone,
    talent_type: program === "talent" ? b.talent_type : null,
    from_our_school: !!b.from_our_school,
    house_since: sinceBirth ? b.birthdate : (b.house_since || null),
    idcard: b.idcard, prefix: b.prefix, first_name: clip(b.first_name), last_name: clip(b.last_name),
    birthdate: b.birthdate, sex: b.sex, race: clip(b.race, 50), nationality: clip(b.nationality, 50), religion: clip(b.religion, 50),
    address: b.address ?? {}, student_phone: b.student_phone,
    prev_school: clip(b.prev_school), gpa,
    disability: clip(b.disability), congenital_disease: clip(b.congenital_disease), food_allergy: clip(b.food_allergy),
    father: { ...f, status: fs }, mother: { ...m, status: ms }, guardian: g, extra,
    contact_email: email || null, line_id: lineId || null, pdpa_accepted_at: new Date().toISOString(), pdpa_version: PDPA_VERSION,
  }).select("id,application_no,edit_token,zone,prefix,first_name,last_name,level,program,contact_email").single();

  if (error) {
    if (error.code === "23505") return bad("เลขประจำตัวประชาชนนี้สมัครไว้แล้ว กรุณาตรวจสอบที่แท็บ “ตรวจสอบสถานะ”", 409);
    console.error("[apply]", error.message);
    return bad("บันทึกไม่สำเร็จ กรุณาลองใหม่", 500);
  }
  // อีเมลยืนยันการรับใบสมัคร (ไม่ให้ความล้มเหลวของอีเมลทำให้การสมัครล้ม)
  if (data.contact_email) {
    const origin = (process.env.NEXT_PUBLIC_SITE_URL || "").trim().replace(/\/+$/, "") || new URL(req.url).origin;
    await Promise.race([sendAdmissionEmail({ ...data, zone: data.zone }, "submitted", origin), new Promise((r) => setTimeout(r, 5000))]).catch(() => {});
  }
  return NextResponse.json({ ok: true, id: data.id, application_no: data.application_no, edit_token: data.edit_token, zone: data.zone });
}
