// 📁 วางที่: app/admission/admin/qr/page.tsx  [ใหม่ — ต้อง npm i qrcode]
"use client";
export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { LEVELS, SCHOOL, type Level } from "@/lib/admission-config";

const CHOICES: [string, string][] = [["", "ทุกระดับชั้น (ป.1 · ม.1 · ม.4)"], ["p1", "ป.1"], ["m1", "ม.1"], ["m4", "ม.4"]];

export default function AdmissionQrPoster() {
  const [lv, setLv] = useState("");
  const [year, setYear] = useState(new Date().getFullYear() + 544);
  const [site, setSite] = useState("");
  const [qr, setQr] = useState("");
  useEffect(() => { setSite(window.location.origin); }, []);

  const url = site ? `${site}/admission${lv ? `?level=${lv}` : ""}` : "";
  useEffect(() => {
    if (url) QRCode.toDataURL(url, { width: 900, margin: 1, errorCorrectionLevel: "H" }).then(setQr);
  }, [url]);

  const title = lv ? `รับสมัครนักเรียน ${LEVELS[lv as Level].label}` : "รับสมัครนักเรียนใหม่";
  return (
    <div className="min-h-screen bg-slate-100 print:bg-white" style={{ fontFamily: "'Sarabun','IBM Plex Sans Thai',sans-serif" }}>
      <style>{`@media print{@page{size:A4;margin:0}.noprint{display:none!important}.poster{box-shadow:none!important;margin:0!important;width:210mm!important;min-height:297mm!important}}`}</style>

      <div className="noprint bg-white border-b border-slate-200 px-4 py-3 flex items-center gap-3 flex-wrap">
        <a href="/admission/admin" className="text-sm font-black text-slate-500">← กลับหน้าจัดการ</a>
        <select value={lv} onChange={(e) => setLv(e.target.value)} className="border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold">
          {CHOICES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <label className="text-sm font-bold text-slate-600">ปีการศึกษา <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-24 border-2 border-slate-200 rounded-xl px-2 py-1.5 text-sm" /></label>
        <button onClick={() => window.print()} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-black">🖨️ พิมพ์ป้าย (A4)</button>
        {qr && <a href={qr} download={`QR_สมัครเรียน${lv ? "_" + lv : ""}.png`} className="px-4 py-2 rounded-xl border-2 border-slate-200 bg-white text-sm font-black text-slate-700">⬇️ ดาวน์โหลด QR (PNG)</a>}
        <span className="text-xs text-slate-400 break-all">{url}</span>
      </div>

      <div className="poster bg-white mx-auto my-6 shadow-xl text-center" style={{ width: "210mm", minHeight: "297mm", padding: "16mm 14mm" }}>
        <img src="/school-logo.png" alt="" style={{ width: 110, height: 110, objectFit: "contain", margin: "0 auto" }} onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} />
        <p style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{SCHOOL.name}</p>
        <p style={{ fontSize: 13, color: "#475569" }}>{SCHOOL.area}</p>
        <h1 style={{ fontSize: 46, fontWeight: 900, color: "#1d4ed8", marginTop: 18, lineHeight: 1.15 }}>{title}</h1>
        <p style={{ fontSize: 26, fontWeight: 700, marginTop: 2 }}>ปีการศึกษา {year}</p>
        <p style={{ fontSize: 24, fontWeight: 800, marginTop: 18, color: "#0f172a" }}>สมัครออนไลน์ — สแกน QR Code</p>
        <div style={{ margin: "10px auto 0", width: 380, height: 380, border: "6px solid #1d4ed8", borderRadius: 24, padding: 14 }}>
          {qr ? <img src={qr} alt="QR" style={{ width: "100%", height: "100%" }} /> : <p style={{ paddingTop: 150, color: "#94a3b8" }}>กำลังสร้าง QR...</p>}
        </div>
        <p style={{ fontSize: 15, marginTop: 8, color: "#334155", wordBreak: "break-all" }}>หรือเข้าเว็บ <b>{url.replace(/^https?:\/\//, "")}</b></p>

        <div style={{ display: "flex", justifyContent: "center", gap: 14, marginTop: 22, textAlign: "left" }}>
          {[["1", "สแกน QR\nกรอกข้อมูล"], ["2", "อัปโหลด\nเอกสาร"], ["3", "ตรวจสอบสถานะ\nแก้ไขเอกสาร"], ["4", "ดูผลสอบ\nประกาศคะแนน"]].map(([n, t]) => (
            <div key={n} style={{ width: 150, border: "2px solid #bfdbfe", background: "#eff6ff", borderRadius: 16, padding: "10px 12px" }}>
              <div style={{ fontSize: 28, fontWeight: 900, color: "#1d4ed8" }}>{n}</div>
              <div style={{ fontSize: 15, fontWeight: 700, whiteSpace: "pre-line", lineHeight: 1.35 }}>{t}</div>
            </div>
          ))}
        </div>
        <p style={{ fontSize: 15, marginTop: 20, color: "#334155", lineHeight: 1.7 }}>เตรียมไฟล์รูปหรือ PDF (ไม่เกิน 4 MB ต่อไฟล์): รูปถ่ายนักเรียน · ทะเบียนบ้าน · สูติบัตร · บัตรประชาชน · ระเบียนผลการเรียน<br />ใช้ได้ทั้งโทรศัพท์มือถือและคอมพิวเตอร์ ติดตามผลด้วยเลขบัตรประชาชนและวันเกิดนักเรียน</p>
      </div>
    </div>
  );
}
