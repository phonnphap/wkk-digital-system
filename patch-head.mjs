// วางไว้โฟลเดอร์หลักของโปรเจกต์ แล้วรัน: node patch-head.mjs
import fs from "node:fs";

const found = [];
(function walk(dir) {
  if (fs.existsSync(`${dir}/assign/page.tsx`) && fs.existsSync(`${dir}/page.tsx`)) found.push(dir);
  for (const e of fs.readdirSync(dir, { withFileTypes: true }))
    if (e.isDirectory() && !["node_modules", ".next", ".git"].includes(e.name)) walk(`${dir}/${e.name}`);
})(".");
if (found.length !== 1) {
  console.log(found.length ? "พบหลายโฟลเดอร์:\n" + found.join("\n") : "ไม่พบโฟลเดอร์ supervision ในโปรเจกต์นี้");
  process.exit(1);
}
const root = found[0];
console.log("พบโฟลเดอร์", root);
const HOOK = 'import { useScope } from "../scope";\n';
const addImport = ['import Link from "next/link";\n', 'import Link from "next/link";\n' + HOOK];
const guard = 'if (!sc) return <p className="p-4">กำลังโหลด...</p>;\n  if (!sc.canView) return <p className="p-4">ไม่มีสิทธิ์เข้าหน้านี้</p>;';
const guardMain = ['return (\n    <main', guard + '\n\n  return (\n    <main'];

const edits = {
  "page.tsx": [
    ['position,department_id")', 'position,department_id,extra_roles")'],
    ['const isAdmin = ["admin", "director", "deputy_director"].includes(d.me.role);',
     'const isAdmin = ["admin", "director", "deputy_director"].includes(d.me.role);\n  const isHead = !!d.me.department_id && !!d.me.extra_roles?.includes("subject_dept_head");\n  const can = (dep: string) => isAdmin || (isHead && dep === d.me.department_id);'],
    ['const rows = d.sessions.filter((s: any) => !filter || s.department_id === filter);',
     'const rows = d.sessions.filter((s: any) => (!isHead || can(s.department_id)) && (!filter || s.department_id === filter));'],
    ['  const isHead = d.evs.some((v: any) => v.user_id === d.me.id && v.kind === "head");\n', ''],
    ['isAdmin || s.teacher_id === d.me.id || (isHead && s.department_id === d.me.department_id));', 'can(s.department_id) || s.teacher_id === d.me.id);'],
    ['{(isAdmin || d.evs.some((v: any) => v.user_id === d.me.id && v.kind === "head")) && <a', '{(isAdmin || isHead) && <a'],
    ['{isAdmin && <a ', '{(isAdmin || isHead) && <a '],
    ['{(isAdmin || s.teacher_id === d.me.id) && <button', '{(can(s.department_id) || s.teacher_id === d.me.id) && <button'],
    ['{(isAdmin || mine) && <button', '{(can(s.department_id) || mine) && <button'],
    ['{isAdmin && <button className="text-xs text-red-600', '{can(s.department_id) && <button className="text-xs text-red-600'],
    ['{(isAdmin || mine || ids.includes(d.me.id) || (isHead && s.department_id === d.me.department_id)) && ', '{(can(s.department_id) || mine || ids.includes(d.me.id)) && '],
    ['{isAdmin && <select className={box + " sm:col-span-2"}', '{(isAdmin || isHead) && <select className={box + " sm:col-span-2"}'],
    ['u.department_id && isEligible(u))', 'u.department_id && can(u.department_id) && isEligible(u))'],
  ],
  "assign/page.tsx": [
    addImport,
    ['const [cand, setCand] = useState<any[]>([]);',
     'const [cand, setCand] = useState<any[]>([]);\n  const sc = useScope();\n  useEffect(() => { if (sc && !sc.isAdmin && sc.heads[0]) setDep(sc.heads[0]); }, [sc]);'],
    ['if (!d) return <p className="p-4">กำลังโหลด...</p>;', 'if (!d) return <p className="p-4">กำลังโหลด...</p>;\n  ' + guard],
    ['d.deps.map(', 'd.deps.filter((x: any) => sc.can(x.id)).map('],
  ],
  "settings/page.tsx": [
    addImport,
    ['const [kind, setKind] = useState("head");', 'const [kind, setKind] = useState("head");\n  const sc = useScope();'],
    ['position,role")', 'position,role,department_id")'],
    ['const people = users.filter(isEligible);', 'const people = users.filter(isEligible);\n  const tagPeople = people.filter(u => sc?.can(u.department_id));'],
    ['people.find(x =>', 'tagPeople.find(x =>'],
    guardMain,
    ['<option value="all">ทุกกลุ่มสาระ</option>', '{sc.isAdmin && <option value="all">ทุกกลุ่มสาระ</option>}'],
    ['{deps.map(d => <option', '{deps.filter(d => sc.can(d.id)).map(d => <option'],
    ['{deps.map(d => (', '{deps.filter(d => sc.can(d.id)).map(d => ('],
    ['<input list="people" className={box} placeholder="ค้นหาชื่อ"',
     '<datalist id="tagpeople">{tagPeople.map(u => <option key={u.id} value={label(u)} />)}</datalist>\n          <input list="tagpeople" className={box} placeholder="ค้นหาชื่อ"'],
    ['{tags.map(t => (', '{tags.filter(t => tagPeople.some(u => u.id === t.user_id)).map(t => ('],
  ],
  "summary/page.tsx": [
    ['select("id,role")', 'select("id,role,extra_roles,department_id")'],
    ['const sessions = all.filter(',
     'const self = users.find((u: any) => u.id === me);\n      const head = self?.extra_roles?.includes("subject_dept_head") ? self.department_id : null;\n      const sessions = all.filter('],
    ['|| evs.some((v: any) => v.user_id === me && v.kind === "head" && v.department_id === s.department_id));', '|| (head && s.department_id === head));'],
  ],
  "import/page.tsx": [
    addImport,
    ['const [rows, setRows] = useState<any[]>([]);', 'const [rows, setRows] = useState<any[]>([]);\n  const sc = useScope();'],
    ['u?.department_id ? u.id : null', 'u?.department_id && sc?.can(u.department_id) ? u.id : null'],
    guardMain,
    ['ไม่พบชื่อ หรือไม่มีกลุ่มสาระ', 'ไม่พบชื่อ ไม่มีกลุ่มสาระ หรืออยู่นอกกลุ่มของคุณ'],
  ],
};

const scope = `"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase: any = createClient();
export type Scope = { isAdmin: boolean; heads: string[]; canView: boolean; can: (dep: string) => boolean };

export function useScope() {
  const [scope, setScope] = useState<Scope | null>(null);
  useEffect(() => {
    (async () => {
      const { data: me } = await supabase.rpc("sv_me");
      const { data: u } = await supabase.from("users").select("role,extra_roles,department_id").eq("id", me).maybeSingle();
      const isAdmin = ["admin", "director", "deputy_director"].includes(u?.role);
      const heads: string[] = u?.extra_roles?.includes("subject_dept_head") && u.department_id ? [u.department_id] : [];
      setScope({ isAdmin, heads, canView: isAdmin || heads.length > 0, can: dep => isAdmin || heads.includes(dep) });
    })();
  }, []);
  return scope;
}
`;

const out = {}, missing = [];
for (const [file, list] of Object.entries(edits)) {
  const path = `${root}/${file}`;
  let text = fs.readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  if (text.includes("useScope") || text.includes("subject_dept_head")) { missing.push(`${file}: เคยแก้แล้ว กรุณาคืนไฟล์เดิมก่อน`); continue; }
  for (const [from, to] of list) {
    if (!text.includes(from)) missing.push(`${file}: ไม่พบ ${from}`);
    else text = text.split(from).join(to);
  }
  out[path] = text;
}
if (missing.length) {
  console.log("ยังไม่ได้แก้ไฟล์ใดเลย:\n" + missing.join("\n"));
  process.exit(1);
}
for (const [path, text] of Object.entries(out)) {
  fs.copyFileSync(path, path + ".bak");
  fs.writeFileSync(path, text);
  console.log("แก้แล้ว", path);
}
fs.writeFileSync(`${root}/scope.ts`, scope);
console.log("เสร็จ");
