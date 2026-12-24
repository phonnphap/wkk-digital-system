import JSZip from "jszip";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const kids = (e: Element, n: string) => Array.from(e.children).filter(c => c.localName === n);
function para(doc: Document, text: string) {
  const p = doc.createElementNS(W, "w:p"), r = doc.createElementNS(W, "w:r"), t = doc.createElementNS(W, "w:t");
  t.setAttribute("xml:space", "preserve");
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

// รูปลายเซ็น (data URI จาก users.signature_url) → run ที่มีรูปใน Word
async function signatureRun(zip: JSZip, doc: Document, dataUrl: string, n: number) {
  const m = dataUrl?.match(/^data:image\/(png|jpeg);base64,(.+)$/);
  if (!m) return null;
  const [, ext, data] = m;
  const bmp = await createImageBitmap(await (await fetch(dataUrl)).blob());
  let cy = 457200, cx = Math.round(cy * bmp.width / bmp.height);
  if (cx > 1800000) { cy = Math.round(cy * 1800000 / cx); cx = 1800000; }
  const rid = `rIdSig${n}`;
  zip.file(`word/media/sig${n}.${ext}`, data, { base64: true });

  const relPath = "word/_rels/document.xml.rels";
  const rels = await zip.file(relPath)!.async("string");
  zip.file(relPath, rels.replace("</Relationships>", `<Relationship Id="${rid}" Type="${R}/image" Target="media/sig${n}.${ext}"/></Relationships>`));
  const types = await zip.file("[Content_Types].xml")!.async("string");
  if (!types.includes(`Extension="${ext}"`))
    zip.file("[Content_Types].xml", types.replace("</Types>", `<Default Extension="${ext}" ContentType="image/${ext}"/></Types>`));

  const run = `<w:r xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${9000 + n}" name="sig${n}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${9000 + n}" name="sig${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  return doc.importNode(new DOMParser().parseFromString(run, "application/xml").documentElement, true);
}

export async function fillTemplate(supabase: any, id: string) {
  const [s, scores, sat, people] = await Promise.all([
    supabase.from("sv_sessions").select("*,teacher:users!teacher_id(title,first_name,last_name)").eq("id", id).single(),
    supabase.from("sv_scores").select("*").eq("session_id", id),
    supabase.from("sv_satisfaction").select("*").eq("session_id", id).maybeSingle(),
    supabase.from("users").select("id,title,first_name,last_name,role,signature_url"),
  ]);
  const bad = s.error ?? scores.error ?? people.error;
  if (bad) throw bad;
  const users = people.data;
  const ids = [...new Set(scores.data.map((c: any) => c.evaluator_id))] as string[];
  const name = (u: any) => (u ? `${u.title ?? ""}${u.first_name ?? ""} ${u.last_name ?? ""}` : "");
  const res = await fetch("/supervision-template.docx");
  if (!res.ok) throw new Error("ไม่พบไฟล์ต้นฉบับ supervision-template.docx");
  const file = await res.arrayBuffer();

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

    const evaluator = users.find((u: any) => u.id === ev);
    const end = kids(body, "sectPr")[0] ?? null;
    const add = (p: Element) => body.insertBefore(p, end);
    ["ข้อมูลจากระบบ", `ผู้รับการนิเทศ: ${name(s.data.teacher)}`, `วันที่ ${s.data.supervise_date} เวลา ${s.data.time_text ?? "-"} ห้อง ${s.data.room ?? "-"}`,
      `ผู้นิเทศ: ${name(evaluator)}`, ...mine.map((c: any) => `ข้อเสนอแนะด้านที่ ${c.form_no}: ${c.comment || "-"}`)]
      .forEach(l => add(para(xml, l)));

    // ลายเซ็น: ขึ้นเมื่อเจ้าของดำเนินการแล้ว ส่วน ผอ. เว้นไว้ให้ลงนามเอง
    const signers: [any, boolean, string][] = [
      [evaluator, mine.length > 0, "ผู้นิเทศ"],
      [users.find((u: any) => u.id === s.data.teacher_id), !!sat.data, "ผู้รับการนิเทศ"],
      [users.find((u: any) => u.role === "director"), false, "ผู้อำนวยการโรงเรียน"],
    ];
    for (let n = 0; n < signers.length; n++) {
      const [u, signed, role] = signers[n];
      const image = signed ? await signatureRun(zip, xml, u?.signature_url ?? "", n + 1) : null;
      const line = para(xml, "ลงชื่อ ");
      if (image) line.appendChild(image);
      line.appendChild(para(xml, `${image ? " " : "........................ "}${role}`).firstChild!);
      const who = para(xml, `(${name(u) || "........................"})`);
      [line, who].forEach(p => {
        const pr = xml.createElementNS(W, "w:pPr"), jc = xml.createElementNS(W, "w:jc");
        jc.setAttributeNS(W, "w:val", "right"); pr.appendChild(jc); p.insertBefore(pr, p.firstChild); add(p);
      });
    }

    zip.file("word/document.xml", new XMLSerializer().serializeToString(xml));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await zip.generateAsync({ type: "blob" }));
    a.download = `สมุดนิเทศ_${name(s.data.teacher)}_${name(evaluator)}.docx`;
    a.click();
  }
}
