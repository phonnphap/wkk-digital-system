// path: app/donations/page.tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mitr } from "next/font/google";
import jsQR from "jsqr";
import { call } from "@/lib/donations/client";
import { drawCard, Frame } from "@/lib/donations/card";
import { bangkokDay, buildExcel } from "@/lib/donations/excel";
import { baht, Donation, giftLine, Kind, Me, MIN_AMOUNT, normalizeName, SUFFIX } from "@/lib/donations/shared";

const font = Mitr({ subsets: ["thai", "latin"], weight: ["400", "600"] });
const TEMPLATE_SRC = "/templates/donation.png"; // ⚙️ เปลี่ยนให้ตรงชื่อไฟล์พื้นเปล่าในโฟลเดอร์
const input = "w-full rounded-2xl border-2 border-slate-200 bg-white px-4 py-3";
const chip = "rounded-xl px-3 py-1.5 text-sm font-semibold ring-1 ring-slate-200 disabled:opacity-40";
const MAX_POST = 10;

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function toJpeg(src: Blob, max: number): Promise<Blob> {
  const bmp = await createImageBitmap(src);
  const r = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error("ย่อรูปไม่สำเร็จ"))), "image/jpeg", 0.9));
}

/** อ่าน QR บนสลิปในเครื่อง (ฟรี) */
async function readQr(file: Blob) {
  const bmp = await createImageBitmap(file);
  const c = document.createElement("canvas");
  const g = c.getContext("2d", { willReadFrequently: true })!;
  for (const max of [1600, 1000, 2400]) {
    const r = Math.min(1, max / Math.max(bmp.width, bmp.height));
    c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    const found = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    if (found?.data) return found.data;
  }
  return "";
}

export default function DonationPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [items, setItems] = useState<Donation[]>([]);
  const [students, setStudents] = useState<{ room: string; full_name: string }[]>([]);
  const [caption, setCaption] = useState("");
  const [loadError, setLoadError] = useState("");

  const [editing, setEditing] = useState<Donation | null>(null);
  const [room, setRoom] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Kind>("transfer");
  const [amount, setAmount] = useState("");
  const [gift, setGift] = useState("");
  const [slip, setSlip] = useState<{ file: File; qr: string } | null>(null);
  const [photoFile, setPhotoFile] = useState<Blob | null>(null);
  const [photoIsNew, setPhotoIsNew] = useState(false);
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [zoom, setZoom] = useState(1);
  const [frame, setFrame] = useState<Frame>("auto");
  const [frameW, setFrameW] = useState(1);
  const [frameH, setFrameH] = useState(1);
  const [nameScale, setNameScale] = useState(1);
  const [twoLines, setTwoLines] = useState(false);
  const [moveX, setMoveX] = useState(0);
  const [moveY, setMoveY] = useState(0);

  const [template, setTemplate] = useState<HTMLImageElement | null>(null);
  const [fontReady, setFontReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [search, setSearch] = useState("");
  const [onlyUnposted, setOnlyUnposted] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [fileKey, setFileKey] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const captionDirty = useRef(false);

  const load = useCallback(async () => {
    try {
      const j = await (await call("/api/donations")).json();
      if (!j.ok) return setLoadError(j.error);
      setLoadError(""); setMe(j.me); setItems(j.items); setStudents(j.students);
      if (!captionDirty.current) setCaption(j.caption);
      setRoom(r => r || (j.me.rooms.includes(j.me.homeroom) ? j.me.homeroom : j.me.rooms[0] ?? ""));
    } catch { setLoadError("โหลดข้อมูลไม่สำเร็จ"); }
  }, []);

  useEffect(() => {
    load();
    const img = new Image();
    img.onload = () => setTemplate(img);
    img.onerror = () => setMsg(`❌ ไม่พบไฟล์เทมเพลต ${TEMPLATE_SRC}`);
    img.src = TEMPLATE_SRC;
    document.fonts.load(`600 40px ${font.style.fontFamily}`, "กขค ชั้น บาท 123").finally(() => setFontReady(true));
  }, [load]);

  const money = kind !== "gift";
  const amountNum = Number(amount);
  const tooLow = money && amount !== "" && !(amountNum >= MIN_AMOUNT);
  const ready = !!(
    template && fontReady && room && name.trim() &&
    (money ? amountNum >= MIN_AMOUNT : gift.trim()) &&
    (kind !== "transfer" || slip || editing?.has_slip)
  );

  useEffect(() => {
    if (!canvasRef.current || !template) return;
    drawCard(canvasRef.current, {
      template, photo, frame, frameW, frameH, zoom, moveX, moveY, nameScale, twoLines,
      name: normalizeName(name),
      detail: giftLine(kind, amountNum || null, gift.trim()),
      font: font.style.fontFamily,
    });
  }, [template, photo, frame, frameW, frameH, zoom, moveX, moveY, nameScale, twoLines, name, kind, amountNum, gift, fontReady]);

  async function pickPhoto(file: Blob, isNew: boolean) {
    const small = await toJpeg(file, 1600);
    setPhotoFile(small); setPhotoIsNew(isNew); setPhoto(await createImageBitmap(small));
    setZoom(1); setMoveX(0); setMoveY(0);
  }

  async function pickSlip(file?: File) {
    setSlip(null);
    if (!file) return;
    setMsg("⏳ กำลังอ่าน QR บนสลิป...");
    const qr = await readQr(file).catch(() => "");
    if (!qr) return setMsg("❌ อ่าน QR บนสลิปไม่ได้ กรุณาใช้ภาพสลิปที่บันทึกจากแอปธนาคารโดยตรง");
    setSlip({ file, qr }); setMsg("✅ อ่าน QR ได้ กรุณากรอกยอดเงินตามสลิป (การเงินจะตรวจเงินเข้าอีกครั้ง)");
  }

  function reset() {
    setEditing(null); setName(""); setAmount(""); setGift(""); setSlip(null); setKind("transfer");
    setPhoto(null); setPhotoFile(null); setPhotoIsNew(false); setFileKey(k => k + 1);
  }

  async function startEdit(d: Donation) {
    reset();
    setEditing(d); setRoom(d.room); setName(d.display_name); setKind(d.kind);
    setAmount(d.amount ? String(d.amount) : ""); setGift(d.gift ?? "");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (d.has_photo) {
      setBusy(true); // กันกดบันทึกก่อนรูปเดิมโหลดเสร็จ
      const r = await call(`/api/donations/action?id=${d.id}&file=photo`);
      if (r.ok) await pickPhoto(await r.blob(), false);
      else setMsg("⚠️ โหลดรูปเดิมไม่ได้ กรุณาแนบใหม่");
      setBusy(false);
    }
  }

  async function save(confirmDuplicate = false): Promise<void> {
    if (!ready || !canvasRef.current) return;
    setBusy(true); setMsg("⏳ กำลังบันทึกและอัปโหลด...");
    try {
      const png = await new Promise<Blob>((ok, no) => canvasRef.current!.toBlob(b => (b ? ok(b) : no()), "image/png"));
      const fd = new FormData();
      fd.append("data", JSON.stringify({
        name, room, kind, amount: amountNum, gift, slipQr: slip?.qr,
        replaceId: editing?.id, keepPhoto: !!photoFile && !photoIsNew, confirmDuplicate,
      }));
      fd.append("image", png, "card.png");
      if (photoFile && photoIsNew) fd.append("photo", photoFile, "photo.jpg");
      if (kind === "transfer" && slip) fd.append("slip", await toJpeg(slip.file, 1200), "slip.jpg");
      const j = await (await call("/api/donations", { method: "POST", body: fd })).json();
      if (j.duplicate) {
        if (window.confirm(`${j.error}\n\nยืนยันที่จะบันทึกเพิ่มเป็นรายการใหม่อีกไหม?`)) return save(true);
        setMsg("ยกเลิกการบันทึก");
      } else if (!j.ok) setMsg("❌ " + j.error);
      else {
        reset(); await load();
        setMsg(`✅ บันทึกแล้ว: ${j.fileName} ${j.warning ?? ""}`);
      }
    } catch { setMsg("❌ บันทึกไม่สำเร็จ กรุณาตรวจตารางก่อนกดบันทึกซ้ำ"); }
    setBusy(false);
  }

  async function act(body: object, done?: string) {
    setBusy(true);
    try {
      const j = await (await call("/api/donations/action", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      })).json();
      if (!j.ok) setMsg("❌ " + j.error);
      else { await load(); if (done) setMsg(done); }
      setBusy(false);
      return j;
    } catch { setMsg("❌ ทำรายการไม่สำเร็จ"); setBusy(false); return { ok: false }; }
  }

  async function openFile(d: Donation, file: "image" | "slip") {
    const r = await call(`/api/donations/action?id=${d.id}&file=${file}`);
    if (!r.ok) return setMsg("❌ เปิดไฟล์ไม่ได้");
    saveBlob(await r.blob(), file === "image" ? d.file_name : `สลิป_${d.file_name.replace(".png", ".jpg")}`);
  }

  async function downloadMany(list: Donation[]) {
    setBusy(true);
    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      const failed: string[] = [];
      for (let i = 0; i < list.length; i += 4) {
        setMsg(`⏳ กำลังดาวน์โหลด ${Math.min(i + 4, list.length)}/${list.length}`);
        await Promise.all(list.slice(i, i + 4).map(async d => {
          const name = `${bangkokDay(d.created_at)}_${d.file_name}`; // ใส่วันที่ กันชื่อชนกัน
          const r = await call(`/api/donations/action?id=${d.id}&file=image`).catch(() => null);
          if (r?.ok) zip.file(name, await r.blob()); else failed.push(name);
        }));
      }
      if (failed.length < list.length) saveBlob(await zip.generateAsync({ type: "blob" }), "ภาพขอบคุณวันเด็ก.zip");
      setMsg(failed.length ? `⚠️ ดาวน์โหลดไม่ได้: ${failed.join(", ")}` : `✅ ดาวน์โหลดแล้ว ${list.length} รูป`);
    } catch { setMsg("❌ ดาวน์โหลดไม่สำเร็จ"); }
    setBusy(false);
  }

  async function postToPage(list: Donation[]) {
    if (captionDirty.current) return setMsg("⚠️ ข้อความโพสต์ยังไม่ได้บันทึก กรุณาบันทึกหรือรีเฟรชก่อน");
    const unpaid = list.filter(d => d.kind !== "gift" && !d.money_confirmed_at).length;
    if (!window.confirm(
      `โพสต์ ${list.length} รูปลงเพจเป็น 1 โพสต์ เผยแพร่สาธารณะทันที\n` +
      list.map(d => `• ${d.display_name}`).join("\n") +
      (unpaid ? `\n\n⚠️ มี ${unpaid} รายการที่ยังไม่ยืนยันเงิน` : "") +
      `\n\nข้อความ:\n${caption}`)) return;
    setBusy(true); setMsg("⏳ กำลังโพสต์ลงเพจ...");
    try {
      const j = await (await call("/api/donations/facebook", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: list.map(d => d.id) }),
      })).json();
      if (j.ok) { setSelected(new Set()); setMsg(`✅ โพสต์ลงเพจแล้ว ${j.warning}`); }
      else setMsg("❌ " + j.error);
    } catch { setMsg("❌ ไม่ทราบผลการโพสต์ กรุณาตรวจในเพจก่อนกดซ้ำ"); }
    await load();
    setBusy(false);
  }

  if (!me) return (
    <div className="p-8 text-center text-slate-500">
      <p>{loadError || "กำลังโหลด..."}</p>
      {loadError === "กรุณาเข้าสู่ระบบ" && <a className="mt-3 inline-block underline" href="/login?next=/donations">ไปหน้าเข้าสู่ระบบ</a>}
    </div>
  );

  const shown = items.filter(d =>
    (!onlyUnposted || !d.posted_at) &&
    `${d.display_name} ${d.room} ${d.file_name} ${d.created_by_name}`.includes(search.trim()));
  const picked = shown.filter(d => selected.has(d.id)); // ทำเฉพาะรายการที่มองเห็นและติ๊กไว้
  const allPicked = shown.length > 0 && picked.length === shown.length;
  const toggle = (id: string) => setSelected(s => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const totalMoney = items.reduce((s, d) => s + Number(d.amount ?? 0), 0);

  return (
    <div className={`${font.className} min-h-screen bg-slate-50 p-4 text-slate-800`}>
      <div className="mx-auto max-w-6xl space-y-6">
        <h1 className="text-2xl font-semibold">🎁 ภาพขอบคุณวันเด็ก <span className="text-sm text-slate-400">{me.name}</span></h1>
        {msg && <p className="sticky top-2 z-10 rounded-2xl bg-yellow-100 p-3 font-semibold">{msg}</p>}
        {!me.rooms.length && <p className="rounded-2xl bg-rose-100 p-3">ไม่พบห้องประจำชั้นของบัญชีนี้ในระบบ กรุณาแจ้งแอดมิน</p>}

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            {editing && <p className="rounded-2xl bg-indigo-100 p-3">กำลังแก้ไข {editing.file_name} (ไฟล์เก่าจะถูกแทนที่) <button className="underline" onClick={reset}>ยกเลิก</button></p>}

            <select className={input} value={room} onChange={e => setRoom(e.target.value)}>
              {me.rooms.map(r => <option key={r}>{r}</option>)}
            </select>
            <select className={input} value="" onChange={e => setName(e.target.value)}>
              <option value="">เลือกชื่อนักเรียนในชั้น {room}</option>
              {students.filter(s => s.room === room).map(s => {
                const full = s.full_name.includes(SUFFIX) ? s.full_name : `${s.full_name} ${SUFFIX}`;
                return <option key={s.full_name} value={full}>{full}</option>;
              })}
            </select>
            <input className={input} placeholder="ชื่อที่จะแสดงในภาพ (แก้ เพิ่ม ลบคำได้) *" value={name}
              onChange={e => setName(e.target.value)} onBlur={() => setName(n => normalizeName(n))} />

            <div className="grid grid-cols-3 gap-2">
              {([["transfer", "เงินโอน"], ["cash", "เงินสด"], ["gift", "ของขวัญ"]] as const).map(([k, label]) => (
                <button key={k} onClick={() => setKind(k)}
                  className={`rounded-2xl py-3 font-semibold ${kind === k ? "bg-indigo-600 text-white" : "bg-white ring-1 ring-slate-200"}`}>{label}</button>
              ))}
            </div>

            {kind === "transfer" && (
              <label className="block">แนบสลิป {editing?.has_slip && "(ไม่แนบ = ใช้ใบเดิม)"}
                <input key={`slip${fileKey}`} type="file" accept="image/*" className="mt-1 block" onChange={e => pickSlip(e.target.files?.[0])} />
              </label>
            )}
            {money ? (
              <>
                <input className={input} type="number" inputMode="decimal" placeholder={`จำนวนเงิน (ขั้นต่ำ ${MIN_AMOUNT} บาท) *`} value={amount} onChange={e => setAmount(e.target.value)} />
                {tooLow && <p className="font-semibold text-rose-600">จำนวนเงินไม่ถึง {MIN_AMOUNT} บาท บันทึกไม่ได้</p>}
              </>
            ) : (
              <input className={input} placeholder="ข้อความของขวัญ เช่น เป็นตุ๊กตา จำนวน 5 ตัว *" value={gift} onChange={e => setGift(e.target.value)} />
            )}

            <label className="block">รูปถ่าย (แนวตั้งหรือแนวนอนก็ได้)
              <input key={`photo${fileKey}`} type="file" accept="image/*" className="mt-1 block"
                onChange={e => { const f = e.target.files?.[0]; if (f) pickPhoto(f, true).catch(() => setMsg("❌ เปิดรูปไม่ได้ ใช้ไฟล์ JPG หรือ PNG")); }} />
            </label>
          </div>

          <div className="space-y-3">
            <canvas ref={canvasRef} className="w-full rounded-2xl bg-white shadow" />
            <div className="space-y-1 text-sm">
              <label className="flex items-center gap-3"><span className="w-28">ขนาดชื่อ</span>
                <input type="range" className="flex-1" min="0.6" max="2" step="0.02" value={nameScale} onChange={e => setNameScale(Number(e.target.value))} />
                <button className={chip} onClick={() => setNameScale(2)}>ชิดขอบ</button></label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={twoLines} onChange={e => setTwoLines(e.target.checked)} /> แบ่งชื่อเป็น 2 บรรทัด</label>
            </div>
            {photo && (
              <div className="space-y-1 text-sm">
                <div className="flex items-center gap-2"><span className="w-28">กรอบรูป</span>
                  {([["auto", "อัตโนมัติ"], ["landscape", "แนวนอน"], ["portrait", "แนวตั้ง"]] as const).map(([k, label]) => (
                    <button key={k} className={`${chip} ${frame === k ? "bg-indigo-600 text-white" : ""}`} onClick={() => { setFrame(k); setFrameW(1); setFrameH(1); setZoom(1); setMoveX(0); setMoveY(0); }}>{label}</button>
                  ))}
                </div>
                {([["กว้างกรอบ", frameW, setFrameW, 0.5, 1.1], ["สูงกรอบ", frameH, setFrameH, 0.5, 1.3], ["ย่อ / ขยายรูป", zoom, setZoom, 0.5, 3], ["เลื่อนซ้าย-ขวา", moveX, setMoveX, -1, 1], ["เลื่อนขึ้น-ลง", moveY, setMoveY, -1, 1]] as const).map(([label, v, set, min, max]) => (
                  <label key={label} className="flex items-center gap-3"><span className="w-28">{label}</span>
                    <input type="range" className="flex-1" min={min} max={max} step="0.01" value={v} onChange={e => set(Number(e.target.value))} /></label>
                ))}
                <button className={chip} onClick={() => { setFrameW(1); setFrameH(1); setZoom(1); setMoveX(0); setMoveY(0); }}>คืนค่ากรอบ/รูป</button>
              </div>
            )}
            <button disabled={!ready || busy} onClick={() => save()} className="w-full rounded-2xl bg-green-600 py-4 text-lg font-semibold text-white disabled:opacity-40">
              {busy ? "⏳ กำลังทำงาน..." : editing ? "💾 บันทึกการแก้ไข" : "💾 บันทึกและอัปโหลด"}
            </button>
          </div>
        </div>

        {me.manager && (
          <section className="space-y-2 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <h2 className="font-semibold">📝 ข้อความสำหรับโพสต์เพจ</h2>
            <textarea className={input} rows={5} value={caption} readOnly={!me.canEditCaption}
              onChange={e => { captionDirty.current = true; setCaption(e.target.value); }} />
            <div className="flex gap-2">
              <button className={chip} onClick={() => navigator.clipboard.writeText(caption).then(() => setMsg("📋 คัดลอกข้อความแล้ว"))}>📋 คัดลอก</button>
              {me.canEditCaption && <button className={chip} onClick={async () => {
                if ((await act({ action: "caption", text: caption }, "✅ บันทึกข้อความแล้ว")).ok) captionDirty.current = false;
              }}>บันทึกข้อความ</button>}
            </div>
          </section>
        )}

        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-semibold">รายการทั้งหมด ({items.length}) · เงินรวม {baht(totalMoney)} บาท</h2>
            <input className="rounded-xl border px-3 py-2" placeholder="ค้นหาชื่อ ชั้น ไฟล์ ครู" value={search} onChange={e => setSearch(e.target.value)} />
            <label className="text-sm"><input type="checkbox" checked={onlyUnposted} onChange={e => setOnlyUnposted(e.target.checked)} /> เฉพาะที่ยังไม่โพสต์</label>
            <button className={chip} onClick={load}>รีเฟรช</button>
            {me.manager && <button className={chip} disabled={!items.length} onClick={() =>
              buildExcel(items).then(b => saveBlob(b, `สรุปยอดวันเด็ก_${bangkokDay(new Date().toISOString())}.xlsx`)).catch(() => setMsg("❌ สร้าง Excel ไม่สำเร็จ"))
            }>📊 ส่งออก Excel</button>}
          </div>
          {picked.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-indigo-50 p-3">
              <b>เลือกแล้ว {picked.length} รายการ</b>
              <button className={chip} disabled={busy} onClick={() => downloadMany(picked)}>⬇️ ดาวน์โหลดรูป (.zip)</button>
              {me.manager && <button className={chip} disabled={busy || picked.every(d => d.posted_at)} onClick={() => {
                const ids = picked.filter(d => !d.posted_at).map(d => d.id);
                if (window.confirm(`ทำเครื่องหมาย "โพสต์แล้ว" ${ids.length} รายการ?`)) act({ action: "posted", ids, value: true }, "✅ บันทึกสถานะแล้ว");
              }}>✅ โพสต์แล้ว</button>}
              {me.manager && <button className={`${chip} bg-blue-600 text-white`} disabled={busy || picked.length > MAX_POST || picked.some(d => d.posted_at)}
                onClick={() => postToPage(picked)}>📣 โพสต์ลงเพจ</button>}
              {me.manager && (picked.length > MAX_POST || picked.some(d => d.posted_at)) &&
                <span className="text-sm text-slate-500">โพสต์ลงเพจได้ครั้งละไม่เกิน {MAX_POST} รายการที่ยังไม่โพสต์</span>}
              <button className="text-sm underline" onClick={() => setSelected(new Set())}>ยกเลิกการเลือก</button>
            </div>
          )}
          <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-200">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-slate-100 text-left">
                <tr><th className="p-3"><input type="checkbox" aria-label="เลือกทั้งหมด" checked={allPicked} onChange={() => setSelected(allPicked ? new Set() : new Set(shown.map(d => d.id)))} /></th>{["ไฟล์ใน OneDrive", "ชื่อในภาพ", "ชั้น", "รายการ", "ครูผู้บันทึก", "สถานะ", "จัดการ"].map(h => <th key={h} className="p-3">{h}</th>)}</tr>
              </thead>
              <tbody>
                {shown.map(d => {
                  const canEdit = me.manager || d.created_by === me.email;
                  const day = new Date(d.created_at).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
                  return (
                    <tr key={d.id} className={`border-t align-top ${d.posted_at ? "bg-green-50" : ""}`}>
                      <td className="p-3"><input type="checkbox" aria-label={`เลือก ${d.file_name}`} checked={selected.has(d.id)} onChange={() => toggle(d.id)} /></td>
                      <td className="p-3"><button className="text-indigo-600 underline" onClick={() => openFile(d, "image")}>{d.file_name}</button><div className="text-xs text-slate-400">{day}</div></td>
                      <td className="p-3">{d.display_name}</td>
                      <td className="p-3">{d.room}</td>
                      <td className="p-3">{d.kind === "gift" ? d.gift : `${d.kind === "cash" ? "เงินสด" : "โอน"} ${baht(Number(d.amount))}`}</td>
                      <td className="p-3">{d.created_by_name}</td>
                      <td className="p-3">
                        <div>{d.posted_at ? "✅ โพสต์แล้ว" : "ยังไม่โพสต์"}</div>
                        {d.fb_post_id && <a className="text-blue-600 underline" target="_blank" rel="noreferrer" href={`https://www.facebook.com/${d.fb_post_id}`}>ดูโพสต์</a>}
                        {d.kind !== "gift" && <div>{d.money_confirmed_at ? "💰 เงินครบ" : "⏳ รอตรวจเงิน"}</div>}
                      </td>
                      <td className="space-x-1 space-y-1 p-3">
                        {me.manager && <button disabled={busy} className={chip} onClick={() => {
                          if (d.fb_post_id && !window.confirm("รายการนี้โพสต์ลงเพจแล้ว การยกเลิกสถานะไม่ได้ลบโพสต์ และอาจทำให้โพสต์ซ้ำ ยืนยันไหม?")) return;
                          act({ action: "posted", id: d.id, value: !d.posted_at });
                        }}>{d.posted_at ? "ยกเลิกโพสต์แล้ว" : "โพสต์แล้ว"}</button>}
                        {me.manager && d.kind !== "gift" && <button disabled={busy} className={chip} onClick={() => act({ action: "money", id: d.id, value: !d.money_confirmed_at })}>{d.money_confirmed_at ? "ยกเลิกเงินครบ" : "ยืนยันเงิน"}</button>}
                        {d.has_slip && canEdit && <button className={chip} onClick={() => openFile(d, "slip")}>สลิป</button>}
                        {canEdit && <button disabled={busy} className={chip} onClick={() => startEdit(d)}>แก้ไข</button>}
                        {canEdit && <button disabled={busy} className={`${chip} text-rose-600`} onClick={() => {
                          if (window.confirm(`ลบ ${d.display_name} และไฟล์ ${d.file_name}?${d.posted_at ? "\n⚠️ โพสต์ในเพจจะไม่ถูกลบ ต้องลบเอง" : ""}`)) act({ action: "delete", id: d.id }, "🗑️ ลบแล้ว");
                        }}>ลบ</button>}
                      </td>
                    </tr>
                  );
                })}
                {!shown.length && <tr><td colSpan={8} className="p-6 text-center text-slate-400">ยังไม่มีรายการ</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
