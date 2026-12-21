"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { SATISFACTION, SAT_LEVELS } from "../forms";

const supabase: any = createClient();

export default function SatisfactionPage() {
  const [sid, setSid] = useState("");
  const [items, setItems] = useState<Record<string, number>>({});
  const [comment, setComment] = useState("");

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setSid(id);
    supabase.from("sv_satisfaction").select("*").eq("session_id", id).maybeSingle()
      .then(({ data }: any) => { if (data) { setItems(data.items); setComment(data.comment ?? ""); } });
  }, []);

  async function save() {
    const { error } = await supabase.from("sv_satisfaction").upsert({ session_id: sid, items, comment });
    alert(error ? "บันทึกไม่สำเร็จ (ประเมินได้เฉพาะผู้รับการนิเทศ): " + error.message : "บันทึกแล้ว");
  }

  return (
    <main className="mx-auto max-w-3xl space-y-3 p-4 text-sm">
      <Link href="/supervision/summary" className="text-blue-600">← กลับ</Link>
      <h1 className="text-xl font-black">แบบประเมินความพึงพอใจต่อการนิเทศ</h1>
      {SATISFACTION.map((t, i) => (
        <fieldset key={t} className="rounded-xl border bg-white p-3">
          <p className="mb-2 font-bold">{i + 1}. {t}</p>
          <div className="flex flex-wrap gap-3">
            {SAT_LEVELS.map(([v, label]) => (
              <label key={v}><input type="radio" name={`q${i}`} checked={items[i + 1] === v} onChange={() => setItems({ ...items, [i + 1]: v })} /> {label}</label>
            ))}
          </div>
        </fieldset>
      ))}
      <textarea className="w-full rounded-xl border p-2" rows={3} placeholder="ข้อเสนอแนะ" value={comment} onChange={e => setComment(e.target.value)} />
      <button disabled={Object.keys(items).length < SATISFACTION.length} onClick={save} className="w-full rounded-xl bg-blue-600 py-2 font-bold text-white disabled:opacity-40">บันทึก</button>
    </main>
  );
}
