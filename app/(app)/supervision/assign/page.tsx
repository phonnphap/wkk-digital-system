"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useScope } from "../scope";
import { createClient } from "@/lib/supabase/client";

const supabase: any = createClient();
const name = (u: any) => `${u?.title ?? ""}${u?.first_name ?? ""} ${u?.last_name ?? ""}${u?.position ? ` (${u.position})` : ""}`;
const box = "rounded-xl border border-slate-200 bg-white px-3 py-2";

export default function AssignPage() {
  const [d, setD] = useState<any>(null);
  const [dep, setDep] = useState("");
  const [who, setWho] = useState("");
  const [mode, setMode] = useState<"ev" | "se">("se");
  const [n, setN] = useState(1);
  const [cand, setCand] = useState<any[]>([]);
  const sc = useScope();
  useEffect(() => { if (sc && !sc.isAdmin && sc.heads[0]) setDep(sc.heads[0]); }, [sc]);

  const load = useCallback(async () => {
    const res = await Promise.all([
      supabase.from("users").select("id,title,first_name,last_name,position"),
      supabase.from("departments").select("*"),
      supabase.from("sv_evaluators").select("*"),
      supabase.from("sv_sessions").select("*").eq("status", "booked").gte("supervise_date", new Date().toLocaleDateString("sv-SE")).order("supervise_date"),
      supabase.from("sv_session_evaluators").select("*"),
      dep ? supabase.rpc("sv_candidates", { dep }) : Promise.resolve({ data: [] }),
    ]);
    const bad: any = res.find((r: any) => r.error);
    if (bad) return alert(bad.error.message);
    const [users, deps, evs, sessions, links, c] = res.map((r: any) => r.data);
    setD({ users, deps, evs, sessions, links }); setCand(c);
  }, [dep]);
  useEffect(() => { load(); }, [load]);

  if (!d) return <p className="p-4">กำลังโหลด...</p>;
  if (!sc) return <p className="p-4">กำลังโหลด...</p>;
  if (!sc.canView) return <p className="p-4">ไม่มีสิทธิ์เข้าหน้านี้</p>;
  const user = (id: string) => d.users.find((u: any) => u.id === id);
  const evs = d.evs.filter((v: any) => v.department_id === dep);
  const sessions = d.sessions.filter((s: any) => s.department_id === dep);
  const of = (uid: string) => sessions.filter((s: any) => d.links.some((l: any) => l.session_id === s.id && l.user_id === uid));

  async function toggle(sid: string, uid: string, on: boolean, free: boolean) {
    if (on && !free && !confirm("ผู้นิเทศติดคาบสอนเวลานี้ ยืนยันให้รับ?")) return;
    const { error } = await supabase.rpc("sv_assign", { p_sid: sid, p_user: uid, p_on: on });
    if (error) alert(error.message);
    load();
  }
  async function auto() {
    const { data, error } = await supabase.rpc("sv_auto", { dep, n });
    if (error) alert(error.message); else alert(`จัดเพิ่ม ${data} ตำแหน่ง`);
    load();
  }

  return (
    <main className="mx-auto max-w-4xl space-y-4 p-4 text-sm">
      <Link href="/supervision" className="text-blue-600">← กลับ</Link>
      <h1 className="text-xl font-black">จัดผู้นิเทศ</h1>
      <div className="flex flex-wrap items-center gap-2">
        <select className={box} value={dep} onChange={e => { setDep(e.target.value); setWho(""); }}>
          <option value="">เลือกกลุ่มสาระ</option>
          {d.deps.filter((x: any) => sc.can(x.id)).map((x: any) => <option key={x.id} value={x.id}>{x.name ?? x.name_th}</option>)}
        </select>
        <label>ผู้นิเทศต่อครู 1 คน (ไม่รวมรอง) <input type="number" min={1} max={3} value={n} onChange={e => setN(Number(e.target.value))} className={box + " w-20"} /></label>
        <button disabled={!dep} onClick={auto} className="rounded-xl bg-blue-600 px-4 py-2 font-bold text-white disabled:opacity-40">จัดอัตโนมัติ</button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {evs.map((v: any) => (
          <button key={v.user_id} onClick={() => setWho(v.user_id)} className={`rounded-2xl border p-3 text-left ${who === v.user_id ? "border-blue-600 bg-blue-50" : "bg-white"}`}>
            <b>{name(user(v.user_id))}</b> · {of(v.user_id).length} คน
            <p className="text-slate-500">{of(v.user_id).map((s: any) => name(user(s.teacher_id))).join(", ") || "ยังไม่มี"}</p>
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        {([["se", "ตามผู้รับการนิเทศ (เช็กลิสต์)"], ["ev", "ตามผู้นิเทศ"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setMode(k)} className={`rounded-xl border px-3 py-2 font-bold ${mode === k ? "bg-blue-600 text-white" : "bg-white"}`}>{l}</button>
        ))}
      </div>
      {mode === "se" && sessions.map((s: any) => {
        const cs = cand.filter((x: any) => x.session_id === s.id).sort((a: any, b: any) => Number(b.free) - Number(a.free) || a.load - b.load);
        return (
          <section key={s.id} className="rounded-2xl border bg-white p-3">
            <b>{name(user(s.teacher_id))}</b> · {s.supervise_date} · {s.time_text ?? "ยังไม่มีเวลา"}
            {cs.length === 0 && <p className="text-amber-600">ไม่มีผู้นิเทศที่เข้าเงื่อนไข (หรือติดกลุ่มพิเศษ)</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {cs.map((c: any) => {
                const on = d.links.some((l: any) => l.session_id === s.id && l.user_id === c.user_id);
                return (
                  <label key={c.user_id} className="rounded-full border px-3 py-1">
                    <input type="checkbox" checked={on} disabled={!on && c.clash} onChange={e => toggle(s.id, c.user_id, e.target.checked, c.free)} /> {name(user(c.user_id))}{" "}
                    <span className={c.clash ? "text-red-600" : c.free ? "text-emerald-600" : "text-amber-600"}>{c.clash ? "ชนนัด" : c.free ? "ว่าง" : "ติดคาบ"}</span>
                    <span className="text-slate-400"> ({c.load})</span>
                  </label>
                );
              })}
            </div>
          </section>
        );
      })}
      {mode === "ev" && who && (
        <section className="rounded-2xl border bg-white p-4">
          <h2 className="mb-2 font-black">เลือกครูที่ {name(user(who))} จะนิเทศ</h2>
          {sessions.map((s: any) => {
            const c = cand.find((x: any) => x.session_id === s.id && x.user_id === who);
            const on = d.links.some((l: any) => l.session_id === s.id && l.user_id === who);
            if (!c) return null;
            return (
              <label key={s.id} className="flex flex-wrap items-center gap-2 border-t py-2">
                <input type="checkbox" checked={on} disabled={!on && c.clash} onChange={e => toggle(s.id, who, e.target.checked, c.free)} />
                <b>{name(user(s.teacher_id))}</b> {s.supervise_date} · {s.time_text ?? "ยังไม่มีเวลา"}
                <span className={c.clash ? "text-red-600" : !s.time_text ? "text-slate-400" : c.free ? "text-emerald-600" : "text-amber-600"}>
                  {c.clash ? "ชนนัดนิเทศอื่น" : !s.time_text ? "ตรวจคาบว่างไม่ได้" : c.free ? "ว่าง" : "ติดคาบ"}
                </span>
              </label>
            );
          })}
        </section>
      )}
    </main>
  );
}
