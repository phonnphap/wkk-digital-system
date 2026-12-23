"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useScope } from "../scope";
import { createClient } from "@/lib/supabase/client";

const supabase: any = createClient();
const MONTHS = ["มค", "กพ", "มีค", "เมย", "พค", "มิย", "กค", "สค", "กย", "ตค", "พย", "ธค"];
const key = (s: string) => s.replace(/^\s*(นางสาว|นาง|นาย)|\s/g, "");

function parseDate(t: string) {
  const m = t.match(/(\d{1,2})\s*([ก-๙.]+)\s*(\d{2,4})/);
  const month = m ? MONTHS.indexOf(m[2].replace(/\./g, "")) + 1 : 0;
  if (!m || !month) return "";
  const y = Number(m[3]) < 100 ? 2500 + Number(m[3]) : Number(m[3]);
  return `${y - 543}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

export default function ImportPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const sc = useScope();
  useEffect(() => { supabase.from("users").select("id,first_name,last_name,department_id").then(({ data }: any) => setUsers(data ?? [])); }, []);

  function parse(text: string) {
    setRows(text.split("\n").flatMap(line => {
      const c = line.split("\t").map(x => x.trim());
      const n = c.find(x => /^(นาย|นาง)/.test(x));
      if (!n) return [];
      const t = c.findIndex(x => /\d{1,2}[.:]\d{2}/.test(x));
      const u = users.find(u => key(`${u.first_name}${u.last_name}`) === key(n));
      return [{ name: n, teacher_id: u?.department_id && sc?.can(u.department_id) ? u.id : null, date: parseDate(c.find(x => parseDate(x)) ?? ""),
        time: t < 0 ? "" : c[t], room: t < 0 ? "" : c[t + 1] ?? "", method: t < 0 ? "" : c[t + 2] ?? "" }];
    }));
  }
  const ready = rows.filter(r => r.teacher_id && r.date);

  async function save() {
    const { data, error } = await supabase.rpc("sv_import", { rows: ready });
    if (error) return alert(error.message);
    alert(`นำเข้า ${data} รายการ ข้าม ${ready.length - data} รายการ (มีนัดอยู่แล้ว)`);
    setRows([]);
  }

  if (!sc) return <p className="p-4">กำลังโหลด...</p>;
  if (!sc.canView) return <p className="p-4">ไม่มีสิทธิ์เข้าหน้านี้</p>;

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4 text-sm">
      <Link href="/supervision" className="text-blue-600">← กลับ</Link>
      <h1 className="text-xl font-black">นำเข้าตารางนิเทศจากชีต</h1>
      <textarea className="w-full rounded-xl border p-3" rows={5} placeholder="เลือกแถวใน Google Sheets แล้วคัดลอกมาวางที่นี่" onChange={e => parse(e.target.value)} />
      <table className="w-full bg-white text-left">
        <tbody>{rows.map((r, i) => (
          <tr key={i} className="border-t">
            <td className="p-2">{r.name}{!r.teacher_id && <p className="text-red-600">ไม่พบชื่อ ไม่มีกลุ่มสาระ หรืออยู่นอกกลุ่มของคุณ</p>}</td>
            <td className="p-2"><input type="date" value={r.date} onChange={e => setRows(rows.map((x, j) => j === i ? { ...x, date: e.target.value } : x))} />
              {r.date < new Date().toISOString().slice(0, 10) && <p className="text-amber-600">ตรวจวันที่</p>}</td>
            <td className="p-2">{r.time}</td><td className="p-2">{r.room}</td><td className="p-2">{r.method}</td>
          </tr>
        ))}</tbody>
      </table>
      <button disabled={!ready.length} onClick={save} className="rounded-xl bg-blue-600 px-6 py-2.5 font-bold text-white disabled:opacity-40">นำเข้า {ready.length} รายการ</button>
    </main>
  );
}
