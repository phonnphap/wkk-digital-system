"use client";
// วางที่ app/supervision/page.tsx
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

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
  const [method, setMethod] = useState("5E");
  const [evals, setEvals] = useState<string[]>([]);
  const [teacher, setTeacher] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    const res = await Promise.all([
      supabase.from("users").select("id,auth_id,email,role,title,first_name,last_name,department_id"),
      supabase.from("departments").select("*"),
      supabase.from("time_slots").select("*"),
      supabase.from("sv_evaluators").select("*"),
      supabase.from("sv_sessions").select("*").neq("status", "cancelled").order("supervise_date"),
      supabase.from("sv_session_evaluators").select("*"),
      supabase.from("academic_years").select("*").eq("is_current", true).limit(1),
    ]);
    const names = ["users", "departments", "time_slots", "sv_evaluators", "sv_sessions", "sv_session_evaluators", "academic_years"];
    const bad = res.findIndex(r => r.error);
    if (bad >= 0) return setLoadError(`ตาราง ${names[bad]}: ${res[bad].error.message}`);
    const [users, deps, slots, evs, sessions, links, years] = res.map(r => r.data);
    setD({ users, deps, slots, evs, sessions, links, year: years[0], me: users.find((u: any) => u.auth_id === auth.user?.id)
      ?? users.find((u: any) => u.email?.toLowerCase() === auth.user?.email?.toLowerCase()) });
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loadError) return <p className="p-6 text-red-600">โหลดไม่สำเร็จ — {loadError}</p>;
  if (!d) return <p className="p-6">กำลังโหลด...</p>;
  if (!d.me) return <p className="p-6">กรุณาเข้าสู่ระบบ</p>;
  const user = (id: string) => d.users.find((u: any) => u.id === id);
  const slotName = (id: string) => { const s = d.slots.find((x: any) => x.id === id); return s?.name ?? s?.start_time ?? "—"; };

  function reset() { setEditId(null); setTeacher(""); setDate(""); setSlot(""); setRoom(""); setEvals([]); }
  async function book() {
    setBusy(true);
    const { error } = await supabase.rpc("sv_save", { p_sid: editId, p_teacher: teacher || d.me.id, d: date, s: slot || null, evals, p_room: room, p_method: method });
    setBusy(false);
    if (error) return alert(error.message);
    reset(); load();
  }
  function edit(s: any) {
    setEditId(s.id); setTeacher(s.teacher_id); setDate(s.supervise_date); setSlot(s.time_slot_id ?? "");
    setRoom(s.room ?? ""); setMethod(s.method ?? "5E");
    setEvals(d.links.filter((l: any) => l.session_id === s.id).map((l: any) => l.user_id));
    document.getElementById("sv-form")?.scrollIntoView({ behavior: "smooth" });
  }
  async function cancel(id: string) {
    if (!confirm("ยกเลิกรายการนิเทศนี้?")) return;
    const { error } = await supabase.rpc("sv_cancel", { p_sid: id });
    if (error) alert(error.message); else load();
  }

  async function upload(s: any, kind: "plan" | "photo", files: FileList | null) {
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
  const depName = (id: string) => { const x = d.deps.find((v: any) => v.id === id); return x?.name ?? x?.name_th ?? "—"; };
  const rows = d.sessions.filter((s: any) => !filter || s.department_id === filter);
  const target = user(teacher || d.me.id);
  const myEvals = d.evs.filter((v: any) => v.department_id === target?.department_id && v.user_id !== target?.id);
  const fileInput = (s: any, kind: "plan" | "photo") => (
    <label className="cursor-pointer rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100">
      {kind === "plan" ? "ส่งแผน" : "+ รูป"}
      <input type="file" className="hidden" disabled={busy} multiple={kind === "photo"} accept={kind === "plan" ? ".pdf,.doc,.docx" : "image/*"}
        onChange={e => upload(s, kind, e.target.files)} />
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
          <a className="rounded-xl bg-white/15 px-4 py-2 hover:bg-white/25" href="/supervision/evaluate">แบบประเมิน</a>
          <a className="rounded-xl bg-white/15 px-4 py-2 hover:bg-white/25" href="/supervision/summary">สรุปคะแนน</a>
          {isAdmin && <a className="rounded-xl bg-white/15 px-4 py-2 hover:bg-white/25" href="/supervision/settings">ตั้งค่าผู้นิเทศ</a>}
        </nav>
      </header>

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
                    <td className="px-4 py-3 whitespace-nowrap"><b>{thDate(s.supervise_date)}</b><p className="text-xs text-slate-500">{s.time_slot_id ? slotName(s.time_slot_id) : s.time_text || "ยังไม่เลือกคาบ"}</p>
                      {(isAdmin || mine) && <button className="mr-2 text-xs text-blue-600 underline" onClick={() => edit(s)}>แก้ไข</button>}
                      {isAdmin && <button className="text-xs text-red-600 underline" onClick={() => cancel(s.id)}>ยกเลิก</button>}</td>
                    <td className="px-4 py-3"><b>{name(user(s.teacher_id))}</b><p className="text-xs text-slate-500">{depName(s.department_id)}</p></td>
                    <td className="px-4 py-3">{s.room || "—"}<p className="text-xs text-indigo-600">{s.method}</p></td>
                    <td className="px-4 py-3">{ids.map((i: string) => <p key={i}>{name(user(i))}</p>)}</td>
                    <td className="px-4 py-3 space-y-1">
                      {s.plan_item_id
                        ? <a className="block font-bold text-emerald-600 underline" target="_blank" href={`/api/onedrive-file?account=${ACCOUNT}&itemId=${s.plan_item_id}`}>ดูแผน</a>
                        : <span className="block text-xs font-bold text-amber-600">ยังไม่ส่ง</span>}
                      {mine && fileInput(s, "plan")}
                    </td>
                    <td className="px-4 py-3 space-y-1"><p>{s.photos.length} รูป</p>{(mine || ids.includes(d.me.id)) && fileInput(s, "photo")}</td>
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
          {isAdmin && <select className={box + " sm:col-span-2"} disabled={!!editId} value={teacher} onChange={e => { setTeacher(e.target.value); setEvals([]); }}>
            <option value="">เลือกครูผู้รับการนิเทศ</option>
            {d.users.filter((u: any) => u.department_id).map((u: any) => <option key={u.id} value={u.id}>{name(u)} · {depName(u.department_id)}</option>)}
          </select>}
          <input type="date" className={box} value={date} onChange={e => setDate(e.target.value)} />
          <select className={box} value={slot} onChange={e => setSlot(e.target.value)}>
            <option value="">ยังไม่เลือกคาบ (จองวันไว้ก่อน)</option>
            {d.slots.map((s: any) => <option key={s.id} value={s.id}>{slotName(s.id)}</option>)}
          </select>
          <input className={box} placeholder="ห้อง" value={room} onChange={e => setRoom(e.target.value)} />
          <select className={box} value={method} onChange={e => setMethod(e.target.value)}>
            {["5E", "7E", "Active Learning"].map(m => <option key={m}>{m}</option>)}
          </select>
          <div className="flex flex-wrap gap-2 text-sm sm:col-span-2">
            {!myEvals.length && <p className="text-amber-600">ยังไม่ได้กำหนดผู้นิเทศของหมวดนี้</p>}
            {myEvals.map((v: any) => (
              <label key={v.user_id} className="rounded-full border border-slate-200 px-3 py-1.5">
                <input type="checkbox" checked={evals.includes(v.user_id)}
                  onChange={e => setEvals(e.target.checked ? [...evals, v.user_id] : evals.filter(x => x !== v.user_id))} /> {name(user(v.user_id))}
              </label>
            ))}
          </div>
          <button disabled={busy || !date || (isAdmin && !teacher)} onClick={book}
            className="rounded-xl bg-blue-600 py-2.5 font-bold text-white hover:bg-blue-700 disabled:opacity-40 sm:col-span-2">{editId ? "บันทึกการแก้ไข" : "บันทึก"}</button>
          {editId && <button onClick={reset} className="text-slate-500 sm:col-span-2">เลิกแก้ไข</button>}
        </section>
      )}
    </main>
  );
}
