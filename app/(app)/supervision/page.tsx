"use client";
// วางที่ app/supervision/page.tsx
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { METHODS, isEligible } from "./forms";

const supabase: any = createClient();
const ACCOUNT = "academic@khienkhet.ac.th";
const name = (u: any) => (u ? `${u.title ?? ""}${u.first_name ?? ""} ${u.last_name ?? ""}` : "—");
const clean = (s: string) => s.replace(/[\\/:*?"<>|]/g, "_").trim();
const box = "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none";
const card = "rounded-2xl border border-slate-200 bg-white shadow-sm";
const thDate = (x: string) => new Date(x + "T00:00:00").toLocaleDateString("th-TH", { weekday: "short", day: "numeric", month: "short", year: "2-digit" });

export default function SupervisionPage() {
  const [d, setD] = useState<any>(null);
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState("");
  const [room, setRoom] = useState("");
  const [methods, setMethods] = useState<string[]>([]);
  const [methodOther, setMethodOther] = useState("");
  const [evals, setEvals] = useState<string[]>([]);
  const [teacher, setTeacher] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [pending, setPending] = useState<{ s: any; files: File[]; urls: string[] } | null>(null);
  const [talk, setTalk] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [periods, setPeriods] = useState<any[]>([]);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    const res = await Promise.all([
      supabase.from("users").select("id,auth_id,email,role,title,first_name,last_name,position,department_id,extra_roles"),
      supabase.from("departments").select("*"),
      supabase.from("time_slots").select("*"),
      supabase.from("sv_evaluators").select("*"),
      supabase.from("sv_sessions").select("*").neq("status", "cancelled").order("supervise_date"),
      supabase.from("sv_session_evaluators").select("*"),
      supabase.from("academic_years").select("*").eq("is_current", true).limit(1),
      supabase.from("sv_settings").select("*"),
      supabase.from("sv_plan_comments").select("*").order("id"),
    ]);
    const names = ["users", "departments", "time_slots", "sv_evaluators", "sv_sessions", "sv_session_evaluators", "academic_years", "sv_settings", "sv_plan_comments"];
    const bad = res.findIndex(r => r.error);
    if (bad >= 0) return setLoadError(`ตาราง ${names[bad]}: ${res[bad].error.message}`);
    const [users, deps, slots, evs, sessions, links, years, settings, comments] = res.map(r => r.data);
    const rank = (l: any) => {
      const dep = sessions.find((s: any) => s.id === l.session_id)?.department_id;
      const kind = evs.find((v: any) => v.user_id === l.user_id && v.department_id === dep)?.kind;
      return kind === "deputy" ? 0 : kind === "head" ? 1 : 2;
    };
    links.sort((a: any, b: any) => rank(a) - rank(b));
    setD({ users, deps, slots, evs, sessions, links, year: years[0], comments, max: settings[0]?.max_per_day ?? 3, me: users.find((u: any) => u.auth_id === auth.user?.id)
      ?? users.find((u: any) => u.email?.toLowerCase() === auth.user?.email?.toLowerCase()) });
  }, []);
  useEffect(() => { load(); }, [load]);
  const who = teacher || d?.me?.id;
  useEffect(() => {
    let stale = false;
    setPeriods([]);
    if (who && date) supabase.rpc("sv_day", { t: who, d: date }).then(({ data }: any) => { if (!stale) setPeriods(data ?? []); });
    return () => { stale = true; };
  }, [who, date]);

  if (loadError) return <p className="p-6 text-red-600">โหลดไม่สำเร็จ — {loadError}</p>;
  if (!d) return <p className="p-6">กำลังโหลด...</p>;
  if (!d.me) return <p className="p-6">กรุณาเข้าสู่ระบบ</p>;
  const user = (id: string) => d.users.find((u: any) => u.id === id);
  const slotName = (id: string) => { const s = d.slots.find((x: any) => x.id === id); return s?.name ?? s?.start_time ?? "—"; };

  function reset() { setEditId(null); setTeacher(""); setDate(""); setSlot(""); setRoom(""); setEvals([]); setMethods([]); setMethodOther(""); }
  async function book() {
    setBusy(true);
    const methodText = [...methods, ...(methodOther.trim() ? ["อื่นๆ: " + methodOther.trim()] : [])].join(" | ");
    const { error } = editId
      ? await supabase.rpc("sv_edit", { p_sid: editId, d: date, s: slot || null, p_room: room, p_method: methodText })
      : await supabase.rpc("sv_save", { p_sid: null, p_teacher: teacher || d.me.id, d: date, s: slot || null, evals: [], p_room: room, p_method: methodText });
    setBusy(false);
    if (error) return alert(error.message.includes("เต็ม") ? "⚠️ " + error.message + " กรุณาเลือกวันอื่น" : error.message);
    reset(); load();
  }
  function edit(s: any) {
    setEditId(s.id); setTeacher(s.teacher_id); setDate(s.supervise_date); setSlot(s.time_slot_id ?? "");
    setRoom(s.room ?? ""); const ms = String(s.method ?? "").split(" | ").filter(Boolean);
    setMethods(ms.filter(x => METHODS.includes(x))); setMethodOther((ms.find(x => x.startsWith("อื่นๆ: ")) ?? "").slice(7));
    setEvals(d.links.filter((l: any) => l.session_id === s.id).map((l: any) => l.user_id));
    document.getElementById("sv-form")?.scrollIntoView({ behavior: "smooth" });
  }
  async function cancel(id: string) {
    if (!confirm("ยกเลิกรายการนิเทศนี้?")) return;
    const { error } = await supabase.rpc("sv_cancel", { p_sid: id });
    if (error) alert(error.message); else load();
  }

  async function upload(s: any, kind: "plan" | "photo", files: FileList | File[] | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      const dep = d.deps.find((x: any) => x.id === s.department_id);
      const term = `${d.year?.semester}-${d.year?.year_name}`;
      for (const f of Array.from(files)) {
        const form = new FormData();
        form.append("file", f);
        form.append("account", ACCOUNT);
        form.append("path", [term, dep?.name ?? dep?.name_th ?? "ไม่ระบุหมวด", s.supervise_date, name(user(s.teacher_id)),
          `${kind}_${Date.now()}_${f.name}`].map(clean).join("/"));
        const res = await (await fetch("/api/upload-onedrive", { method: "POST", body: form })).json();
        if (!res.ok) throw new Error(res.error?.message ?? res.error);
        const { error } = await supabase.rpc("sv_attach", { sid: s.id, kind, item: res.itemId });
        if (error) throw error;
      }
      alert("อัปโหลดแล้ว");
    } catch (e: any) { alert("อัปโหลดไม่สำเร็จ: " + e.message); }
    setBusy(false); load();
  }

  const isAdmin = ["admin", "director", "deputy_director"].includes(d.me.role);
  const isHead = !!d.me.department_id && !!String(d.me.extra_roles).includes("subject_dept_head");
  const can = (dep: string) => isAdmin || (isHead && dep === d.me.department_id);
  const depName = (id: string) => { const x = d.deps.find((v: any) => v.id === id); return x?.name ?? x?.name_th ?? "—"; };
  const rows = d.sessions.filter((s: any) => (!isHead || can(s.department_id)) && (!filter || s.department_id === filter));
  const target = user(teacher || d.me.id);
  const myEvals = d.evs.filter((v: any) => v.department_id === target?.department_id && v.user_id !== target?.id);
  // คนที่ลงเกินโควตาของหมวดในวันเดียวกัน (ลงทีหลัง = ต้องเลื่อน)
  const over = d.sessions.filter((s: any) => d.sessions.filter((x: any) => x.department_id === s.department_id
    && x.supervise_date === s.supervise_date && x.seq < s.seq).length >= d.max);
  const alerts = over.filter((s: any) => can(s.department_id) || s.teacher_id === d.me.id);
  const today = new Date().toLocaleDateString("sv-SE");
  const toWatch = d.sessions.filter((s: any) => s.supervise_date >= today && d.links.some((l: any) => l.session_id === s.id && l.user_id === d.me.id));
  const daysTo = (x: string) => Math.round((new Date(x + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) / 86400000);
  const toPlan = d.sessions.filter((s: any) => s.teacher_id === d.me.id && !s.plan_item_id && daysTo(s.supervise_date) >= 0 && daysTo(s.supervise_date) <= 7);
  function exportWord() {
    const t0 = (s: any) => String(s.time_text ?? "99:99").replace(".", ":");
    const sorted = [...rows].sort((a: any, b: any) => (a.supervise_date + t0(a)).localeCompare(b.supervise_date + t0(b)));
    const KIND: any = { deputy: "รองผู้อำนวยการ", head: "หัวหน้าหมวด", senior: "ครู คศ.3+", senior2: "ครู คศ.2", senior1: "ครู คศ.1" };
    const body = ([...new Set(sorted.map((s: any) => s.department_id))] as string[]).map(dep => `<h2>กลุ่มสาระ${depName(dep)}</h2>
      <table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;width:100%"><tr><th>ที่</th><th>วันที่</th><th>เวลา</th><th>ผู้รับการนิเทศ</th><th>ห้อง</th><th>รูปแบบ</th><th>ผู้นิเทศ</th></tr>
      ${sorted.filter((s: any) => s.department_id === dep).map((s: any, i: number) => `<tr><td>${i + 1}</td><td>${thDate(s.supervise_date)}</td><td>${s.time_text ?? "-"}</td><td>${name(user(s.teacher_id))}</td><td>${s.room ?? "-"}</td><td>${String(s.method ?? "").split(" | ").map(m => m.split(" (")[0]).join(", ") || "-"}</td><td>${d.links.filter((l: any) => l.session_id === s.id).map((l: any) => name(user(l.user_id))).join(", ") || "-"}</td></tr>`).join("")}</table>
      <p><b>รายชื่อผู้นิเทศของหมวด:</b> ${d.evs.filter((v: any) => v.department_id === dep).map((v: any) => `${name(user(v.user_id))} ${user(v.user_id)?.position ?? ""} (${KIND[v.kind]})`).join(", ") || "-"}</p>`).join("");
    const html = `<html><head><meta charset="utf-8"><style>body{font-family:'TH Sarabun New',sans-serif;font-size:14pt}</style></head><body><h1>ตารางนิเทศการสอน ภาคเรียนที่ ${d.year?.semester}/${d.year?.year_name}</h1>${body}</body></html>`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff", html], { type: "application/msword" }));
    a.download = "ตารางนิเทศ.doc"; a.click();
  }
  const fileUrl = (id: string) => `/api/onedrive-file?account=${ACCOUNT}&itemId=${id}`;
  const closePreview = () => { pending?.urls.forEach(u => URL.revokeObjectURL(u)); setPending(null); };
  const notes = (id: string) => d.comments.filter((c: any) => c.session_id === id);
  // แผนของฉันที่มีความเห็นใหม่หลังส่งไฟล์ล่าสุด
  const toFix = d.sessions.filter((s: any) => s.teacher_id === d.me.id && s.supervise_date >= today
    && notes(s.id).some((c: any) => c.user_id !== d.me.id && new Date(c.created_at) > new Date(s.plan_uploaded_at ?? 0)));
  async function send() {
    const { error } = await supabase.from("sv_plan_comments").insert({ session_id: talk, user_id: d.me.id, body: text.trim() });
    if (error) return alert(error.message);
    setText(""); load();
  }
  async function removePhoto(sid: string, item: string) {
    if (!confirm("ลบรูปนี้?")) return;
    const { error } = await supabase.rpc("sv_attach", { sid, kind: "remove_photo", item });
    if (error) alert(error.message); else load();
  }
  const fileInput = (s: any, kind: "plan" | "photo") => (
    <label className="cursor-pointer rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100">
      {kind === "plan" ? (s.plan_item_id ? "เปลี่ยนไฟล์แผน" : "ส่งแผน") : "+ รูป"}
      <input type="file" className="hidden" disabled={busy} multiple={kind === "photo"} accept={kind === "plan" ? ".pdf,.doc,.docx" : "image/*"}
        onChange={e => {
          const files = Array.from(e.target.files ?? []); e.target.value = "";
          if (kind === "plan") upload(s, kind, files);
          else if (files.length) setPending({ s, files, urls: files.map(f => URL.createObjectURL(f)) });
        }} />
    </label>
  );

  return (
    <main className="mx-auto max-w-6xl space-y-5 p-4">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-blue-700 to-indigo-800 p-6 text-white">
        <div>
          <h1 className="text-2xl font-black">นิเทศการสอน</h1>
          <p className="text-sm text-blue-100">ภาคเรียนที่ {d.year?.semester}/{d.year?.year_name} · {isAdmin ? "ทั้งโรงเรียน" : depName(d.me.department_id)}</p>
        </div>
        <nav className="flex gap-2 text-sm font-bold">
          <button onClick={exportWord} className="rounded-xl bg-white/15 px-4 py-2 hover:bg-white/25">ส่งออก Word</button>
          <a className="rounded-xl bg-white/15 px-4 py-2 hover:bg-white/25" href="/supervision/evaluate">แบบประเมิน</a>
          <a className="rounded-xl bg-white/15 px-4 py-2 hover:bg-white/25" href="/supervision/summary">สรุปคะแนน</a>
          {(isAdmin || isHead) && <a className="rounded-xl bg-white/15 px-4 py-2 hover:bg-white/25" href="/supervision/assign">จัดผู้นิเทศ</a>}
          {(isAdmin || isHead) && <a className="rounded-xl bg-white/15 px-4 py-2 hover:bg-white/25" href="/supervision/settings">ตั้งค่าผู้นิเทศ</a>}
          {(isAdmin || isHead) && <a className="rounded-xl bg-white/15 px-4 py-2 hover:bg-white/25" href="/supervision/import">นำเข้าจากชีต</a>}
        </nav>
      </header>

      {alerts.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <b>⚠️ ต้องเลื่อนวันนิเทศ (หมวดเต็ม {d.max} คน/วัน)</b>
          {alerts.map((s: any) => <p key={s.id}>{name(user(s.teacher_id))} · {thDate(s.supervise_date)}{(can(s.department_id) || s.teacher_id === d.me.id) && <button className="ml-2 underline" onClick={() => edit(s)}>เปลี่ยนวัน</button>}</p>)}
        </div>
      )}
      {toWatch.length > 0 && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
          <b>🔔 คุณเป็นผู้นิเทศ {toWatch.length} รายการ</b>
          {toWatch.map((s: any) => <p key={s.id}>{thDate(s.supervise_date)} · {name(user(s.teacher_id))} · {s.plan_item_id
            ? <a className="font-bold underline" target="_blank" href={fileUrl(s.plan_item_id)}>เปิดแผนการสอน</a> : "ยังไม่ส่งแผน"}</p>)}
        </div>
      )}
      {toPlan.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <b>📄 ยังไม่ได้ส่งแผนการสอนสำหรับนิเทศ</b>
          {toPlan.map((s: any) => <p key={s.id}>นิเทศวันที่ {thDate(s.supervise_date)} · {daysTo(s.supervise_date) >= 3 ? `ส่งได้ถึง ${thDate(new Date(new Date(s.supervise_date + "T00:00:00").getTime() - 3 * 86400000).toLocaleDateString("sv-SE"))} (ระบบล็อกก่อนนิเทศ 3 วัน)` : "เลยกำหนดแล้ว ติดต่อผู้ดูแล"}</p>)}
        </div>
      )}
      {toFix.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <b>📝 ผู้นิเทศให้ความเห็นแผนของคุณ</b>
          {toFix.map((s: any) => <button key={s.id} className="block underline" onClick={() => setTalk(s.id)}>{thDate(s.supervise_date)} · เปิดอ่าน</button>)}
        </div>
      )}
      {talk && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-full w-full max-w-lg space-y-3 overflow-auto rounded-2xl bg-white p-4 text-sm">
            <b>ความเห็นต่อแผนการสอน</b>
            {!notes(talk).length && <p className="text-slate-400">ยังไม่มีความเห็น</p>}
            {notes(talk).map((c: any) => <div key={c.id} className="rounded-xl bg-slate-50 p-2"><b>{name(user(c.user_id))}</b><p className="whitespace-pre-wrap">{c.body}</p></div>)}
            <textarea className={box} rows={3} value={text} onChange={e => setText(e.target.value)} placeholder="พิมพ์ความเห็น" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setTalk(null)}>ปิด</button>
              <button disabled={!text.trim()} onClick={send} className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-40">ส่ง</button>
            </div>
          </div>
        </div>
      )}
      {pending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-full w-full max-w-lg space-y-3 overflow-auto rounded-2xl bg-white p-4">
            <b>ตัวอย่างภาพก่อนอัปโหลด</b>
            <div className="grid grid-cols-2 gap-2">{pending.urls.map(u => <img key={u} src={u} alt="" className="h-40 w-full rounded-lg object-cover" />)}</div>
            <div className="flex justify-end gap-2">
              <button onClick={closePreview}>ยกเลิก</button>
              <button disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-white" onClick={async () => { await upload(pending.s, "photo", pending.files); closePreview(); }}>{busy ? "กำลังอัปโหลด..." : "อัปโหลด"}</button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3">
        {[["รายการนิเทศ", rows.length], ["ส่งแผนแล้ว", rows.filter((s: any) => s.plan_item_id).length], ["ยังไม่ส่งแผน", rows.filter((s: any) => !s.plan_item_id).length]].map(([t, n]) => (
          <div key={t} className={card + " p-4"}><p className="text-xs font-bold text-slate-400">{t}</p><p className="text-3xl font-black text-slate-800">{n}</p></div>
        ))}
      </div>

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2 p-4">
          <h2 className="font-black text-slate-800">ตารางนิเทศ</h2>
          {isAdmin && <select className="rounded-xl border border-slate-200 px-3 py-2 text-sm" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="">ทุกกลุ่มสาระ</option>
            {d.deps.map((x: any) => <option key={x.id} value={x.id}>{depName(x.id)}</option>)}
          </select>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>{["วันที่ / คาบ", "ผู้รับการนิเทศ", "ห้อง / รูปแบบ", "ผู้นิเทศ", "แผนการสอน", "ภาพ"].map(h => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
            </thead>
            <tbody>
              {!rows.length && <tr><td colSpan={6} className="py-10 text-center text-slate-400">ยังไม่มีการจองนิเทศ</td></tr>}
              {rows.map((s: any) => {
                const ids = d.links.filter((l: any) => l.session_id === s.id).map((l: any) => l.user_id);
                const mine = s.teacher_id === d.me.id;
                return (
                  <tr key={s.id} className={`border-t border-slate-100 align-top ${mine ? "bg-blue-50/60" : ""}`}>
                    <td className="px-4 py-3 whitespace-nowrap"><b>{thDate(s.supervise_date)}</b>{over.includes(s) && <span className="ml-1 text-xs font-bold text-red-600">ต้องเลื่อน</span>}<p className="text-xs text-slate-500">{s.time_text || (s.time_slot_id ? slotName(s.time_slot_id) : "ยังไม่เลือกคาบ")}</p>
                      {(can(s.department_id) || mine) && <button className="mr-2 text-xs text-blue-600 underline" onClick={() => edit(s)}>แก้ไข</button>}
                      {can(s.department_id) && <button className="text-xs text-red-600 underline" onClick={() => cancel(s.id)}>ยกเลิก</button>}</td>
                    <td className="px-4 py-3"><b>{name(user(s.teacher_id))}</b><p className="text-xs text-slate-500">{user(s.teacher_id)?.position ?? "-"} · {depName(s.department_id)}</p></td>
                    <td className="px-4 py-3">{s.room || "—"}<p className="text-xs text-indigo-600">{String(s.method ?? "").split(" | ").map(m => m.split(" (")[0]).join(", ")}</p></td>
                    <td className="px-4 py-3">{ids.map((i: string) => <p key={i}>{name(user(i))} <span className="text-xs text-slate-400">{user(i)?.position}</span></p>)}</td>
                    <td className="px-4 py-3 space-y-1">
                      {s.plan_item_id
                        ? <a className="block font-bold text-emerald-600 underline" target="_blank" href={`/api/onedrive-file?account=${ACCOUNT}&itemId=${s.plan_item_id}`}>ดูแผน</a>
                        : <span className="block text-xs font-bold text-amber-600">ยังไม่ส่ง</span>}
                      {mine && fileInput(s, "plan")}
                      {(can(s.department_id) || mine || ids.includes(d.me.id)) && <button className="block text-xs text-blue-600 underline" onClick={() => { setTalk(s.id); setText(""); }}>ความเห็น ({notes(s.id).length})</button>}
                    </td>
                    <td className="px-4 py-3 space-y-1"><div className="flex max-w-40 flex-wrap gap-1">{s.photos.map((id: string) => <span key={id} className="relative">
                      <a href={fileUrl(id)} target="_blank"><img src={fileUrl(id)} alt="" loading="lazy" className="h-12 w-12 rounded object-cover" /></a>
                      {(mine || ids.includes(d.me.id)) && <button aria-label="ลบรูป" className="absolute -right-1 -top-1 h-4 w-4 rounded-full bg-red-600 text-[10px] leading-none text-white" onClick={() => removePhoto(s.id, id)}>✕</button>}
                    </span>)}</div>{(mine || ids.includes(d.me.id)) && fileInput(s, "photo")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {(isAdmin || d.me.department_id) && (
        <section id="sv-form" className={card + " grid gap-3 p-5 sm:grid-cols-2"}>
          <h2 className="font-black text-slate-800 sm:col-span-2">{editId ? "แก้ไขรายการนิเทศ" : "เพิ่มรายการนิเทศ"}</h2>
          {(isAdmin || isHead) && <select className={box + " sm:col-span-2"} disabled={!!editId} value={teacher} onChange={e => { setTeacher(e.target.value); setEvals([]); }}>
            <option value="">เลือกครูผู้รับการนิเทศ</option>
            {d.users.filter((u: any) => u.department_id && can(u.department_id) && isEligible(u)).map((u: any) => <option key={u.id} value={u.id}>{name(u)} · {depName(u.department_id)}</option>)}
          </select>}
          <input type="date" className={box} value={date} onChange={e => setDate(e.target.value)} />
          <select className={box} value={slot} onChange={e => { setSlot(e.target.value); const x = periods.find(q => q.slot_id === e.target.value); if (x) setRoom(x.room); }}>
            <option value="">ยังไม่เลือกคาบ (จองวันไว้ก่อน)</option>
            {periods.map(q => <option key={q.slot_id} value={q.slot_id}>{q.st.slice(0, 5)}–{q.en.slice(0, 5)} · {q.room} · {q.subject}</option>)}
          </select>
          <input className={box} placeholder="ห้อง" value={room} onChange={e => setRoom(e.target.value)} />
          <details className="rounded-xl border border-slate-200 p-3 sm:col-span-2">
            <summary className="cursor-pointer font-bold">รูปแบบการจัดการเรียนรู้ * ต้องเลือกหรือพิมพ์อย่างน้อย 1 (เลือกแล้ว {methods.length + (methodOther.trim() ? 1 : 0)})</summary>
            <div className="mt-2 grid gap-1 sm:grid-cols-2">
              {METHODS.map(m => <label key={m} className="text-xs"><input type="checkbox" checked={methods.includes(m)} onChange={e => setMethods(e.target.checked ? [...methods, m] : methods.filter(x => x !== m))} /> {m}</label>)}
            </div>
            <input className={box + " mt-2"} placeholder="อื่นๆ (โปรดระบุ) พิมพ์เพิ่มเติมได้" value={methodOther} onChange={e => setMethodOther(e.target.value)} />
          </details>
          <p className="text-xs text-slate-500 sm:col-span-2">ผู้นิเทศหัวหน้าหมวดเป็นผู้จัดให้ภายหลัง · หากหมวดเต็มวันนั้น ผู้ที่ลงทีหลังต้องเลื่อนวัน</p>
          <button disabled={busy || !date || (isAdmin && !teacher) || (!methods.length && !methodOther.trim())} onClick={book}
            className="rounded-xl bg-blue-600 py-2.5 font-bold text-white hover:bg-blue-700 disabled:opacity-40 sm:col-span-2">{editId ? "บันทึกการแก้ไข" : "บันทึก"}</button>
          {editId && <button onClick={reset} className="text-slate-500 sm:col-span-2">เลิกแก้ไข</button>}
        </section>
      )}
    </main>
  );
}
