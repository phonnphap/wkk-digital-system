"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { FORMS, LEVELS, SCORES, SATISFACTION, formLevel, overall } from "../forms";

import { fillTemplate } from "./docx";

const supabase: any = createClient();
const esc = (v: any) => String(v ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as any)[c]);
const name = (u: any) => `${u?.title ?? ""}${u?.first_name ?? ""} ${u?.last_name ?? ""}`;

async function dataUri(id: string) {
  const r = await fetch(`/api/onedrive-file?account=academic@khienkhet.ac.th&itemId=${id}`);
  if (!r.ok) return "";
  const blob = await r.blob();
  return new Promise<string>(res => { const f = new FileReader(); f.onload = () => res(f.result as string); f.readAsDataURL(blob); });
}

async function build(id: string) {
  const res = await Promise.all([
    supabase.from("sv_sessions").select("*").eq("id", id).single(),
    supabase.from("sv_scores").select("*").eq("session_id", id),
    supabase.from("sv_session_evaluators").select("*").eq("session_id", id),
    supabase.from("sv_satisfaction").select("*").eq("session_id", id).maybeSingle(),
    supabase.from("users").select("id,title,first_name,last_name,role,signature_url"),
    supabase.from("departments").select("*"),
  ]);
  const bad = res.find(r => r.error);
  if (bad) throw bad.error;
  const [s, scores, links, sat, users, deps] = res.map(r => r.data);
  const user = (uid: string) => users.find((u: any) => u.id === uid);
  const dep = deps.find((d: any) => d.id === s.department_id);
  const { data: evs } = await supabase.from("sv_evaluators").select("user_id,kind").eq("department_id", s.department_id);
  const rank = (uid: string) => { const k = evs?.find((v: any) => v.user_id === uid)?.kind; return k === "deputy" ? 0 : k === "head" ? 1 : 2; };
  links.sort((a: any, b: any) => rank(a.user_id) - rank(b.user_id));
  scores.sort((a: any, b: any) => rank(a.evaluator_id) - rank(b.evaluator_id));
  const levels: number[] = [];
  const sign = (u: any, ok: boolean, role: string) => '<div class="sign">ลงชื่อ '
    + (ok && u?.signature_url ? '<img class="sig" height="44" src="' + esc(u.signature_url) + '">' : "........................")
    + " " + role + "<br>(" + (u ? esc(name(u)) : "........................") + ")</div>";
  const forms = FORMS.map(f => {
    const list = scores.filter((c: any) => c.form_no === f.no);
    if (list.length) levels.push(Math.floor(list.reduce((n: number, c: any) => n + formLevel(f.no, Object.values(c.items) as number[]), 0) / list.length));
    const tables = list.map((c: any) => `<p>ผู้นิเทศ: ${esc(name(user(c.evaluator_id)))}</p><table><tr><th>รายการ</th>${SCORES.map(x => `<th>${x[1]}</th>`).join("")}</tr>${f.items.map((t, i) =>
      `<tr><td>${i + 1}. ${esc(t)}</td>${SCORES.map(x => `<td class="c">${c.items[i + 1] === x[0] ? "✓" : ""}</td>`).join("")}</tr>`).join("")}</table>
      <p>ข้อเสนอแนะ: ${esc(c.comment) || "-"}</p>${sign(user(c.evaluator_id), true, "ผู้นิเทศ")}`).join("");
    return `<h2>${f.title}</h2>${tables || "<p>ยังไม่มีผลประเมิน</p>"}`;
  }).join("");
  const photos = (await Promise.all(s.photos.map(dataUri))).filter(Boolean);
  return `<!doctype html><html><head><meta charset="utf-8"><title>สมุดบันทึกการนิเทศ</title><style>
body{font-family:'TH Sarabun New','Sarabun',sans-serif;font-size:14pt}h1,.mid{text-align:center}h2{font-size:16pt}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #000;padding:3px 6px}.c{text-align:center}.sign{text-align:right;margin-top:24px}.sig{height:44px;max-width:160px;object-fit:contain;vertical-align:bottom}</style></head><body>
<h1>สมุดบันทึกการนิเทศครูผู้สอนรายบุคคล</h1>
<p class="mid">${esc(name(user(s.teacher_id)))}<br>กลุ่มสาระการเรียนรู้ ${esc(dep?.name ?? dep?.name_th)}<br>โรงเรียนวัดเขียนเขต</p>
<p class="mid">วันที่นิเทศ ${new Date(s.supervise_date).toLocaleDateString("th-TH", { dateStyle: "long" })} ห้อง ${esc(s.room)} รูปแบบ ${esc(s.method)}<br>ผู้นิเทศ: ${links.map((l: any) => esc(name(user(l.user_id)))).join(", ")}</p>
${forms}
<h2>สรุปผลการนิเทศ: ${levels.length === 3 ? LEVELS[overall(levels)] : "ยังประเมินไม่ครบ 3 ด้าน"}</h2>
<h2>ความพึงพอใจต่อการนิเทศ</h2><table><tr><th>รายการ</th><th>คะแนน (5)</th></tr>${SATISFACTION.map((t, i) => `<tr><td>${i + 1}. ${t}</td><td class="c">${sat?.items[i + 1] ?? ""}</td></tr>`).join("")}</table>
<p>ข้อเสนอแนะ: ${esc(sat?.comment) || "-"}</p>
<h2>ภาพการนิเทศ</h2>${photos.map(p => `<p class="mid"><img src="${p}" width="450"></p>`).join("")}
${sign(user(s.teacher_id), !!sat, "ผู้รับการนิเทศ")}${sign(users.find((u: any) => u.role === "director"), false, "ผู้อำนวยการโรงเรียน")}</body></html>`;
}

export default function BookletPage() {
  const [html, setHtml] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    build(new URLSearchParams(window.location.search).get("id") ?? "").then(setHtml).catch(e => setError(e.message));
  }, []);

  function print() {
    const w = window.open("", "_blank");
    if (!w) return alert("กรุณาอนุญาตป๊อปอัป");
    w.document.write(html); w.document.close();
    setTimeout(() => w.print(), 700);
  }
  function word() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff", html], { type: "application/msword" }));
    a.download = "สมุดนิเทศ.doc"; a.click();
  }

  return (
    <main className="mx-auto max-w-4xl space-y-3 p-4 text-sm">
      <Link href="/supervision/summary" className="text-blue-600">← กลับ</Link>
      {error && <p className="text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button disabled={!html} onClick={print} className="rounded-xl bg-blue-600 px-4 py-2 font-bold text-white disabled:opacity-40">พิมพ์ / บันทึก PDF</button>
        <button disabled={!html} onClick={word} className="rounded-xl border px-4 py-2 font-bold disabled:opacity-40">ดาวน์โหลด Word</button>
        <button onClick={() => fillTemplate(supabase, new URLSearchParams(window.location.search).get("id") ?? "").catch(e => setError(e.message))} className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white">เล่มตามต้นฉบับ (.docx)</button>
      </div>
      {html ? <iframe title="เล่มนิเทศ" srcDoc={html} className="h-[75vh] w-full rounded-xl border bg-white" /> : !error && <p>กำลังสร้างเล่ม...</p>}
    </main>
  );
}
