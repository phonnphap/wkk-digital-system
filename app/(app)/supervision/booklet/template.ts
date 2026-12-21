import JSZip from "jszip";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const kids = (e: Element, n: string) => Array.from(e.children).filter(c => c.localName === n);
function para(doc: Document, text: string) {
  const p = doc.createElementNS(W, "w:p"), r = doc.createElementNS(W, "w:r"), t = doc.createElementNS(W, "w:t");
  t.textContent = text; r.appendChild(t); p.appendChild(r); return p;
}
// ใส่ ✓ ในช่อง (ตาราง, แถว, คอลัมน์ของกริด) นับรวมช่องที่ผสาน
function tick(tables: Element[], ti: number, ri: number, col: number) {
  const row = kids(tables[ti], "tr")[ri];
  let at = 0;
  for (const cell of kids(row, "tc")) {
    const span = Number(cell.getElementsByTagNameNS(W, "gridSpan")[0]?.getAttributeNS(W, "val") ?? 1);
    if (col < at + span) { cell.appendChild(para(cell.ownerDocument, "✓")); return; }
    at += span;
  }
}
// [ตาราง, แถว, คอลัมน์ของคะแนน 4] เรียงตามข้อ
const MAP: Record<number, number[][]> = {
  1: [3, 6, 7, 9, 11, 12, 13, 14].map(r => [0, r, 2]),
  2: [2, 4, 5, 6, 7, 8, 9, 10].map(r => [2, r, 2]),
  3: [[4, 2, 4], [4, 3, 4], [4, 5, 4], [5, 2, 3], [5, 3, 3], [5, 4, 3], [5, 5, 3]],
};
const SAT_ROWS = [[2], [3], [4], [5], [7, 8, 9], [10], [11], [12], [13], [14]];

export async function fillTemplate(supabase: any, id: string) {
  const [s, scores, sat] = await Promise.all([
    supabase.from("sv_sessions").select("*,teacher:users!teacher_id(title,first_name,last_name)").eq("id", id).single(),
    supabase.from("sv_scores").select("*,evaluator_id").eq("session_id", id),
    supabase.from("sv_satisfaction").select("*").eq("session_id", id).maybeSingle(),
  ]);
  if (s.error || scores.error) throw s.error ?? scores.error;
  const ids = [...new Set(scores.data.map((c: any) => c.evaluator_id))] as string[];
  const { data: users } = await supabase.from("users").select("id,title,first_name,last_name").in("id", ids);
  const name = (u: any) => `${u?.title ?? ""}${u?.first_name ?? ""} ${u?.last_name ?? ""}`;
  const file = await (await fetch("/supervision-template.docx")).arrayBuffer();

  // 1 ผู้นิเทศ = 1 เล่ม (ยังไม่มีคะแนนจะได้เล่มเปล่า)
  for (const ev of ids.length ? ids : [""]) {
    const zip = await JSZip.loadAsync(file);
    const xml = new DOMParser().parseFromString(await zip.file("word/document.xml")!.async("string"), "application/xml");
    const body = xml.getElementsByTagNameNS(W, "body")[0];
    const tables = kids(body, "tbl");
    const mine = scores.data.filter((c: any) => c.evaluator_id === ev);
    mine.forEach((c: any) => MAP[c.form_no].forEach(([t, r, col], i) => {
      const v = c.items[i + 1];
      if (v > 0) tick(tables, t, r, col + 4 - v);
    }));
    SAT_ROWS.forEach((rows, i) => { const v = sat.data?.items[i + 1]; if (v) rows.forEach(r => tick(tables, 8, r, 7 - v)); });
    const lines = ["ข้อมูลจากระบบ", `ผู้รับการนิเทศ: ${name(s.data.teacher)}`, `วันที่ ${s.data.supervise_date} เวลา ${s.data.time_text ?? "-"} ห้อง ${s.data.room ?? "-"}`,
      `ผู้นิเทศ: ${name(users?.find((u: any) => u.id === ev))}`, ...mine.map((c: any) => `ข้อเสนอแนะด้านที่ ${c.form_no}: ${c.comment || "-"}`)];
    const end = kids(body, "sectPr")[0] ?? null;
    lines.forEach(l => body.insertBefore(para(xml, l), end));
    zip.file("word/document.xml", new XMLSerializer().serializeToString(xml));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await zip.generateAsync({ type: "blob" }));
    a.download = `สมุดนิเทศ_${name(s.data.teacher)}_${name(users?.find((u: any) => u.id === ev))}.docx`;
    a.click();
  }
}
