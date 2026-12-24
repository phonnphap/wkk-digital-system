"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useScope } from "../scope";
import { createClient } from "@/lib/supabase/client";
import { isEligible } from "../forms";

const supabase: any = createClient();
const KINDS: any = { deputy: "รองผู้อำนวยการ", head: "หัวหน้าหมวด", senior: "ครู คศ.3 ขึ้นไป", senior2: "ครู คศ.2", senior1: "ครู คศ.1 (นิเทศ คศ.1/อัตราจ้าง)" };
const name = (u: any) => `${u?.title ?? ""}${u?.first_name ?? ""} ${u?.last_name ?? ""}`;
const box = "rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm"; 

export default function SettingsPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [deps, setDeps] = useState<any[]>([]);
  const [list, setList] = useState<any[]>([]);
  const [uid, setUid] = useState("");
  const [q, setQ] = useState("");
  const [tags, setTags] = useState<any[]>([]);
  const [tq, setTq] = useState("");
  const [tag, setTag] = useState("");
  const [dep, setDep] = useState("");
  const [kind, setKind] = useState("senior");
  const sc = useScope();

  const load = useCallback(async () => {
    const [u, d, e] = await Promise.all([
      supabase.from("users").select("id,title,first_name,last_name,position,role,department_id").order("first_name"),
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
    setUid(""); setQ(""); load();
  }
  async function remove(v: any) {
    if (!confirm("ลบผู้นิเทศคนนี้?")) return;
    const { error } = await supabase.from("sv_evaluators").delete().match({ user_id: v.user_id, department_id: v.department_id });
    if (error) alert(error.message); else load();
  }

  const people = users.filter(isEligible);
  const choices = people.filter(u => {
    const p = String(u.position ?? "");
    if (kind === "deputy") return u.role === "deputy_director" || p.includes("รองผู้อำนวยการ");
    if (kind === "senior1") return /คศ\.?\s*1/.test(p);
    if (kind === "senior") return /คศ\.?\s*[345]/.test(p);
    return /คศ\.?\s*2/.test(p);
  });
  const tagPeople = people.filter(u => sc?.can(u.department_id));
  const label = (u: any) => (u ? `${name(u).trim()} (${u.position ?? "-"})` : "—");
  const loadTags = useCallback(async () => { const { data } = await supabase.from("sv_tags").select("*"); setTags(data ?? []); }, []);
  useEffect(() => { loadTags(); }, [loadTags]);
  async function addTag() {
    const u = tagPeople.find(x => label(x) === tq.trim());
    if (!u || !tag.trim()) return alert("เลือกชื่อและกรอกกลุ่มพิเศษ");
    const { error } = await supabase.from("sv_tags").upsert({ user_id: u.id, tag: tag.trim() });
    if (error) return alert(error.message);
    setTq(""); setTag(""); loadTags();
  }
  async function delTag(id: string) { await supabase.from("sv_tags").delete().eq("user_id", id); loadTags(); }

  if (!sc) return <p className="p-4">กำลังโหลด...</p>;
  if (!sc.canView) return <p className="p-4">ไม่มีสิทธิ์เข้าหน้านี้</p>;

  return (
    <main className="mx-auto max-w-4xl space-y-4 p-4 text-sm">
      <Link href="/supervision" className="text-blue-600">← กลับ</Link>
      <h1 className="text-xl font-black">ตั้งค่าผู้นิเทศ</h1>
      <div className="grid gap-2 rounded-2xl border bg-white p-4 sm:grid-cols-4">
        <input list="people" className={box} placeholder="พิมพ์ค้นหาชื่อ" value={q}
          onChange={e => { setQ(e.target.value); setUid(choices.find(u => label(u) === e.target.value.trim())?.id ?? ""); }} />
        <datalist id="people">{choices.map(u => <option key={u.id} value={label(u)} />)}</datalist>
        <select className={box} value={kind} onChange={e => { setKind(e.target.value); setQ(""); setUid(""); }}>
          {Object.entries(KINDS).filter(([k]) => k !== "head" && (sc.isAdmin || k !== "senior1")).map(([k, v]: any) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className={box} value={dep} onChange={e => setDep(e.target.value)}>
          <option value="">เลือกกลุ่มสาระ</option>
          {sc.isAdmin && <option value="all">ทุกกลุ่มสาระ</option>}
          {deps.filter(d => sc.can(d.id)).map(d => <option key={d.id} value={d.id}>{d.name ?? d.name_th}</option>)}
        </select>
        <button disabled={!uid || !dep} onClick={add} className="rounded-xl bg-blue-600 font-bold text-white disabled:opacity-40">เพิ่ม</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {deps.filter(d => sc.can(d.id)).map(d => (
          <section key={d.id} className="rounded-2xl border bg-white p-4">
            <h2 className="mb-2 font-black">{d.name ?? d.name_th}</h2>
            {!list.some(v => v.department_id === d.id) && <p className="text-amber-600">ยังไม่มีผู้นิเทศ</p>}
            {list.filter(v => v.department_id === d.id).map(v => (
              <p key={v.user_id} className="flex justify-between py-1">
                <span>{label(users.find(u => u.id === v.user_id))} <span className="text-slate-400">· {KINDS[v.kind]}</span></span>
                {(sc?.isAdmin || v.kind !== "senior1") && <button onClick={() => remove(v)} className="text-red-600">ลบ</button>}
              </p>
            ))}
          </section>
        ))}
      </div>
      {sc.isAdmin && (<section className="rounded-2xl border bg-white p-4">
        <h2 className="mb-1 font-black">กลุ่มพิเศษ (ล็อกผู้นิเทศเฉพาะกลุ่ม)</h2>
        <p className="mb-2 text-slate-500">ครูที่มีป้ายกลุ่ม เช่น คอมพิวเตอร์ นาฏศิลป์ ดนตรี จะถูกจัดให้ผู้นิเทศที่มีป้ายเดียวกันเท่านั้น (ติดป้ายให้ผู้นิเทศด้วย)</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <datalist id="tagpeople">{tagPeople.map(u => <option key={u.id} value={label(u)} />)}</datalist>
          <input list="tagpeople" className={box} placeholder="ค้นหาชื่อ" value={tq} onChange={e => setTq(e.target.value)} />
          <input className={box} placeholder="กลุ่ม เช่น คอมพิวเตอร์" value={tag} onChange={e => setTag(e.target.value)} />
          <button onClick={addTag} className="rounded-xl bg-blue-600 font-bold text-white">บันทึก</button>
        </div>
        {tags.filter(t => tagPeople.some(u => u.id === t.user_id)).map(t => (
          <p key={t.user_id} className="flex justify-between py-1">
            <span>{label(users.find(u => u.id === t.user_id))} · <b>{t.tag}</b></span>
            <button onClick={() => delTag(t.user_id)} className="text-red-600">ลบ</button>
          </p>
        ))}
      </section>)}
    </main>
  );
}
