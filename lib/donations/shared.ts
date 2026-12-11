// path: lib/donations/shared.ts — กติกาที่ใช้ร่วมกันทั้งหน้าเว็บและ server
export const MIN_AMOUNT = 500;
export const SUFFIX = "และครอบครัว";

export type Kind = "transfer" | "cash" | "gift";

export type Donation = {
  id: string;
  display_name: string;
  room: string;
  kind: Kind;
  amount: number | null;
  gift: string | null;
  file_name: string;
  created_by: string;
  created_by_name: string;
  created_at: string;
  posted_at: string | null;
  fb_post_id: string | null;
  money_confirmed_at: string | null;
  has_photo: boolean;
  has_slip: boolean;
};

export type Me = {
  email: string;
  name: string;
  manager: boolean;      // แอดมิน + ครู 4 คน
  canEditCaption: boolean;
  rooms: string[];       // ห้องที่เลือกได้
  homeroom: string;
};

export const baht = (n: number) => n.toLocaleString("th-TH", { maximumFractionDigits: 2 });

/** ด.ช./ด.ญ. -> เด็กชาย/เด็กหญิง และจัดช่องว่าง */
export function normalizeName(raw: string) {
  return raw
    .replace(/^\s*ด\s*\.?\s*ช\s*\.\s*/, "เด็กชาย")
    .replace(/^\s*ด\s*\.?\s*ญ\s*\.\s*/, "เด็กหญิง")
    .replace(/\s+/g, " ")
    .trim();
}

/** ใช้เทียบชื่อซ้ำ: ตัด "และครอบครัว" และช่องว่างออก */
export const nameKey = (raw: string) => normalizeName(raw).split(SUFFIX).join("").replace(/\s/g, "");

export const giftLine = (kind: Kind, amount: number | null, gift: string | null) =>
  kind === "gift" ? (gift ?? "") : amount ? `เป็นจำนวนเงิน ${baht(amount)} บาท` : "";
