// 📁 วางที่: lib/admission-form-html.ts  [ทับของเดิม]
import { LEVELS, SCHOOL, docsFor, ctxOf, type Level, type Program } from "@/lib/admission-config";

const esc = (s: any) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

const dots = (v: any, w = 90) => `<span class="d" style="min-width:${w}px">&nbsp;${esc(v)}&nbsp;</span>`;
const box = (on: boolean) => `<span class="c">${on ? "✓" : ""}</span>`;

/** แยก "นายสมชาย ใจดี" → ชื่อ(รวมคำนำหน้า) = "นายสมชาย", สกุล = "ใจดี" */
function splitName(full: string) {
  const t = (full ?? "").trim().split(/\s+/);
  if (t.length < 2) return { given: t[0] ?? "", sur: "" };
  return { given: t.slice(0, -1).join(" "), sur: t[t.length - 1] };
}
function statusTag(st?: string) {
  return st === "dead" ? " (เสียชีวิต)" : st === "lost" ? " (ติดต่อไม่ได้/ทอดทิ้ง)" : st === "unknown" ? " (ไม่ปรากฏข้อมูล)" : "";
}

function titles(a: any) {
  const yr = a.academic_year, inZ = a.zone === "in", L = LEVELS[a.level as Level], p = a.program as Program;
  const area = SCHOOL.area;
  const programLine: Record<string, string> = {
    regular: "ประเภทห้องเรียนปกติ",
    mep: "ประเภทห้องเรียนพิเศษ MEP (Mini English Program)",
    iep: "ประเภทห้องเรียนพิเศษ IEP (Intensive English Program)",
    msp: "ประเภทห้องเรียนพิเศษ MSP (Math - Science Program)",
    sci: "แผนการเรียนวิทยาศาสตร์ คณิตศาสตร์ นวัตกรรม และเทคโนโลยี",
    mathen: "แผนการเรียนคณิตศาสตร์ – ภาษาอังกฤษ",
    talent: a.level === "m4" ? `แผนการเรียนคณิตศาสตร์ – ภาษาอังกฤษ ประเภทความสามารถพิเศษ ${a.talent_type ?? ""}` : `ประเภทห้องเรียนปกติ ประเภทความสามารถพิเศษ ${a.talent_type ?? ""}`,
  };
  if (a.level === "p1")
    return [`ใบสมัครเข้าเรียนต่อ${L.full} (${inZ ? "ใน" : "นอก"}เขตพื้นที่บริการ) ปีการศึกษา ${yr}`, `${programLine[p]} ${SCHOOL.name}`, area];
  if (a.level === "m1")
    return [`ใบสมัครเข้าเรียนต่อ${L.full} ปีการศึกษา ${yr}`, programLine[p],
      `${SCHOOL.name} ${area}`, `${box(inZ)} ในเขตพื้นที่บริการ &nbsp;&nbsp;&nbsp; ${box(!inZ)} นอกเขตพื้นที่บริการ`];
  return [`ใบสมัครเข้าเรียนต่อ${L.full} (${a.from_our_school ? "จบ ม.3 รร.วัดเขียนเขต" : "นักเรียน รร.อื่นหรือทั่วไป"}) ปีการศึกษา ${yr}`,
    programLine[p], `${SCHOOL.name} ${area}`];
}

export function buildApplicationHTML(a: any, site = ""): string {
  const ad = a.address ?? {}, ex = a.extra ?? {}, f = a.father ?? {}, m = a.mother ?? {}, g = a.guardian ?? {};
  const [by, bm, bd] = String(a.birthdate ?? "").split("-").map(Number);
  const L = LEVELS[a.level as Level];
  const fn = splitName(f.name), mn = splitName(m.name), gn = splitName(g.name);
  const T = titles(a);
  const idBoxes = String(a.idcard ?? "").padEnd(13, " ").split("").map((c) => `<td>${esc(c.trim())}</td>`).join("");
  const docs = docsFor(ctxOf(a)).filter((d) => d.required);
  const oursOn = !!a.from_our_school || ex.ever_ours === "1";
  const isMepM1 = a.level === "m1" && a.program === "mep";
  const now = new Date().toLocaleString("th-TH", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Bangkok" });

  return `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8">
<link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;500;700&display=swap" rel="stylesheet">
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:210mm;font-family:'Sarabun',Arial,sans-serif;font-size:11.5pt;color:#000;background:#fff}
.page{padding:9mm 15mm 7mm;position:relative}
.d{display:inline-block;border-bottom:1px dotted #444;text-align:center;font-weight:500;vertical-align:baseline}
.dl{text-align:left;padding-left:4px}
.c{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border:1.4px solid #000;margin:0 4px;font-size:10pt;vertical-align:middle}
.row{margin-bottom:5px;line-height:1.75}
.title{text-align:center;font-weight:700;line-height:1.55}
.photo{position:absolute;right:15mm;top:9mm;width:32mm;height:40mm;border:1px solid #000;display:flex;align-items:center;justify-content:center;font-size:9pt;text-align:center;color:#555}
table.id{border-collapse:collapse;margin:6px 0}
table.id td{border:1px solid #000;width:7mm;height:7mm;text-align:center;font-weight:700}
table.id td.l{width:auto;padding:0 8px;font-weight:400}
.off{margin-top:8px;border-top:1px solid #000;padding-top:6px;font-size:10.5pt}
.off li{list-style:none;margin:1px 0}
.small{font-size:9pt;color:#555}
@page{size:A4;margin:0}
</style></head><body><div class="page">
<div style="text-align:right;margin-right:36mm">เลขที่ ${dots(a.application_no, 90)}</div>
<div class="photo">รูปถ่าย<br>1.5 นิ้ว</div>
<div style="text-align:center;margin:2px 0 4px"><img src="${site}/school-logo.png" style="width:78px;height:78px;object-fit:contain" onerror="this.style.display='none'"></div>
<div class="title" style="font-size:12.5pt">${T.map((t, i) => `<div style="${i === 0 ? "font-size:13pt" : ""}">${t}</div>`).join("")}</div>

<table class="id"><tr><td class="l">เลขประจำตัวประชาชน</td>${idBoxes}</tr></table>

<div class="row">คำนำหน้า${dots(a.prefix, 60)} ชื่อ${dots(a.first_name, 150)} สกุล${dots(a.last_name, 150)} เพศ ${box(a.sex === "ชาย")} ชาย ${box(a.sex === "หญิง")} หญิง</div>
<div class="row">เกิดวันที่${dots(bd, 35)} เดือน${dots(MONTHS[(bm || 1) - 1], 90)} พ.ศ.${dots((by || 0) + 543, 50)} ศาสนา${dots(a.religion, 60)} เชื้อชาติ${dots(a.race, 60)} สัญชาติ${dots(a.nationality, 60)}</div>
<div class="row">อยู่บ้านเลขที่${dots(ad.house_no, 70)} หมู่ที่${dots(ad.village_no, 35)} หมู่บ้าน${dots(ad.village, 120)} ซอย${dots(ad.alley, 70)} ถนน${dots(ad.road, 90)}</div>
<div class="row">ตำบล${dots(ad.district, 90)} อำเภอ${dots(ad.amphoe, 90)} จังหวัด${dots(ad.province, 90)} รหัสไปรษณีย์${dots(ad.zipcode, 55)} โทรศัพท์${dots(a.student_phone, 90)}</div>

<div class="row">ชื่อบิดา${dots(fn.given + statusTag(f.status), 150)} สกุลบิดา${dots(fn.sur, 130)} อาชีพ${dots(f.occupation, 110)}</div>
<div class="row">หมายเลขโทรศัพท์${dots(f.phone, 120)}</div>
<div class="row">ชื่อมารดา${dots(mn.given + statusTag(m.status), 150)} สกุลมารดา${dots(mn.sur, 130)} อาชีพ${dots(m.occupation, 110)}</div>
<div class="row">หมายเลขโทรศัพท์${dots(m.phone, 120)}</div>
<div class="row">ผู้ปกครองคือ ${box(g.is === "father")} บิดา ${box(g.is === "mother")} มารดา ถ้าเป็นบุคคลอื่นโปรดระบุความสัมพันธ์${dots(g.is === "other" ? g.relationship : "", 170)}</div>
<div class="row">ชื่อผู้ปกครอง${dots(gn.given, 150)} สกุลผู้ปกครอง${dots(gn.sur, 130)} อาชีพ${dots(g.occupation, 110)}</div>
<div class="row">หมายเลขโทรศัพท์${dots(g.phone, 120)}</div>

<div class="row">สำเร็จการศึกษาหรือกำลังศึกษา${L.prev} โรงเรียน${dots(a.prev_school, 250)}</div>
<div class="row">ตำบล/แขวง${dots(ex.prev_school_district, 130)} อำเภอ/เขต${dots(ex.prev_school_amphoe, 130)} จังหวัด${dots(ex.prev_school_province, 130)}</div>
<div class="row">* ${box(oursOn)} เคยเข้าเรียน ${SCHOOL.name} ระดับชั้น${dots(ex.ours_level, 60)} พ.ศ.${dots(ex.ours_year, 50)} เลขประจำตัวนักเรียน${dots(ex.ours_student_id, 80)}</div>
<div class="row" style="padding-left:16px">${box(!oursOn)} ไม่เคยเข้าเรียน ${SCHOOL.name}</div>
${isMepM1 ? `
<div class="row">รายได้ต่อเดือนของบิดา${dots(ex.father_income, 70)} บาท &nbsp; รายได้ต่อเดือนของมารดา${dots(ex.mother_income, 70)} บาท &nbsp; ของผู้ปกครอง${dots(ex.guardian_income, 70)} บาท</div>
<div class="row">สถานะของบิดามารดา/ผู้ปกครอง ${box(ex.marital === "สมรส")} สมรส ${box(ex.marital === "หย่าร้าง")} หย่าร้าง ${box(ex.marital === "โสด")} โสด</div>
<div class="row">${box(ex.support_ready === "1")} ผู้ปกครองมีความพร้อมที่จะให้การสนับสนุนค่าใช้จ่ายตลอดเวลาที่ศึกษาอยู่</div>
<div class="row">${box(ex.care_ready === "1")} ผู้ปกครองมีเวลาเอาใจใส่ดูแลนักเรียนตลอดเวลาที่ศึกษาอยู่</div>` : ""}

<div class="row" style="margin-top:4px">มีความประสงค์จะสมัครเข้าเรียน${L.full} ${SCHOOL.name} อำเภอ${SCHOOL.amphoe} จังหวัด${SCHOOL.province}</div>
<div style="text-align:right;margin-right:18mm;margin-top:10px;line-height:1.9">ลงชื่อผู้สมัคร${dots("", 190)}<br>(${dots(`${a.prefix ?? ""}${a.first_name} ${a.last_name}`, 190)})</div>

<div class="off">
<b>สำหรับเจ้าหน้าที่</b> (เรียงหลักฐานการสมัครตามลำดับ ดังนี้)
<ul style="margin-top:3px">${docs.map((d) => `<li>${box(false)} ${esc(d.label)}</li>`).join("")}</ul>
<div class="row" style="margin-top:3px">หลักฐานการสมัคร ${box(false)} ถูกต้องครบถ้วน</div>
<div style="text-align:right;margin-right:18mm;line-height:1.8">ลงชื่อ${dots("", 190)}ผู้ตรวจหลักฐาน<br>(${dots("", 190)})<br>เจ้าหน้าที่รับสมัคร</div>
</div>
<div class="small" style="margin-top:6px;text-align:center">พิมพ์จากระบบรับสมัครนักเรียนออนไลน์ ${esc(now)} · ผลตรวจสิทธิ์: สมัครแบบ${a.zone === "in" ? "ในเขต" : "นอกเขต"}พื้นที่บริการ${a.pdpa_accepted_at ? ` · ผู้ปกครองยินยอมตามประกาศความเป็นส่วนตัว (PDPA) เวอร์ชัน ${esc(a.pdpa_version)} เมื่อ ${esc(new Date(a.pdpa_accepted_at).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }))}` : ""}</div>
</div></body></html>`;
}
