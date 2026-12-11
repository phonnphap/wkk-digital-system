// path: lib/donations/excel.ts — ส่งออกสรุปให้การเงิน (ทำงานในเบราว์เซอร์)
import type { Donation } from "./shared";

export const bangkokDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
const KIND = { transfer: "เงินโอน", cash: "เงินสด", gift: "ของขวัญ" } as const;

export async function buildExcel(items: Donation[]): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const byClass = wb.addWorksheet("สรุปรายชั้น");
  const byDay = wb.addWorksheet("สรุปรายวัน");
  const all = wb.addWorksheet("รายการทั้งหมด");

  const rows = [...items].sort((a, b) => a.created_at.localeCompare(b.created_at));
  all.columns = [
    ["วันที่", 13], ["ไฟล์", 16], ["ชื่อในภาพ", 42], ["ชั้น", 9], ["ประเภท", 10], ["จำนวนเงิน", 13],
    ["ของขวัญ", 30], ["สถานะเงิน", 12], ["ครูผู้บันทึก", 24], ["โพสต์แล้ว", 11],
  ].map(([header, width]) => ({ header: header as string, width: width as number }));
  for (const d of rows) {
    all.addRow([
      bangkokDay(d.created_at), d.file_name, d.display_name, d.room, KIND[d.kind],
      d.kind === "gift" ? null : Number(d.amount), d.gift ?? "",
      d.kind === "gift" ? "-" : d.money_confirmed_at ? "ยืนยันแล้ว" : "รอตรวจ",
      d.created_by_name, d.posted_at ? "ใช่" : "",
    ]);
  }
  all.getColumn(6).numFmt = "#,##0.00";

  // ยอดสรุปเป็นสูตร อ้างอิงชีตรายการทั้งหมด การเงินตรวจสอบย้อนได้
  const last = Math.max(rows.length + 1, 2);
  const ref = (col: string) => `'รายการทั้งหมด'!$${col}$2:$${col}$${last}`;
  const summary = (ws: typeof byClass, label: string, keyCol: string, keyOf: (d: Donation) => string) => {
    ws.columns = [label, "เงินโอน", "เงินสด", "รวมเงิน", "ยืนยันแล้ว", "รอตรวจ", "ของขวัญ (รายการ)"]
      .map(header => ({ header, width: 18 }));
    const keys = [...new Set(rows.map(keyOf))].sort((a, b) => a.localeCompare(b, "th", { numeric: true }));
    keys.forEach((key, i) => {
      const n = i + 2;
      const mine = rows.filter(d => keyOf(d) === key);
      const sum = (f: (d: Donation) => boolean) => mine.filter(f).reduce((s, d) => s + Number(d.amount ?? 0), 0);
      const by = (col: string, value: string, result: number) =>
        ({ formula: `SUMIFS(${ref("F")},${ref(keyCol)},$A${n},${ref(col)},"${value}")`, result });
      ws.addRow([
        key,
        by("E", "เงินโอน", sum(d => d.kind === "transfer")),
        by("E", "เงินสด", sum(d => d.kind === "cash")),
        { formula: `B${n}+C${n}`, result: sum(d => d.kind !== "gift") },
        by("H", "ยืนยันแล้ว", sum(d => d.kind !== "gift" && !!d.money_confirmed_at)),
        by("H", "รอตรวจ", sum(d => d.kind !== "gift" && !d.money_confirmed_at)),
        { formula: `COUNTIFS(${ref(keyCol)},$A${n},${ref("E")},"ของขวัญ")`, result: mine.filter(d => d.kind === "gift").length },
      ]);
    });
    if (keys.length) {
      const end = keys.length + 1;
      const total = ws.addRow(["รวมทั้งหมด"]);
      for (let c = 2; c <= 7; c++) {
        const L = String.fromCharCode(64 + c);
        let result = 0;
        for (let r = 2; r <= end; r++) result += (ws.getCell(r, c).value as { result: number }).result;
        total.getCell(c).value = { formula: `SUM(${L}2:${L}${end})`, result };
      }
      total.font = { bold: true };
    }
    for (let c = 2; c <= 6; c++) ws.getColumn(c).numFmt = "#,##0.00";
  };
  summary(byClass, "ชั้น", "D", d => d.room);
  summary(byDay, "วันที่", "A", d => bangkokDay(d.created_at));

  for (const ws of [byClass, byDay, all]) {
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  }
  return new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
