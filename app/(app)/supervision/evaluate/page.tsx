"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { FORMS, LEVELS, SCORES, formLevel } from "../forms";
import DETAILS from "../levels.json";

const supabase: any = createClient();

export default function EvaluatePage() {
  const [me, setMe] = useState("");
  const [list, setList] = useState<any[]>([]);
  const [sid, setSid] = useState("");
  const [no, setNo] = useState(1);
  const [items, setItems] = useState<Record<string, number>>({});
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      const { data: id } = await supabase.rpc("sv_me");
      const { data, error } = await supabase.from("sv_session_evaluators")
        .select("sv_sessions(id,supervise_date,status,teacher:users!teacher_id(first_name,last_name))").eq("user_id", id);
      if (error) return setMsg(error.message);
      setMe(id);
      setList((data ?? []).map((r: any) => r.sv_sessions).filter((s: any) => s.status !== "cancelled"));
    })();
  }, []);

  useEffect(() => {
    let stale = false;
    setItems({}); setComment(""); setMsg("");
    if (!sid) return;
    supabase.from("sv_scores").select("*").match({ session_id: sid, evaluator_id: me, form_no: no }).maybeSingle()
      .then(({ data }: any) => { if (!stale && data) { setItems(data.items); setComment(data.comment ?? ""); } });
    return () => { stale = true; };
  }, [sid, no, me]);

  const form = FORMS[no - 1];
  const values = form.items.map((_, i) => items[i + 1]);
  const complete = values.every(v => v !== undefined);

  async function save() {
    const { error } = await supabase.from("sv_scores")
      .upsert({ session_id: sid, evaluator_id: me, form_no: no, items, comment }, { onConflict: "session_id,evaluator_id,form_no" });
    setMsg(error ? error.message : "บันทึกแล้ว");
  }

  return (
    <main className="max-w-3xl mx-auto p-4 space-y-3 text-sm">
      <Link href="/supervision" className="text-blue-600">← กลับ</Link>
      <h1 className="text-xl font-black">แบบประเมินการนิเทศ</h1>
      <select className="border rounded-xl p-2 w-full" value={sid} onChange={e => setSid(e.target.value)}>
        <option value="">เลือกรายการที่คุณเป็นผู้นิเทศ</option>
        {list.map(s => <option key={s.id} value={s.id}>{s.supervise_date} · {s.teacher?.first_name} {s.teacher?.last_name}</option>)}
      </select>
      <div className="flex gap-2 flex-wrap">
        {FORMS.map(f => <button key={f.no} onClick={() => setNo(f.no)} className={`border rounded-xl px-3 py-2 ${no === f.no ? "bg-blue-600 text-white" : ""}`}>{f.title}</button>)}
      </div>
      {sid && <>
        {form.items.map((t, i) => (
          <fieldset key={`${no}-${i}`} className="border rounded-xl p-3 bg-white">
            <p className="font-bold mb-2">{i + 1}. {t}</p>
            <div className="space-y-2">
              {SCORES.map(([v, label]) => (
                <label key={v} className="block rounded-lg border p-2"><input type="radio" name={`q${i}`} checked={items[i + 1] === v} onChange={() => setItems({ ...items, [i + 1]: v })} /> {label}{v > 0 && ` (${v})`}
                  {v > 0 && <span className="mt-1 block whitespace-pre-line text-xs text-slate-600">{(DETAILS as any)[no][i][4 - v]}</span>}</label>
              ))}
            </div>
          </fieldset>
        ))}
        <textarea className="border rounded-xl p-2 w-full" rows={3} placeholder="ข้อเสนอแนะ" value={comment} onChange={e => setComment(e.target.value)} />
        <p className="font-bold">ผลด้านนี้: {complete ? LEVELS[formLevel(no, values)] : "กรอกให้ครบทุกข้อ"}</p>
        <button onClick={save} disabled={!complete} className="w-full bg-blue-600 text-white rounded-xl py-2 font-bold disabled:opacity-50">บันทึก</button>
      </>}
      {msg && <p>{msg}</p>}
    </main>
  );
}
