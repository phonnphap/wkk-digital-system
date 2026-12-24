"use client";
// วางที่ app/(app)/assets/purge/page.tsx  (ต้องรัน purge_assets.sql ก่อน)
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/assets";

const OWNER = "admin@khienkhet.ac.th";
const PHRASE = "ลบข้อมูลครุภัณฑ์ทั้งหมด";

export default function PurgePage() {
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [tables, setTables] = useState<{ table: string; rows: number }[] | null>(null);
  const [err, setErr] = useState("");
  const [text, setText] = useState(""); const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ stamp: string; tables: { table: string; rows: number; backup: string }[] } | null>(null);

  useEffect(() => { supabase.auth.getUser().then(({ data }: { data: { user: { email?: string } | null } }) => setEmail(data.user?.email?.toLowerCase() ?? null)); }, []);
  useEffect(() => {
    if (email !== OWNER) return;
    supabase.rpc("purge_preview").then(({ data, error }: { data: { table: string; rows: number }[] | null; error: { message: string } | null }) => {
      if (error) setErr(error.message); else setTables(data);
    });
  }, [email]);

  async function run() {
    if (!window.confirm("ยืนยันครั้งสุดท้าย: ลบข้อมูลครุภัณฑ์ทั้งหมดและข้อมูลที่เกี่ยวข้อง?\n(ระบบสำรองไว้ให้ก่อนลบ)")) return;
    setBusy(true); setErr("");
    const { data, error } = await supabase.rpc("purge_all_assets", { p_confirm: text });
    setBusy(false);
    if (error) return setErr(error.message);
    setDone(data); setTables(null);
  }

  if (email === undefined) return <p className="p-6 text-sm text-slate-400">กำลังตรวจสอบสิทธิ์...</p>;
  if (email !== OWNER) return <p className="p-6 text-sm text-slate-500">เฉพาะผู้ดูแลระบบ ({OWNER}) เท่านั้น</p>;
  const total = tables?.reduce((s, t) => s + t.rows, 0) ?? 0;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <Link href="/assets/admin" className="text-sm text-slate-500">← ภาพรวม</Link>
      <h1 className="mt-2 text-lg font-bold text-rose-700">ลบข้อมูลครุภัณฑ์ทั้งหมด</h1>

      {done ? (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
          <p className="font-bold text-emerald-800">ลบเรียบร้อย ระบบสำรองข้อมูลก่อนลบไว้แล้ว (รหัสสำรอง {done.stamp})</p>
          <ul className="mt-2 space-y-0.5 font-mono text-xs text-slate-700">{done.tables.map((t) => <li key={t.table}>{t.backup} · {t.rows} แถว</li>)}</ul>
          <p className="mt-3 text-xs text-slate-600">ถ้าต้องการกู้คืน ดูวิธีท้ายไฟล์ purge_assets.sql (รันใน Supabase SQL Editor)</p>
        </div>
      ) : (
        <>
          <div className="mt-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-slate-700">
            <p className="font-bold text-rose-700">สิ่งที่จะเกิดขึ้น</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>ลบครุภัณฑ์ทุกรายการ ประวัติ ตัวนับเลข และตารางอื่นที่อ้างอิงครุภัณฑ์ (ตามรายการด้านล่าง)</li>
              <li><b>ไม่ลบ</b> รายชื่อห้อง หมวดหมู่ และการตั้งค่าระบบ</li>
              <li>ตัวนับเลขถูกล้าง รายการที่เพิ่มใหม่จะเริ่มเลข 01 อีกครั้ง อาจซ้ำกับเลขบนสติกเกอร์ที่ติดไปแล้ว</li>
              <li>สติกเกอร์ QR ที่ติดไปแล้วจะสแกนไม่เจอรายการ (ถ้ากู้คืนจากสำรอง จะกลับมาใช้ได้)</li>
              <li>ระบบสำรองทุกตารางไว้ในที่ที่หน้าเว็บเข้าไม่ถึงก่อนลบ ถ้าสำรองไม่สำเร็จ จะไม่ลบอะไรเลย</li>
            </ul>
          </div>

          <p className="mt-4 text-sm font-bold text-slate-700">ข้อมูลที่จะถูกล้าง{tables ? ` (รวม ${total.toLocaleString()} แถว)` : ""}</p>
          {!tables && !err && <p className="text-sm text-slate-400">กำลังโหลด...</p>}
          {tables && <ul className="mt-1 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white text-sm">{tables.map((t) => <li key={t.table} className="flex justify-between px-3 py-2"><span className="font-mono">{t.table}</span><span>{t.rows.toLocaleString()} แถว</span></li>)}</ul>}

          <label className="mt-4 block text-xs font-bold text-slate-600">พิมพ์ว่า “{PHRASE}” เพื่อยืนยัน
            <input value={text} onChange={(e) => setText(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal" />
          </label>
          <label className="mt-2 flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />ฉันเข้าใจว่าสติกเกอร์ที่ติดไปแล้วจะสแกนไม่เจอรายการจนกว่าจะกู้คืนหรือพิมพ์ใหม่</label>
          {err && <p className="mt-2 text-sm font-bold text-rose-600">{err}</p>}
          <button onClick={run} disabled={busy || !tables || text !== PHRASE || !ack} className="mt-4 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40">{busy ? "กำลังสำรองและลบ..." : "สำรองแล้วลบทั้งหมด"}</button>
        </>
      )}
    </div>
  );
}