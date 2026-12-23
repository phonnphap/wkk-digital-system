"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { LEVELS, formLevel, overall } from "../forms";

const supabase: any = createClient();
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

export default function SummaryPage() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const res = await Promise.all([
        supabase.from("sv_sessions").select("*,teacher:users!teacher_id(first_name,last_name)").neq("status", "cancelled").order("supervise_date"),
        supabase.from("sv_scores").select("*"),
        supabase.from("departments").select("*"),
        supabase.rpc("sv_me"),
        supabase.from("users").select("id,role,extra_roles,department_id"),
        supabase.from("sv_evaluators").select("*"),
      ]);
      const bad = res.find(r => r.error);
      if (bad) return setError(bad.error.message);
      const [all, scores, deps, me, users, evs] = res.map(r => r.data);
      const admin = ["admin", "director", "deputy_director"].includes(users.find((u: any) => u.id === me)?.role);
      const self = users.find((u: any) => u.id === me);
      const head = String(self?.extra_roles).includes("subject_dept_head") ? self.department_id : null;
      const sessions = all.filter((s: any) => admin || s.teacher_id === me
        || (head && s.department_id === head));
      setRows(sessions.map((s: any) => {
        const mine = scores.filter((c: any) => c.session_id === s.id);
        // แต่ละด้าน: หาระดับของผู้นิเทศแต่ละคน แล้วเฉลี่ย (ปัดลง)
        const levels = [1, 2, 3].map(no => {
          const l = mine.filter((c: any) => c.form_no === no).map((c: any) => formLevel(no, Object.values(c.items) as number[]));
          return l.length ? Math.floor(avg(l)) : null;
        });
        const all = mine.flatMap((c: any) => Object.values(c.items) as number[]);
        const dep = deps.find((d: any) => d.id === s.department_id);
        return { ...s, levels, percent: all.length ? avg(all) * 25 : null, dep: dep?.name ?? dep?.name_th ?? "—" };
      }));
    })();
  }, []);

  if (error) return <p className="p-4">{error}</p>;
  if (!rows) return <p className="p-4">กำลังโหลด...</p>;
  const scored = rows.filter(r => r.percent !== null);
  const groups = [["รวมที่คุณดูได้", rows] as const, ...[...new Set(rows.map(r => r.dep))].map(d => [d, rows.filter(r => r.dep === d)] as const)];
  const level = (l: number | null) => (l === null ? "—" : LEVELS[l]);

  return (
    <main className="max-w-5xl mx-auto p-4 space-y-4 text-sm">
      <Link href="/supervision" className="text-blue-600">← กลับ</Link>
      <h1 className="text-xl font-black">สรุปคะแนนนิเทศ</h1>
      <div className="grid gap-2 sm:grid-cols-3">
        {groups.map(([g, list]) => {
          const p = scored.filter(r => list.includes(r)).map(r => r.percent);
          return <div key={g} className="border rounded-xl p-3 bg-white"><p className="font-bold">{g}</p>
            <p className="text-2xl font-black">{p.length ? avg(p).toFixed(1) + "%" : "—"}</p><p>มีคะแนน {p.length}/{list.length} ครั้ง</p></div>;
        })}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left bg-white">
          <thead><tr>{["วันที่", "ครู", "หมวด", "ด้าน 1", "ด้าน 2", "ด้าน 3", "สรุป", "ร้อยละ", "เอกสาร"].map(h => <th key={h} className="p-2">{h}</th>)}</tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.id} className="border-t">
              {[r.supervise_date, `${r.teacher?.first_name ?? ""} ${r.teacher?.last_name ?? ""}`, r.dep, ...r.levels.map(level),
                level(r.levels.includes(null) ? null : overall(r.levels)), r.percent?.toFixed(1) ?? "—"].map((c, i) => <td key={i} className="p-2">{c}</td>)}
              <td className="p-2 whitespace-nowrap"><a className="mr-2 text-blue-600 underline" href={`/supervision/booklet?id=${r.id}`}>เล่ม</a><a className="text-blue-600 underline" href={`/supervision/satisfaction?id=${r.id}`}>ความพึงพอใจ</a></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </main>
  );
}
