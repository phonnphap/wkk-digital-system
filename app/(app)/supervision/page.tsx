"use client";
// วางที่ app/supervision/page.tsx
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase: any = createClient();
const ACCOUNT = "academic@khienkhet.ac.th";
const name = (u: any) => (u ? `${u.title ?? ""}${u.first_name ?? ""} ${u.last_name ?? ""}` : "—");
const clean = (s: string) => s.replace(/[\\/:*?"<>|]/g, "_").trim();
const box = "border rounded-xl px-3 py-2 text-sm w-full";

export default function SupervisionPage() {
  const [d, setD] = useState<any>(null);
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState("");
  const [room, setRoom] = useState("");
  const [method, setMethod] = useState("5E");
  const [evals, setEvals] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    const res = await Promise.all([
      supabase.from("users").select("id,auth_id,title,first_name,last_name,department_id"),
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
    setD({ users, deps, slots, evs, sessions, links, year: years[0], me: users.find((u: any) => u.auth_id === auth.user?.id) });
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loadError) return <p className="p-6 text-red-600">โหลดไม่สำเร็จ — {loadError}</p>;
  if (!d) return <p className="p-6">กำลังโหลด...</p>;
  if (!d.me) return <p className="p-6">กรุณาเข้าสู่ระบบ</p>;
  const user = (id: string) => d.users.find((u: any) => u.id === id);
  const slotName = (id: string) => { const s = d.slots.find((x: any) => x.id === id); return s?.name ?? s?.start_time ?? "—"; };

  async function book() {
    setBusy(true);
    const { error } = await supabase.rpc("sv_book", { d: date, s: slot, evals, p_room: room, p_method: method });
    setBusy(false);
    if (error) return alert(error.message);
    setEvals([]); load();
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

  return (
    <main className="max-w-3xl mx-auto p-4 space-y-4">
      <h1 className="text-xl font-black">นิเทศการสอน</h1>
      <p className="flex gap-4 text-blue-600"><a href="/supervision/evaluate">แบบประเมิน</a><a href="/supervision/summary">สรุปคะแนน</a></p>
      <section className="bg-white border rounded-2xl p-4 grid gap-3 sm:grid-cols-2">
        <input type="date" className={box} value={date} onChange={e => setDate(e.target.value)} />
        <select className={box} value={slot} onChange={e => setSlot(e.target.value)}>
          <option value="">เลือกคาบ</option>
          {d.slots.map((s: any) => <option key={s.id} value={s.id}>{slotName(s.id)}</option>)}
        </select>
        <input className={box} placeholder="ห้อง" value={room} onChange={e => setRoom(e.target.value)} />
        <select className={box} value={method} onChange={e => setMethod(e.target.value)}>
          {["5E", "7E", "Active Learning"].map(m => <option key={m}>{m}</option>)}
        </select>
        <div className="sm:col-span-2 flex flex-wrap gap-3 text-sm">
          {d.evs.filter((v: any) => v.department_id === d.me.department_id && v.user_id !== d.me.id).map((v: any) => (
            <label key={v.user_id}>
              <input type="checkbox" checked={evals.includes(v.user_id)}
                onChange={e => setEvals(e.target.checked ? [...evals, v.user_id] : evals.filter(x => x !== v.user_id))} /> {name(user(v.user_id))}
            </label>
          ))}
        </div>
        <button disabled={busy || !date || !slot || !evals.length} onClick={book}
          className="sm:col-span-2 bg-blue-600 text-white rounded-xl py-2 font-bold disabled:opacity-50">จองเวลานิเทศ</button>
      </section>

      {d.sessions.map((s: any) => {
        const ids = d.links.filter((l: any) => l.session_id === s.id).map((l: any) => l.user_id);
        const mine = s.teacher_id === d.me.id;
        return (
          <article key={s.id} className="bg-white border rounded-2xl p-4 text-sm space-y-2">
            <p className="font-bold">{s.supervise_date} · {slotName(s.time_slot_id)} · {name(user(s.teacher_id))}</p>
            <p>{s.room} · {s.method} · ผู้นิเทศ: {ids.map((i: string) => name(user(i))).join(", ")}</p>
            <p>{s.plan_item_id
              ? <a className="text-blue-600 underline" target="_blank" href={`/api/onedrive-file?account=${ACCOUNT}&itemId=${s.plan_item_id}`}>ดูแผนการสอน</a>
              : "ยังไม่ส่งแผน"} · รูป {s.photos.length}</p>
            {mine && <label className="block">ส่งแผน <input type="file" accept=".pdf,.doc,.docx" disabled={busy} onChange={e => upload(s, "plan", e.target.files)} /></label>}
            {(mine || ids.includes(d.me.id)) && <label className="block">รูปนิเทศ <input type="file" accept="image/*" multiple disabled={busy} onChange={e => upload(s, "photo", e.target.files)} /></label>}
          </article>
        );
      })}
    </main>
  );
}