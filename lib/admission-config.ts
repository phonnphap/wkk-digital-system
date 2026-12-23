// 📁 วางที่: lib/admission-config.ts  [ทับของเดิม]
export type Level = "p1" | "m1" | "m4";
export type Program = "regular" | "mep" | "iep" | "msp" | "sci" | "mathen" | "talent";
export type Zone = "in" | "out";

export const SCHOOL = {
  name: "โรงเรียนวัดเขียนเขต", tambon: "บึงยี่โถ", amphoe: "ธัญบุรี", province: "ปทุมธานี", zipcode: "12130",
  area: "สำนักงานเขตพื้นที่การศึกษาประถมศึกษาปทุมธานี เขต 2",
};

export const LEVELS: Record<Level, { label: string; full: string; code: string; prev: string }> = {
  p1: { label: "ป.1", full: "ชั้นประถมศึกษาปีที่ 1", code: "P1", prev: "ชั้นอนุบาลปีที่ 3" },
  m1: { label: "ม.1", full: "ชั้นมัธยมศึกษาปีที่ 1", code: "M1", prev: "ชั้นประถมศึกษาปีที่ 6" },
  m4: { label: "ม.4", full: "ชั้นมัธยมศึกษาปีที่ 4", code: "M4", prev: "ชั้นมัธยมศึกษาปีที่ 3" },
};

export const PROGRAMS: Record<Program, string> = {
  regular: "ห้องเรียนปกติ", mep: "MEP", iep: "IEP", msp: "MSP",
  sci: "วิทย์-คณิต นวัตกรรมและเทคโนโลยี", mathen: "คณิตศาสตร์–ภาษาอังกฤษ", talent: "ความสามารถพิเศษ",
};
/** ชื่อโฟลเดอร์ใน OneDrive (สั้น ไม่มีอักขระต้องห้าม) */
export const PROGRAM_FOLDER: Record<Program, string> = {
  regular: "ห้องเรียนปกติ", mep: "MEP", iep: "IEP", msp: "MSP", sci: "วิทย์-คณิต", mathen: "คณิต-อังกฤษ", talent: "ความสามารถพิเศษ",
};
/** ห้อง/แผนการเรียนที่เปิดรับของแต่ละระดับ (ตามใบสมัครกระดาษ ปีการศึกษา 2570) */
export const LEVEL_PROGRAMS: Record<Level, Program[]> = {
  p1: ["regular", "mep", "iep"],
  m1: ["regular", "mep", "iep", "msp", "talent"],
  m4: ["sci", "mathen", "talent"],
};
export const TALENTS = ["ด้านดนตรีไทย", "ด้านขับร้องเพลงไทย", "ด้านนาฏศิลป์ไทย", "ด้านขับร้องเพลงไทยลูกทุ่ง"];
export const ZONES: Record<Zone, string> = { in: "ในเขต", out: "นอกเขต" };

/** OneDrive (general@khienkhet.ac.th):
 *  สมัครเรียน/{ระดับ}/{ห้อง}/{ในเขต|นอกเขต}/{เลขที่ใบสมัคร}_{ชื่อ}_{สกุล}/{เลขที่ใบสมัคร}_{ชื่อ}_{สกุล}_{NN}_{ชื่อเอกสาร}.{นามสกุลไฟล์} */
export const ODRIVE_ROOT = "สมัครเรียน";
export const folderFor = (l: Level, p: Program, z: Zone) =>
  [ODRIVE_ROOT, LEVELS[l].label, PROGRAM_FOLDER[p], ZONES[z]].join("/");

export type DocCtx = {
  level: Level; zone: Zone; program?: Program;
  father_status?: string; mother_status?: string; guardian_is?: string;
};
type Doc = {
  key: string; label: string; n: string; short: string;               // n = ลำดับในชื่อไฟล์, short = ชื่อสั้นในชื่อไฟล์
  req: (c: DocCtx) => boolean; show?: (c: DocCtx) => boolean; labelFor?: (c: DocCtx) => string;
};
const alive = (st?: string) => (st ?? "alive") === "alive";
const is = (st: string | undefined, v: string) => (st ?? "alive") === v;
const bothGone = (c: DocCtx) => !alive(c.father_status) && !alive(c.mother_status);
const special = (c: DocCtx) => ["mep", "iep", "msp"].includes(c.program ?? "");

export const DOCS: Doc[] = [
  { key: "photo", n: "01", short: "รูปถ่าย", label: "รูปถ่ายนักเรียน 1.5 นิ้ว (ถ่ายมาแล้วไม่เกิน 6 เดือน)", req: () => true },
  { key: "house_student", n: "02", short: "ทะเบียนบ้านนักเรียน", label: "สำเนาทะเบียนบ้านนักเรียน", req: () => true },
  { key: "birth_cert", n: "03", short: "สูติบัตร", label: "สำเนาสูติบัตรนักเรียน", req: () => true },
  { key: "idcard_student", n: "04", short: "บัตรประชาชนนักเรียน", label: "สำเนาบัตรประชาชนนักเรียน", req: (c) => c.level !== "p1" },
  { key: "prev_cert", n: "05", short: "หนังสือรับรองสถานศึกษาเดิม", label: "หนังสือรับรองจากสถานศึกษาเดิม", req: () => true, show: (c) => c.level === "p1" },
  { key: "transcript_p7", n: "06", short: "ปพ7", label: "ใบรับรองการศึกษา (ปพ.7)", req: () => true, show: (c) => c.level === "m1",
    labelFor: (c) => special(c) ? "ระเบียนแสดงผลการเรียน (ปพ.7) ที่แสดงผลการเรียนระดับชั้น ป.4-5" : "ใบรับรองการศึกษา (ปพ.7)" },
  { key: "transcript_front", n: "06", short: "ปพ1_หน้า", label: "ระเบียนแสดงผลการเรียน (ปพ.1) ด้านหน้า", req: () => true, show: (c) => c.level === "m4" },
  { key: "transcript_back", n: "07", short: "ปพ1_หลัง", label: "ระเบียนแสดงผลการเรียน (ปพ.1) ด้านหลัง", req: () => true, show: (c) => c.level === "m4" },
  // บิดา/มารดา: มีชีวิต = ทะเบียนบ้าน+บัตรประชาชน · เสียชีวิต = มรณบัตร · ติดต่อไม่ได้/ทอดทิ้ง = ทะเบียนราษฎร์
  { key: "house_father", n: "10", short: "ทะเบียนบ้านบิดา", label: "สำเนาทะเบียนบ้านบิดา", req: () => true, show: (c) => alive(c.father_status) },
  { key: "idcard_father", n: "11", short: "บัตรประชาชนบิดา", label: "สำเนาบัตรประชาชนบิดา", req: () => true, show: (c) => alive(c.father_status) },
  { key: "death_father", n: "12", short: "มรณบัตรบิดา", label: "สำเนามรณบัตรบิดา", req: () => true, show: (c) => is(c.father_status, "dead") },
  { key: "registry_father", n: "13", short: "ทะเบียนราษฎร์บิดา", label: "ทะเบียนราษฎร์/ทะเบียนบ้านที่แสดงว่าบิดาติดต่อไม่ได้-ทอดทิ้ง", req: () => true, show: (c) => is(c.father_status, "lost") },
  { key: "house_mother", n: "14", short: "ทะเบียนบ้านมารดา", label: "สำเนาทะเบียนบ้านมารดา", req: () => true, show: (c) => alive(c.mother_status) },
  { key: "idcard_mother", n: "15", short: "บัตรประชาชนมารดา", label: "สำเนาบัตรประชาชนมารดา", req: () => true, show: (c) => alive(c.mother_status) },
  { key: "death_mother", n: "16", short: "มรณบัตรมารดา", label: "สำเนามรณบัตรมารดา", req: () => true, show: (c) => is(c.mother_status, "dead") },
  { key: "registry_mother", n: "17", short: "ทะเบียนราษฎร์มารดา", label: "ทะเบียนราษฎร์/ทะเบียนบ้านที่แสดงว่ามารดาติดต่อไม่ได้-ทอดทิ้ง", req: () => true, show: (c) => is(c.mother_status, "lost") },
  // ผู้ปกครองที่ไม่ใช่บิดา/มารดา
  { key: "house_guardian", n: "20", short: "ทะเบียนบ้านผู้ปกครอง", label: "สำเนาทะเบียนบ้านผู้ปกครอง (กรณีนักเรียนไม่ได้อยู่กับบิดามารดา)", req: () => true, show: (c) => c.guardian_is === "other" },
  { key: "idcard_guardian", n: "21", short: "บัตรประชาชนผู้ปกครอง", label: "สำเนาบัตรประชาชนผู้ปกครอง (กรณีนักเรียนไม่ได้อยู่กับบิดามารดา)", req: () => true, show: (c) => c.guardian_is === "other" },
  { key: "guardian_proof", n: "22", short: "หนังสือรับรองผู้ปกครอง", label: "หนังสือรับรองการเป็นผู้ปกครอง / หนังสือมอบอำนาจ (บิดามารดาไม่อยู่ทั้งคู่)", req: () => true, show: bothGone },
  { key: "extra", n: "30", short: "เอกสารอื่น", label: "เอกสารอื่น ๆ (เช่น ใบเปลี่ยนชื่อ, เกียรติบัตรความสามารถพิเศษ)", req: () => false },
];

/** ชื่อต่อท้ายไฟล์ เช่น "01_รูปถ่าย" */
export const docFileStem = (key: string) => {
  const d = DOCS.find((x) => x.key === key);
  return d ? `${d.n}_${d.short}` : key;
};

/** รายการเอกสารที่ต้องแสดงสำหรับใบสมัครนี้ */
export const docsFor = (c: DocCtx) =>
  DOCS.filter((d) => !d.show || d.show(c)).map((d) => ({ ...d, label: d.labelFor?.(c) ?? d.label, required: d.req(c) }));

/** ดึง context จากแถวใบสมัครในฐานข้อมูล */
export const ctxOf = (a: any): DocCtx => ({
  level: a.level, zone: a.zone, program: a.program,
  father_status: a.father?.status ?? a.father_status, mother_status: a.mother?.status ?? a.mother_status,
  guardian_is: a.guardian?.is ?? a.guardian_is,
});

/** วิชาที่สอบ — ปรับได้ตามจริง */
export const SUBJECTS: Record<Level, string[]> = {
  p1: ["คะแนนรวม"],
  m1: ["คณิตศาสตร์", "วิทยาศาสตร์", "ภาษาอังกฤษ", "ภาษาไทย"],
  m4: ["คณิตศาสตร์", "วิทยาศาสตร์", "ภาษาอังกฤษ", "ภาษาไทย"],
};

export const STATUS: Record<string, { label: string; cls: string }> = {
  submitted: { label: "ส่งใบสมัครแล้ว รอตรวจ", cls: "bg-amber-100 text-amber-700 border-amber-300" },
  reviewing: { label: "กำลังตรวจสอบเอกสาร", cls: "bg-blue-100 text-blue-700 border-blue-300" },
  need_fix: { label: "ต้องแก้ไขเอกสาร", cls: "bg-orange-100 text-orange-700 border-orange-300" },
  approved: { label: "เอกสารผ่าน", cls: "bg-green-100 text-green-700 border-green-300" },
  rejected: { label: "ไม่ผ่านการตรวจสอบ", cls: "bg-red-100 text-red-700 border-red-300" },
};
export const RESULT: Record<string, { label: string; cls: string }> = {
  pending: { label: "รอประกาศ", cls: "bg-slate-100 text-slate-600 border-slate-300" },
  pass: { label: "ผ่านการคัดเลือก", cls: "bg-green-100 text-green-700 border-green-300" },
  reserve: { label: "ตัวสำรอง", cls: "bg-amber-100 text-amber-700 border-amber-300" },
  fail: { label: "ไม่ผ่านการคัดเลือก", cls: "bg-red-100 text-red-700 border-red-300" },
};

// ═══ PDPA — ประกาศความเป็นส่วนตัวสำหรับผู้สมัคร (ให้ฝ่ายบริหาร/ผู้รับผิดชอบข้อมูลของโรงเรียนตรวจทานข้อความก่อนใช้จริง) ═══
// เปลี่ยนข้อความแล้วให้เปลี่ยน PDPA_VERSION ด้วย ระบบจะบันทึกเวอร์ชันที่ผู้ปกครองยอมรับไว้ในใบสมัคร
export const PDPA_VERSION = "2570-1";
export const PDPA_CONTACT = "admin@khienkhet.ac.th";
export const PDPA_POINTS: string[] = [
  "ผู้ควบคุมข้อมูล: โรงเรียนวัดเขียนเขต สำนักงานเขตพื้นที่การศึกษาประถมศึกษาปทุมธานี เขต 2",
  "ข้อมูลที่เก็บ: ข้อมูลของนักเรียนและผู้ปกครองตามที่กรอกในใบสมัคร (ชื่อ เลขประจำตัวประชาชน วันเกิด ที่อยู่ เบอร์โทร อีเมล LINE ID ข้อมูลการศึกษา) และสำเนาเอกสารที่อัปโหลด เช่น ทะเบียนบ้าน บัตรประชาชน สูติบัตร ระเบียนผลการเรียน มรณบัตร",
  "วัตถุประสงค์: ใช้ตรวจสอบคุณสมบัติและสิทธิ์ในเขตพื้นที่บริการ พิจารณาคัดเลือก แจ้งผลและกำหนดการ ติดต่อผู้ปกครอง และจัดทำทะเบียนนักเรียนของผู้ที่ได้รับการคัดเลือก",
  "การเปิดเผย: เปิดเผยเฉพาะเจ้าหน้าที่ของโรงเรียนที่เกี่ยวข้องกับการรับนักเรียน และหน่วยงานต้นสังกัดตามที่กฎหมายกำหนด การประกาศคะแนน/ผลแบบรายการจะแสดงเฉพาะเลขที่นั่งสอบ ไม่แสดงชื่อ",
  "ระยะเวลาเก็บ: เก็บตามระยะเวลาที่กฎหมายและระเบียบของทางราชการกำหนด และลบหรือทำลายเมื่อสิ้นสุดความจำเป็น",
  "สิทธิของเจ้าของข้อมูล: ขอเข้าถึง แก้ไข ลบ หรือคัดค้านการใช้ข้อมูลได้ โดยติดต่อโรงเรียน",
];
