import fs from "node:fs";

const dir = "app/(app)/supervision";
for (const f of ["page.tsx", "scope.ts", "summary/page.tsx"]) {
  const path = `${dir}/${f}`;
  const old = fs.readFileSync(path, "utf8");
  const text = old.replace(/([\w.?]+)\?\.includes\("subject_dept_head"\)/g, 'String($1).includes("subject_dept_head")');
  fs.writeFileSync(path, text);
  console.log(text === old ? "ไม่มีการเปลี่ยน" : "แก้แล้ว", path);
}