// path: lib/donations/card.ts — วาดภาพขอบคุณลง canvas
// ค่าตำแหน่งอ้างอิงภาพ 1000x1000 (ปรับตรงนี้ได้)
export const BOX = { x: 150, y: 372, w: 700, h: 312, radius: 44 }; // กรอบรูป: รูปจะไม่ล้นออกจากกรอบนี้
const NAME  = { y: 728, size: 46, color: "#2878dc" };
const LINE2 = { y: 788, size: 36, color: "#ee3f94" };
const LINE3 = { y: 840, size: 36, color: "#ee3f94" };
const MAX_TEXT = 640;
const NAME_MAX = 940; // บรรทัดชื่อกว้างได้เกือบสุดขอบเมฆ เหลือที่ว่างข้างละ ~30px
export const HEADLINE = "ร่วมสนับสนุนของขวัญวันเด็ก";

export type CardInput = {
  template: CanvasImageSource & { width: number; height: number };
  photo: ImageBitmap | null;
  zoom: number;   // 1 = เห็นครบทั้งรูป พอดีกรอบ
  moveX: number;  // -1..1
  moveY: number;  // -1..1
  name: string;
  nameScale: number;  // คูณขนาดตัวอักษรชื่อ (ไม่ล้นขอบ NAME_MAX)
  twoLines: boolean;
  detail: string;
  font: string;
};

export function drawCard(canvas: HTMLCanvasElement, c: CardInput) {
  const W = Math.min(c.template.width, 1200);
  const H = Math.round((W * c.template.height) / c.template.width);
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d")!;
  g.drawImage(c.template, 0, 0, W, H);
  g.scale(W / 1000, W / 1000);

  const stroke = (text: string, x: number, y: number, color: string) => {
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.strokeStyle = "#ffffff"; g.lineWidth = 8; g.strokeText(text, x, y);
    g.fillStyle = color; g.fillText(text, x, y);
  };
  const write = (text: string, o: { y: number; size: number; color: string }) => {
    if (!text) return;
    let size = o.size;
    const set = () => { g.font = `600 ${size}px ${c.font}`; };
    set();
    while (g.measureText(text).width > MAX_TEXT && size > 14) { size -= 1; set(); }
    stroke(text, 500, o.y, o.color);
  };

  // ชื่อ 2 บรรทัด: ตัดก่อนคำว่า "และ..." (เช่น และครอบครัว) ถ้าไม่มีให้ตัดที่ช่องว่างใกล้กึ่งกลาง
  const name = c.name.trim();
  let lines = [name];
  if (c.twoLines) {
    const tail = name.lastIndexOf(" และ");
    const cuts = [...name.matchAll(/ /g)].map(m => m.index!);
    if (tail > 0) {
      lines = [name.slice(0, tail), name.slice(tail + 1)]; // "...นามสกุล" / "และครอบครัว"
    } else if (cuts.length) {
      const cut = cuts.reduce((b, i) => (Math.abs(i - name.length / 2) < Math.abs(b - name.length / 2) ? i : b));
      lines = [name.slice(0, cut), name.slice(cut + 1)];
    }
  }
  const two = lines.length === 2;
  let size = Math.min(NAME.size * c.nameScale, two ? 64 : 200); // 2 บรรทัดจำกัดขนาด กันชนข้อความล่าง
  const setName = () => { g.font = `600 ${size}px ${c.font}`; };
  setName();
  while (size > 14 && lines.some(t => g.measureText(t).width > NAME_MAX)) { size -= 1; setName(); }
  const gap = size * 1.12;
  const firstY = two ? NAME.y - 30 : NAME.y;

  const textTop = firstY - size / 2;

  if (c.photo) {
    // กรอบรูปจะหดไม่ให้ข้อความชื่อทับภาพ
    const boxH = Math.max(120, Math.min(BOX.h, textTop - 12 - BOX.y));
    const fit = Math.min(BOX.w / c.photo.width, boxH / c.photo.height); // ใช้ได้ทั้งแนวตั้ง/แนวนอน
    const w = c.photo.width * fit * c.zoom, h = c.photo.height * fit * c.zoom;
    const x = BOX.x + (BOX.w - w) / 2 + (c.moveX * Math.abs(BOX.w - w)) / 2;
    const y = BOX.y + (boxH - h) / 2 + (c.moveY * Math.abs(boxH - h)) / 2;
    g.save();
    g.shadowColor = "rgba(40,60,120,0.25)"; g.shadowBlur = 16; g.shadowOffsetY = 4;
    g.fillStyle = "#fff"; g.beginPath(); g.roundRect(BOX.x, BOX.y, BOX.w, boxH, BOX.radius); g.fill();
    g.restore();
    g.save();
    g.beginPath(); g.roundRect(BOX.x, BOX.y, BOX.w, boxH, BOX.radius); g.clip(); // มุมมนคงที่แม้ซูม
    g.drawImage(c.photo, x, y, w, h);
    g.restore();
    g.lineWidth = 8; g.strokeStyle = "#fff";
    g.beginPath(); g.roundRect(BOX.x, BOX.y, BOX.w, boxH, BOX.radius); g.stroke();
  }

  lines.forEach((t, i) => t && stroke(t, 500, firstY + i * gap, NAME.color));

  // เมื่อชื่อ 2 บรรทัด ดันบรรทัดล่างลงเล็กน้อยไม่ให้ชนกัน
  const push = two ? Math.max(0, firstY + gap + size / 2 - (LINE2.y - LINE2.size / 2)) + 6 : 0;
  write(HEADLINE, { ...LINE2, y: LINE2.y + push });
  write(c.detail, { ...LINE3, y: LINE3.y + push });
}