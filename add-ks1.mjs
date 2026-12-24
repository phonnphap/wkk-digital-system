import fs from "node:fs";

const dir = "app/(app)/supervision";
const jobs = {
  "settings/page.tsx": [
    ['senior2: "ครู คศ.2" }', 'senior2: "ครู คศ.2", senior1: "ครู คศ.1 (นิเทศ คศ.1/อัตราจ้าง)" }'],
    ['if (kind === "senior") return', 'if (kind === "senior1") return /คศ\\.?\\s*1/.test(p);\n    if (kind === "senior") return'],
    ['filter(([k]) => k !== "head")', 'filter(([k]) => k !== "head" && (sc.isAdmin || k !== "senior1"))'],
    ['<button onClick={() => remove(v)} className="text-red-600">ลบ</button>',
     '{(sc?.isAdmin || v.kind !== "senior1") && <button onClick={() => remove(v)} className="text-red-600">ลบ</button>}'],
  ],
  "page.tsx": [
    ['senior2: "ครู คศ.2" }', 'senior2: "ครู คศ.2", senior1: "ครู คศ.1" }'],
  ],
};

const out = {}, missing = [];
for (const [file, list] of Object.entries(jobs)) {
  const path = `${dir}/${file}`;
  let text = fs.readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  if (text.includes("senior1")) { missing.push(`${file}: แก้ไปแล้ว`); continue; }
  for (const [from, to] of list) {
    if (!text.includes(from)) missing.push(`${file}: ไม่พบ ${from}`);
    else text = text.replace(from, () => to);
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
