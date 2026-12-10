// path: app/donations/page.tsx — ครูกรอกข้อมูล > ตรวจสลิป > ได้ภาพ PNG/JPG
"use client";

import { useEffect, useRef, useState } from "react";
import { Prompt } from "next/font/google";

const font = Prompt({ subsets: ["thai", "latin"], weight: ["500", "700"] });

// ===== ปรับตำแหน่งให้ตรงกับเทมเพลตจาก Canva ตรงนี้ =====
// ค่าเป็นสัดส่วน 0–1 ของภาพ (x: ซ้าย→ขวา, y: บน→ล่าง) ส่วน size เทียบกับความกว้างภาพ
const TEMPLATE_SRC = "/templates/donation.png";
const LAYOUT = {
  photo:  { x: 0.2, y: 0.18, w: 0.6, h: 0.4, radius: 0.03 },
  name:   { x: 0.5, y: 0.67, size: 0.06,  color: "#1e293b", weight: 700 },
  room:   { x: 0.5, y: 0.73, size: 0.04,  color: "#475569", weight: 500 },
  gift:   { x: 0.5, y: 0.83, size: 0.065, color: "#b45309", weight: 700 },
  maxTextWidth: 0.84,
};

type Kind = "slip" | "cash" | "item";
type Slip = { transRef: string; amount: number; date: string; time: string; sender: string; receiver: string };

const baht = (n: number) => n.toLocaleString("th-TH", { maximumFractionDigits: 2 });
const input = "w-full rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-base";

// ย่อเฉพาะไฟล์ใหญ่ เพื่อไม่ให้ QR บนสลิปเสียความคมชัด
async function shrinkIfLarge(file: File): Promise<Blob> {
  if (file.size <= 4_000_000) return file;
  const bmp = await createImageBitmap(file);
  const r = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error("resize"))), "image/jpeg", 0.92));
}

export default function DonationPage() {
  const [pin, setPin] = useState("");
  const [name, setName] = useState("");
  const [room, setRoom] = useState("");
  const [kind, setKind] = useState<Kind>("slip");
  const [cash, setCash] = useState("");
  const [item, setItem] = useState("");
  const [slip, setSlip] = useState<Slip | null>(null);
  const [slipMsg, setSlipMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [template, setTemplate] = useState<HTMLImageElement | null>(null);
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [focus, setFocus] = useState(0.5);
  const [fontReady, setFontReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const gift =
    kind === "slip" ? (slip ? `จำนวน ${baht(slip.amount)} บาท` : "")
    : kind === "cash" ? (Number(cash) > 0 ? `จำนวน ${baht(Number(cash))} บาท` : "")
    : item.trim();

  const ready = !!(name.trim() && gift);

  useEffect(() => {
    const img = new Image();
    img.onload = () => setTemplate(img);
    img.src = TEMPLATE_SRC;
    const sample = "กขคงจ ชั้น บาท abc 123";
    Promise.all([500, 700].map(w => document.fonts.load(`${w} 40px ${font.style.fontFamily}`, sample)))
      .finally(() => setFontReady(true));
  }, []);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const W = template?.naturalWidth ?? 1080;
    const H = template?.naturalHeight ?? 1350;
    c.width = W; c.height = H;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fffaf0"; g.fillRect(0, 0, W, H);
    if (template) g.drawImage(template, 0, 0, W, H);

    if (photo) {
      const p = LAYOUT.photo;
      const x = p.x * W, y = p.y * H, w = p.w * W, h = p.h * H;
      const s = Math.max(w / photo.width, h / photo.height);
      const sw = w / s, sh = h / s;
      g.save();
      g.beginPath(); g.roundRect(x, y, w, h, p.radius * W); g.clip();
      g.drawImage(photo, (photo.width - sw) * focus, (photo.height - sh) * focus, sw, sh, x, y, w, h);
      g.restore();
    }

    const write = (text: string, o: { x: number; y: number; size: number; color: string; weight: number }) => {
      if (!text) return;
      let size = o.size * W;
      const set = () => { g.font = `${o.weight} ${size}px ${font.style.fontFamily}`; };
      set();
      while (g.measureText(text).width > LAYOUT.maxTextWidth * W && size > 12) { size -= 2; set(); }
      g.fillStyle = o.color; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(text, o.x * W, o.y * H);
    };
    write(name.trim(), LAYOUT.name);
    write(room.trim() ? `ชั้น ${room.trim()}` : "", LAYOUT.room);
    write(gift, LAYOUT.gift);
  }, [template, photo, focus, name, room, gift, fontReady]);

  async function onSlip(file?: File) {
    if (!file) return;
    setSlip(null); setBusy(true); setSlipMsg("⏳ กำลังตรวจสลิป...");
    try {
      const fd = new FormData();
      fd.append("slip", await shrinkIfLarge(file), "slip.jpg");
      const res = await fetch("/api/donations/slip", { method: "POST", headers: { "x-teacher-key": pin }, body: fd });
      const j = await res.json();
      if (j.ok) { setSlip(j.slip); setSlipMsg(""); }
      else setSlipMsg("❌ " + (j.error ?? "ตรวจสลิปไม่สำเร็จ"));
    } catch { setSlipMsg("❌ เชื่อมต่อระบบตรวจสลิปไม่ได้"); }
    setBusy(false);
  }

  function download(type: "png" | "jpeg") {
    canvasRef.current?.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ขอบคุณ ${name.trim().replace(/[\\/:*?"<>|]/g, "")}.${type === "png" ? "png" : "jpg"}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, `image/${type}`, 0.92);
  }

  return (
    <div className={`${font.className} min-h-screen bg-slate-50 p-4`}>
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-slate-800">🎁 ทำภาพขอบคุณผู้บริจาค</h1>

          <input type="password" className={input} placeholder="รหัสครู (ใช้ตอนตรวจสลิป)" value={pin} onChange={e => setPin(e.target.value)} />
          <input className={input} placeholder="ชื่อที่ต้องการใส่ในภาพ *" value={name} onChange={e => setName(e.target.value)} />
          <input className={input} placeholder="ชั้นของนักเรียน เช่น ม.2/3" value={room} onChange={e => setRoom(e.target.value)} />

          <div className="grid grid-cols-3 gap-2">
            {([["slip", "เงินโอน"], ["cash", "เงินสด"], ["item", "สิ่งของ"]] as const).map(([k, label]) => (
              <button key={k} onClick={() => setKind(k)}
                className={`rounded-2xl py-3 font-bold ${kind === k ? "bg-indigo-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>
                {label}
              </button>
            ))}
          </div>

          {kind === "slip" && (
            <div className="space-y-2">
              <label className="block font-bold text-slate-700">แนบสลิป</label>
              <input type="file" accept="image/*" disabled={busy || !pin}
                onChange={e => { onSlip(e.target.files?.[0]); e.target.value = ""; }} />
              {!pin && <p className="text-sm text-amber-600">กรอกรหัสครูก่อนแนบสลิป</p>}
              {slipMsg && <p className="rounded-2xl bg-yellow-50 p-3 text-sm font-bold text-slate-700">{slipMsg}</p>}
              {slip && (
                <div className="rounded-2xl bg-green-50 p-3 text-sm text-green-800">
                  <p className="font-bold">✅ ตรวจสอบแล้ว {baht(slip.amount)} บาท</p>
                  <p>ผู้โอน: {slip.sender} → ผู้รับ: {slip.receiver}</p>
                  <p>{slip.date} {slip.time} · อ้างอิง {slip.transRef}</p>
                </div>
              )}
            </div>
          )}
          {kind === "cash" && <input className={input} type="number" min="0" placeholder="จำนวนเงิน (บาท) *" value={cash} onChange={e => setCash(e.target.value)} />}
          {kind === "item" && <input className={input} placeholder="สิ่งของ เช่น น้ำดื่ม 10 แพ็ก *" value={item} onChange={e => setItem(e.target.value)} />}

          <div className="space-y-2">
            <label className="block font-bold text-slate-700">รูปที่จะใส่ในเทมเพลต</label>
            <input type="file" accept="image/*"
              onChange={async e => { const f = e.target.files?.[0]; if (f) setPhoto(await createImageBitmap(f)); }} />
            {photo && (
              <label className="block text-sm text-slate-500">
                เลื่อนตำแหน่งรูป
                <input type="range" min="0" max="1" step="0.01" className="w-full" value={focus} onChange={e => setFocus(Number(e.target.value))} />
              </label>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <canvas ref={canvasRef} className="w-full rounded-2xl bg-white shadow" />
          <div className="grid grid-cols-2 gap-3">
            <button disabled={!ready} onClick={() => download("png")} className="rounded-2xl bg-green-600 py-4 font-bold text-white disabled:opacity-40">บันทึก PNG</button>
            <button disabled={!ready} onClick={() => download("jpeg")} className="rounded-2xl bg-sky-600 py-4 font-bold text-white disabled:opacity-40">บันทึก JPG</button>
          </div>
        </div>
      </div>
    </div>
  );
}