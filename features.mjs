import fs from "node:fs";

const dir = "app/(app)/supervision";
const jobs = {
  "page.tsx": [
    ['disabled={busy || !date || (isAdmin && !teacher)}', 'disabled={busy || !date || (isAdmin && !teacher) || (!methods.length && !methodOther.trim())}'],
    ['รูปแบบการจัดการเรียนรู้ (เลือกแล้ว', 'รูปแบบการจัดการเรียนรู้ * ต้องเลือกหรือพิมพ์อย่างน้อย 1 (เลือกแล้ว'],
  ],
  "settings/page.tsx": [
    [/<section className="rounded-2xl border bg-white p-4">\s*<h2 className="mb-1 font-black">กลุ่มพิเศษ[\s\S]*?<\/section>/, m => `{sc.isAdmin && (${m})}`],
  ],
  "assign/page.tsx": [
    ['ผู้นิเทศต่อครู 1 คน ', 'ผู้นิเทศต่อครู 1 คน (ไม่รวมรอง) '],
  ],
};

const out = {}, missing = [];
for (const [file, list] of Object.entries(jobs)) {
  const path = `${dir}/${file}`;
  let text = fs.readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  if (text.includes("(ไม่รวมรอง)") || text.includes("{sc.isAdmin && (<section") || text.includes("อย่างน้อย 1 (เลือกแล้ว")) { missing.push(`${file}: แก้ไปแล้ว`); continue; }
  for (const [from, to] of list) {
    const hit = typeof from === "string" ? text.includes(from) : from.test(text);
    if (!hit) missing.push(`${file}: ไม่พบ ${from}`);
    else text = text.replace(from, typeof to === "string" ? () => to : to);
  }
  out[path] = text;
}
if (missing.length) {
  console.log("ยังไม่ได้แก้ไฟล์ใดเลย:\n" + missing.join("\n"));
  process.exit(1);
}
for (const [path, text] of Object.entries(out)) {
  fs.writeFileSync(path, text);
  console.log("แก้แล้ว", path);
}
console.log("เสร็จ");
