// 📁 วางที่: lib/admission-export.ts  [ใหม่ — ต้อง npm i xlsx]
import { LEVELS, PROGRAMS, PROGRAM_FOLDER, ZONES, STATUS, RESULT, LEVEL_PROGRAMS, type Level, type Program } from "@/lib/admission-config";

export type ExportMode = "rooms" | "programs" | "all";

const fullName = (a: any) => `${a.prefix ?? ""}${a.first_name} ${a.last_name}`.trim();
const bad = /[\\/?*\[\]:]/g;
const sheetName = (s: string, used: Set<string>) => {
  let n = s.replace(bad, "-").slice(0, 31) || "Sheet", i = 2;
  while (used.has(n)) n = `${s.replace(bad, "-").slice(0, 28)}_${i++}`;
  used.add(n); return n;
};
const examNum = (a: any) => Number(String(a.exam_no ?? "").split("-")[1]) || 0;

/** ส่งออกเป็นไฟล์ .xlsx (ทำงานบนเบราว์เซอร์ ใช้ SheetJS) — คืนจำนวนชีตที่สร้าง ถ้า 0 = ไม่มีข้อมูลให้ส่งออก */
export async function exportAdmissionExcel(apps: any[], level: Level, year: number, mode: ExportMode, XLSXMod?: any): Promise<number> {
  const XLSX = XLSXMod ?? (await import("xlsx"));
  const wb = XLSX.utils.book_new();
  const used = new Set<string>();
  const L = LEVELS[level].label;

  const addSheet = (name: string, title: string, header: string[], rows: any[][], widths: number[]) => {
    const ws = XLSX.utils.aoa_to_sheet([[title], [], header, ...rows]);
    ws["!cols"] = widths.map((w) => ({ wch: w }));
    ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(header.length - 1, 1) } }];
    XLSX.utils.book_append_sheet(wb, ws, sheetName(name, used));
  };

  if (mode === "rooms") {
    // ชีตละห้องสอบ: รายชื่อติดหน้าห้อง + ช่องลงลายมือชื่อ (ไม่มีเลขบัตรประชาชน)
    const rooms = new Map<number, any[]>();
    apps.filter((a) => a.exam_room).forEach((a) => { const k = a.exam_room as number; rooms.set(k, [...(rooms.get(k) ?? []), a]); });
    Array.from(rooms.keys()).sort((x, y) => x - y).forEach((r) => {
      const list = rooms.get(r)!.sort((a, b) => (a.exam_seat ?? 0) - (b.exam_seat ?? 0));
      addSheet(`ห้องสอบ ${r}`, `รายชื่อผู้เข้าสอบ ${L} ห้องสอบที่ ${r} ปีการศึกษา ${year}`,
        ["ที่นั่ง", "เลขที่นั่งสอบ", "ชื่อ-สกุล", "ห้อง/แผนที่สมัคร", "ลายมือชื่อ", "หมายเหตุ"],
        list.map((a) => [a.exam_seat, a.exam_no, fullName(a), PROGRAMS[a.program as Program], "", ""]), [8, 14, 32, 26, 24, 18]);
    });
  } else if (mode === "programs") {
    // ชีตละห้อง/แผนที่สมัคร
    LEVEL_PROGRAMS[level].forEach((p) => {
      const list = apps.filter((a) => a.program === p).sort((a, b) => (a.zone === b.zone ? a.application_no.localeCompare(b.application_no) : a.zone === "in" ? -1 : 1));
      if (!list.length) return;
      addSheet(PROGRAM_FOLDER[p], `รายชื่อผู้สมัคร ${L} ${PROGRAMS[p]} ปีการศึกษา ${year} (${list.length} คน)`,
        ["ลำดับ", "เลขที่ใบสมัคร", "เลขที่นั่งสอบ", "ห้องสอบ", "เขต", "ชื่อ-สกุล", "โทรนักเรียน", "โทรผู้ปกครอง", "สถานะเอกสาร"],
        list.map((a, i) => [i + 1, a.application_no, a.exam_no ?? "", a.exam_room ?? "", ZONES[a.zone as "in" | "out"], fullName(a), a.student_phone ?? "", a.guardian?.phone ?? "", STATUS[a.status]?.label ?? a.status]),
        [7, 14, 14, 10, 9, 32, 14, 14, 22]);
    });
  } else {
    // ข้อมูลทั้งหมด (สำหรับเจ้าหน้าที่ — มีเลขบัตรประชาชน ห้ามติดประกาศ)
    const list = [...apps].sort((a, b) => a.application_no.localeCompare(b.application_no));
    const ex = (a: any, k: string) => a.extra?.[k] ?? "";
    addSheet("ทั้งหมด", `ข้อมูลผู้สมัคร ${L} ปีการศึกษา ${year} (${list.length} คน) — ข้อมูลส่วนบุคคล ห้ามเผยแพร่`,
      ["เลขที่ใบสมัคร", "เลขที่นั่งสอบ", "ห้องสอบ", "ที่นั่ง", "ห้อง/แผน", "ความสามารถพิเศษ", "เขต", "เลขบัตรประชาชน", "คำนำหน้า", "ชื่อ", "นามสกุล", "เพศ", "วันเกิด",
        "โทรนักเรียน", "โรงเรียนเดิม", "GPA", "ผู้ปกครอง", "ความเกี่ยวข้อง", "โทรผู้ปกครอง", "อีเมล", "LINE ID", "ย้ายเข้าทะเบียนบ้านเมื่อ",
        "สถานะเอกสาร", "ข้อความแจ้งแก้ไข", "คะแนนรวม", "อันดับ", "ผลการคัดเลือก", "ยอมรับ PDPA เมื่อ"],
      list.map((a) => [a.application_no, a.exam_no ?? "", a.exam_room ?? "", a.exam_seat ?? "", PROGRAMS[a.program as Program], a.talent_type ?? "", ZONES[a.zone as "in" | "out"],
        String(a.idcard), a.prefix, a.first_name, a.last_name, a.sex, a.birthdate, a.student_phone ?? "", a.prev_school ?? "", a.gpa ?? "",
        a.guardian?.name ?? "", a.guardian?.relationship ?? "", a.guardian?.phone ?? "", a.contact_email ?? "", a.line_id ?? "", a.house_since ?? (ex(a, "house_since_birth") === "1" ? "ตั้งแต่เกิด" : ""),
        STATUS[a.status]?.label ?? a.status, a.fix_note ?? "", a.exam_total ?? "", a.exam_rank ?? "", a.result && a.result !== "pending" ? RESULT[a.result]?.label : "",
        a.pdpa_accepted_at ? new Date(a.pdpa_accepted_at).toLocaleDateString("th-TH") : ""]),
      [14, 12, 8, 8, 18, 18, 9, 16, 10, 16, 18, 6, 12, 13, 22, 6, 24, 12, 13, 26, 16, 14, 20, 30, 9, 7, 16, 14]);
  }

  if (wb.SheetNames.length === 0) return 0;
  const tag = { rooms: "ห้องสอบ", programs: "แยกตามห้อง", all: "ทั้งหมด" }[mode];
  XLSX.writeFile(wb, `ผู้สมัคร_${L}_${year}_${tag}.xlsx`);
  return wb.SheetNames.length;
}
