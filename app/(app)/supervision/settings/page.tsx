"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

const supabase: any = createClient();
const KINDS: any = { deputy: "รองผู้อำนวยการ", head: "หัวหน้าหมวด", senior: "ครู คศ.3 ขึ้นไป" };
const name = (u: any) => `${u?.title ?? ""}${u?.first_name ?? ""} ${u?.last_name ?? ""}`;
const box = "rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm";

export default function SettingsPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [deps, setDeps] = useState<any[]>([]);
  const [list, setList] = useState<any[]>([]);
  const [uid, setUid] = useState("");
  const [dep, setDep] = useState("");
  const [kind, setKind] = useState("head");

  const load = useCallback(async () => {
    const [u, d, e] = await Promise.all([
      supabase.from("users").select("id,title,first_name,last_name").order("first_name"),
      supabase.from("departments").select("*"),
      supabase.from("sv_evaluators").select("*"),
    ]);
    const bad = u.error || d.error || e.error;
    if (bad) return alert(bad.message);
    setUsers(u.data); setDeps(d.data); setList(e.data);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function add() {
    const ids = dep === "all" ? deps.map(d => d.id) : [dep];
    const { error } = await supabase.from("sv_evaluators").upsert(ids.map(id => ({ user_id: uid, department_id: id, kind })));
    if (error) return alert(error.message);
    setUid(""); load();
  }
  async function remove(v: any) {
    if (!confirm("ลบผู้นิเทศคนนี้?")) return;
    const { error } = await supabase.from("sv_evaluators").delete().match({ user_id: v.user_id, department_id: v.department_id });
    if (error) alert(error.message); else load();
  }

  return (
    <main className="mx-auto max-w-4xl space-y-4 p-4 text-sm">
      <Link href="/supervision" className="text-blue-600">← กลับ</Link>
      <h1 className="text-xl font-black">ตั้งค่าผู้นิเทศ</h1>
      <div className="grid gap-2 rounded-2xl border bg-white p-4 sm:grid-cols-4">
        <select className={box} value={uid} onChange={e => setUid(e.target.value)}>
          <option value="">เลือกบุคลากร</option>
          {users.map(u => <option key={u.id} value={u.id}>{name(u)}</option>)}
        </select>
        <select className={box} value={kind} onChange={e => setKind(e.target.value)}>
          {Object.entries(KINDS).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className={box} value={dep} onChange={e => setDep(e.target.value)}>
          <option value="">เลือกกลุ่มสาระ</option>
          <option value="all">ทุกกลุ่มสาระ</option>
          {deps.map(d => <option key={d.id} value={d.id}>{d.name ?? d.name_th}</option>)}
        </select>
        <button disabled={!uid || !dep} onClick={add} className="rounded-xl bg-blue-600 font-bold text-white disabled:opacity-40">เพิ่ม</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {deps.map(d => (
          <section key={d.id} className="rounded-2xl border bg-white p-4">
            <h2 className="mb-2 font-black">{d.name ?? d.name_th}</h2>
            {!list.some(v => v.department_id === d.id) && <p className="text-amber-600">ยังไม่มีผู้นิเทศ</p>}
            {list.filter(v => v.department_id === d.id).map(v => (
              <p key={v.user_id} className="flex justify-between py-1">
                <span>{name(users.find(u => u.id === v.user_id))} <span className="text-slate-400">· {KINDS[v.kind]}</span></span>
                <button onClick={() => remove(v)} className="text-red-600">ลบ</button>
              </p>
            ))}
          </section>
        ))}
      </div>
    </main>
  );
}
