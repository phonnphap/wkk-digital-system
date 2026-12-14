"use client";
// วางทับ app/(app)/assets/print/page.tsx
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import Barcode from "react-barcode";
import { supabase, ASSET_SELECT, SCHOOL, assetUrl, type Asset } from "@/lib/assets";

// Code128 รองรับเฉพาะ ASCII → แปลง "ขข" เป็น "KK" เฉพาะแท่งบาร์โค้ด (ตัวหนังสือบนสติกเกอร์ยังเป็น ขข)
const barValue = (c: string) => c.replace("ขข", "KK");

// [คอลัมน์, แถว] บน A4 แนวตั้ง ขอบ 8 มม. → พื้นที่ใช้งาน 194 × 281 มม.
const LAYOUTS: Record<string, [number, number]> = {
  "3×7 (21 ดวง/แผ่น)": [3, 7],
  "2×5 (10 ดวง/แผ่น ใหญ่)": [2, 5],
  "4×9 (36 ดวง/แผ่น เล็ก)": [4, 9],
};
const W = 194, H = 281;

function PrintInner() {
  const sp = useSearchParams();
  const [items, setItems] = useState<Asset[]>([]);
  const [mode, setMode] = useState<"qr" | "both">("both");
  const [layout, setLayout] = useState("3×7 (21 ดวง/แผ่น)");
  const [show, setShow] = useState<"all" | "no" | "yes">("all");
  const [skip, setSkip] = useState(1);
  const [cut, setCut] = useState(true);

  useEffect(() => {
    const ids = sp.get("ids")?.split(",").filter(Boolean); const loc = sp.get("location");
    let q = supabase.from("assets").select(ASSET_SELECT).order("asset_code");
    if (ids?.length) q = q.in("id", ids); else if (loc) q = q.eq("location_id", Number(loc)); else return;
    q.then(({ data }: { data: Asset[] | null }) => setItems(data ?? []));
  }, [sp]);

  const shown = useMemo(() => items.filter((a) => show === "all" || (show === "no" ? !a.sticker_attached : !!a.sticker_attached)), [items, show]);

  async function markAttached() {
    const ids = shown.map((i) => i.id);
    const { error } = await supabase.rpc("mark_stickers", { p_ids: ids, p_val: true });
    if (error) return alert(error.message);
    const set = new Set(ids);
    setItems((p) => p.map((i) => (set.has(i.id) ? { ...i, sticker_attached: true } : i)));
    alert(`บันทึกแล้วว่าติดสติกเกอร์ ${ids.length} ดวง ✅`);
  }

  const [cols, rows] = LAYOUTS[layout]; const per = cols * rows;
  const cw = W / cols, ch = H / rows;
  const s = Math.min(cw / 64, ch / 38); // สเกลเทียบกับสติกเกอร์มาตรฐาน 64×38 มม.
  const cells: (Asset | null)[] = [...Array(Math.max(0, Math.min(skip - 1, per - 1))).fill(null), ...shown];
  const pages: (Asset | null)[][] = [];
  for (let i = 0; i < cells.length; i += per) pages.push(cells.slice(i, i + per));
  const qr = (mode === "both" ? 17 : 22) * s;

  return (
    <div className="p-4">
      <style>{`
        @media screen { .sheet { zoom: .55; margin: 0 auto 12px; background: #fff; box-shadow: 0 0 0 1px #cbd5e1; } }
        @media print {
          @page { size: A4 portrait; margin: 8mm; }
          body * { visibility: hidden !important; }
          #sticker-sheets, #sticker-sheets * { visibility: visible !important; }
          #sticker-sheets { position: absolute; left: 0; top: 0; }
          .no-print { display: none !important; }
          .sheet { break-after: page; }
          .sheet:last-child { break-after: auto; }
        }
        .sheet { width: ${W}mm; height: ${H}mm; display: grid; overflow: hidden; }
      `}</style>

      <div className="no-print mb-4 flex flex-wrap items-center gap-3 text-sm">
        <h1 className="text-lg font-bold text-slate-800">พิมพ์สติกเกอร์ ({shown.length}/{items.length} ชิ้น · {pages.length} แผ่น)</h1>
        <select className="rounded-xl border border-slate-200 px-3 py-2" value={show} onChange={(e) => setShow(e.target.value as "all" | "no" | "yes")}>
          <option value="all">ทั้งหมดที่เลือก</option><option value="no">เฉพาะยังไม่ติด</option><option value="yes">เฉพาะติดแล้ว</option>
        </select>
        <select className="rounded-xl border border-slate-200 px-3 py-2" value={layout} onChange={(e) => setLayout(e.target.value)}>
          {Object.keys(LAYOUTS).map((l) => <option key={l}>{l}</option>)}
        </select>
        <select className="rounded-xl border border-slate-200 px-3 py-2" value={mode} onChange={(e) => setMode(e.target.value as "qr" | "both")}>
          <option value="both">QR + บาร์โค้ด</option><option value="qr">QR อย่างเดียว</option>
        </select>
        <label className="font-bold text-slate-600">เริ่มช่องที่ <input type="number" min={1} max={per} value={skip} onChange={(e) => setSkip(Math.max(1, Number(e.target.value) || 1))} className="ml-1 w-16 rounded-lg border border-slate-300 px-2 py-1 font-normal" /></label>
        <label className="flex items-center gap-1 font-bold text-slate-600"><input type="checkbox" checked={cut} onChange={(e) => setCut(e.target.checked)} />เส้นตัด</label>
        <button onClick={() => window.print()} disabled={!shown.length} className="rounded-xl bg-blue-600 px-4 py-2 font-bold text-white disabled:opacity-50">🖨️ พิมพ์</button>
        <button onClick={markAttached} disabled={!shown.length} className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 font-bold text-emerald-700 disabled:opacity-50">✅ ติดสติกเกอร์แล้ว ({shown.length})</button>
        <p className="w-full text-xs text-slate-500">ตั้งค่าพิมพ์: A4 แนวตั้ง, มาตราส่วน 100%, ขอบกระดาษ “ค่าเริ่มต้น/ไม่มี” · ใช้แผ่นที่ใช้ไปแล้วบางดวง ให้ใส่ช่องเริ่มต้นที่ยังว่าง</p>
      </div>

      <div id="sticker-sheets">
        {pages.map((pg, pi) => (
          <div key={pi} className="sheet" style={{ gridTemplateColumns: `repeat(${cols}, ${cw}mm)`, gridTemplateRows: `repeat(${rows}, ${ch}mm)` }}>
            {Array.from({ length: per }).map((_, k) => {
              const a = pg[k];
              const bw = a ? Math.max(0.5, Math.min(1.6, ((cw - 4 * s) * 3.78) / (11 * (barValue(a.asset_code).length + 2) + 13))) : 1;
              return (
                <div key={k} style={{ boxSizing: "border-box", padding: `${2 * s}mm`, overflow: "hidden", display: "flex", flexDirection: "column", color: "#000", border: cut ? "0.2mm dashed #94a3b8" : "none" }}>
                  {a && <>
                    <div style={{ textAlign: "center", fontSize: `${8 * s}pt`, fontWeight: 700, lineHeight: 1 }}>{SCHOOL}</div>
                    <div style={{ display: "flex", flex: 1, minHeight: 0, alignItems: "center", gap: `${2 * s}mm`, marginTop: `${1 * s}mm` }}>
                      <QRCodeSVG value={assetUrl(a.id)} level="M" size={100} style={{ width: `${qr}mm`, height: `${qr}mm`, flexShrink: 0 }} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        {/* ชื่อ: ขึ้นบรรทัดใหม่ได้ 3 บรรทัด ไม่ตัดด้วย … */}
                        <div style={{ fontSize: `${(a.name.length > 40 ? 7.5 : 9) * s}pt`, fontWeight: 700, lineHeight: 1.2, wordBreak: "break-word", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{a.name}</div>
                        <div style={{ fontFamily: "monospace", fontSize: `${10 * s}pt`, fontWeight: 900, lineHeight: 1.2, whiteSpace: "nowrap" }}>{a.asset_code}</div>
                        <div style={{ fontSize: `${7 * s}pt`, color: "#475569", lineHeight: 1.2 }}>{a.asset_locations?.name}</div>
                      </div>
                    </div>
                    {mode === "both" && (
                      <div style={{ marginTop: `${1 * s}mm`, height: `${7 * s}mm`, overflow: "hidden", display: "flex", justifyContent: "center" }}>
                        <Barcode value={barValue(a.asset_code)} height={Math.round(26 * s)} width={bw} margin={0} displayValue={false} />
                      </div>
                    )}
                  </>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
export default function PrintPage() { return <Suspense><PrintInner /></Suspense>; }