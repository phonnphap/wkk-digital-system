"use client";
export const dynamic = "force-dynamic";

// หน้าที่ปุ่ม ✅/❌ บนการ์ด Teams เปิดมา: /goout/action?id=...&slot=1|2&action=approved|rejected
// แสดงสรุปคำขอ → (ไม่อนุญาต) ระบุเหตุผล → กดยืนยัน  (ไม่ทำงานทันทีที่เปิดลิงก์ กัน Teams พรีวิวลิงก์แล้วกดแทน)
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fullName, toThaiDateLong, fmtHours } from "@/lib/goout-core";

const supabase = createClient();

export default function GooutActionPage() {
  const [state, setState] = useState<"loading" | "nologin" | "notfound" | "ready" | "done">("loading");
  const [req, setReq] = useState<any>(null);
  const [requester, setRequester] = useState<any>(null);
  const [slot, setSlot] = useState<1 | 2>(1);
  const [action, setAction] = useState<"approved" | "rejected">("approved");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      const q = new URLSearchParams(window.location.search);
      const id = q.get("id") ?? "";
      setSlot(q.get("slot") === "2" ? 2 : 1);
      setAction(q.get("action") === "rejected" ? "rejected" : "approved");
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setState("nologin"); return; }
      const { data: r } = await supabase.from("out_requests").select("*").eq("id", id).maybeSingle();
      if (!r) { setState("notfound"); return; }
      const { data: u } = await supabase.from("users").select("id,title,first_name,last_name,position").eq("id", (r as any).user_id).maybeSingle();
      setReq(r); setRequester(u); setState("ready");
    })();
  }, []);

  async function submit() {
    if (action === "rejected" && !reason.trim()) { alert("กรุณาระบุเหตุผลที่ไม่อนุญาต"); return; }
    setBusy(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/goout-action", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ outId: req.id, slot, action, reason }),
      });
      const j = await res.json().catch(() => ({}));
      if (j.ok) {
        setMsg({ ok: true, text: action === "approved"
          ? (j.fullyApproved ? "✅ อนุญาตเรียบร้อย — แจ้งผู้ขอและหัวหน้าสายชั้นแล้ว" : "✅ อนุญาตแล้ว — ส่งต่อให้รองผู้อำนวยการฝ่ายบุคคล")
          : "❌ บันทึกการไม่อนุญาตแล้ว — แจ้งผู้ขอเรียบร้อย" });
        setState("done");
      } else setMsg({ ok: false, text: j.error ?? "เกิดข้อผิดพลาด" });
    } catch (e: any) { setMsg({ ok: false, text: e?.message ?? "เกิดข้อผิดพลาด" }); }
    setBusy(false);
  }

  const Shell = ({ children }: { children: React.ReactNode }) => (
    <div className="min-h-screen bg-gradient-to-b from-teal-50 to-slate-50 flex items-center justify-center p-4" style={{ fontFamily: "'Sarabun',sans-serif" }}>
      <div className="bg-white rounded-3xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">{children}</div>
    </div>
  );

  if (state === "loading") return <Shell><p className="p-8 text-center text-slate-400 font-bold animate-pulse">กำลังโหลด...</p></Shell>;
  if (state === "nologin") return (
    <Shell><div className="p-8 text-center space-y-3">
      <p className="font-black text-slate-700">🔒 กรุณาเข้าสู่ระบบก่อน</p>
      <p className="text-sm text-slate-500">เข้าสู่ระบบแล้วกดปุ่มจากการ์ดใน Teams อีกครั้ง</p>
      <a href="/" className="inline-block px-5 py-2.5 rounded-xl bg-teal-600 text-white font-black text-sm">ไปหน้าเข้าสู่ระบบ</a>
    </div></Shell>
  );
  if (state === "notfound") return <Shell><p className="p-8 text-center text-slate-500 font-bold">ไม่พบคำขอนี้ (อาจถูกลบหรือยกเลิกไปแล้ว)</p></Shell>;

  const mine = req?.[`approver_${slot}_status`];
  const closed = req && (req.status !== "pending" || mine !== "pending");

  return (
    <Shell>
      <div className={`px-6 py-4 text-white ${action === "approved" ? "bg-gradient-to-r from-emerald-500 to-teal-600" : "bg-gradient-to-r from-red-500 to-rose-600"}`}>
        <p className="font-black text-lg">{action === "approved" ? "✅ ยืนยันอนุญาต" : "❌ ไม่อนุญาต"} · ออกนอกโรงเรียน</p>
        <p className="text-white/80 text-xs">ผู้อนุมัติลำดับ {slot}</p>
      </div>
      <div className="p-6 space-y-4">
        <div className="bg-slate-50 rounded-2xl p-4 text-sm space-y-1">
          <p className="font-black text-slate-800">{fullName(requester)}</p>
          <p className="text-slate-500 text-xs">{requester?.position}</p>
          <p className="text-slate-700 font-bold pt-1">{toThaiDateLong(req.request_date)} · {String(req.planned_start).slice(0, 5)}–{String(req.planned_end).slice(0, 5)} น. ({fmtHours(Number(req.planned_hours))} ชม.)</p>
          <p className="text-slate-600">📍 {req.destination}</p>
          <p className="text-slate-600">📝 {req.purpose}</p>
        </div>

        {state === "done" && msg ? (
          <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-200 p-4 text-emerald-700 font-black text-sm text-center">{msg.text}</div>
        ) : closed ? (
          <div className="rounded-2xl bg-slate-100 p-4 text-slate-600 font-bold text-sm text-center">
            ℹ️ รายการนี้{req.status === "approved" ? "อนุญาตครบแล้ว" : req.status === "rejected" ? "ไม่อนุญาตแล้ว" : req.status === "cancelled" ? "ถูกยกเลิกแล้ว" : "มีผู้ดำเนินการขั้นนี้แล้ว"}
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              {(["approved", "rejected"] as const).map(a => (
                <button key={a} onClick={() => setAction(a)}
                  className={`flex-1 py-2 rounded-xl text-sm font-black border-2 ${action === a ? (a === "approved" ? "bg-emerald-50 border-emerald-400 text-emerald-700" : "bg-red-50 border-red-400 text-red-700") : "bg-white border-slate-200 text-slate-500"}`}>
                  {a === "approved" ? "✅ อนุญาต" : "❌ ไม่อนุญาต"}
                </button>
              ))}
            </div>
            {action === "rejected" && (
              <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} placeholder="ระบุเหตุผลที่ไม่อนุญาต (จำเป็น)"
                className="w-full border-2 border-slate-200 rounded-xl px-4 py-3 text-sm resize-none focus:border-red-400 focus:outline-none" />
            )}
            {msg && !msg.ok && <p className="text-sm font-bold text-red-600">⚠️ {msg.text}</p>}
            <button onClick={submit} disabled={busy}
              className={`w-full py-3.5 rounded-2xl font-black text-white disabled:opacity-50 ${action === "approved" ? "bg-emerald-500 hover:bg-emerald-600" : "bg-red-500 hover:bg-red-600"}`}>
              {busy ? "กำลังบันทึก..." : action === "approved" ? "ยืนยันอนุญาต" : "ยืนยันไม่อนุญาต"}
            </button>
          </>
        )}
        <a href="/goout" className="block text-center text-xs font-bold text-teal-700 hover:underline">เปิดระบบขออนุญาตออกนอกโรงเรียน →</a>
      </div>
    </Shell>
  );
}
