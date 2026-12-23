import fs from "node:fs";

const dir = "app/(app)/supervision";
const jobs = {
  "settings/page.tsx": [
    ['senior: "ครู คศ.3 ขึ้นไป" }', 'senior: "ครู คศ.3 ขึ้นไป", senior2: "ครู คศ.2" }'],
    ['useState("head")', 'useState("senior")'],
    ['const people = users.filter(isEligible);',
     'const people = users.filter(isEligible);\n  const choices = people.filter(u => {\n    const p = String(u.position ?? "");\n    if (kind === "deputy") return u.role === "deputy_director" || p.includes("รองผู้อำนวยการ");\n    if (kind === "senior") return /คศ\\.?\\s*[345]/.test(p);\n    return /คศ\\.?\\s*2/.test(p);\n  });'],
    ['setUid(people.find(', 'setUid(choices.find('],
    ['<datalist id="people">{people.map(', '<datalist id="people">{choices.map('],
    ['onChange={e => setKind(e.target.value)}', 'onChange={e => { setKind(e.target.value); setQ(""); setUid(""); }}'],
    ['Object.entries(KINDS).map(', 'Object.entries(KINDS).filter(([k]) => k !== "head").map('],
  ],
  "page.tsx": [
    ['senior: "ครู คศ.3+" }', 'senior: "ครู คศ.3+", senior2: "ครู คศ.2" }'],
  ],
};

const out = {}, missing = [];
for (const [file, list] of Object.entries(jobs)) {
  const path = `${dir}/${file}`;
  let text = fs.readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  if (text.includes("senior2")) { missing.push(`${file}: แก้ไปแล้ว`); continue; }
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
