// path: lib/donations/card.ts — วาดภาพขอบคุณลง canvas
// ค่าตำแหน่งอ้างอิงภาพ 1000x1000 (ปรับตรงนี้ได้)
export const BOX = { x: 150, y: 372, w: 700, h: 312, radius: 24 }; // กรอบรูป: รูปจะไม่ล้นออกจากกรอบนี้
const NAME  = { y: 728, size: 46, color: "#2878dc" };
const LINE2 = { y: 788, size: 36, color: "#ee3f94" };
const LINE3 = { y: 840, size: 36, color: "#ee3f94" };
const MAX_TEXT = 640;
export const HEADLINE = "ร่วมสนับสนุนของขวัญวันเด็ก";

export type CardInput = {
  template: CanvasImageSource & { width: number; height: number };
  photo: ImageBitmap | null;
  zoom: number;   // 1 = เห็นครบทั้งรูป พอดีกรอบ
  moveX: number;  // -1..1
  moveY: number;  // -1..1
  name: string;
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

  if (c.photo) {
    const fit = Math.min(BOX.w / c.photo.width, BOX.h / c.photo.height); // ใช้ได้ทั้งแนวตั้ง/แนวนอน
    const w = c.photo.width * fit * c.zoom, h = c.photo.height * fit * c.zoom;
    const x = BOX.x + (BOX.w - w) / 2 + (c.moveX * Math.abs(BOX.w - w)) / 2;
    const y = BOX.y + (BOX.h - h) / 2 + (c.moveY * Math.abs(BOX.h - h)) / 2;
    g.save();
    g.beginPath(); g.rect(BOX.x, BOX.y, BOX.w, BOX.h); g.clip();
    g.beginPath(); g.roundRect(x, y, w, h, BOX.radius); g.clip();
    g.drawImage(c.photo, x, y, w, h);
    g.restore();
  }

  const write = (text: string, o: { y: number; size: number; color: string }) => {
    if (!text) return;
    let size = o.size;
    const set = () => { g.font = `600 ${size}px ${c.font}`; };
    set();
    while (g.measureText(text).width > MAX_TEXT && size > 14) { size -= 1; set(); }
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.strokeStyle = "#ffffff"; g.lineWidth = 8; g.strokeText(text, 500, o.y);
    g.fillStyle = o.color; g.fillText(text, 500, o.y);
  };
  write(c.name, NAME);
  write(HEADLINE, LINE2);
  write(c.detail, LINE3);
}
