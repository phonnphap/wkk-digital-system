// path: app/api/donations/slip/route.ts — ส่งสลิปไปตรวจกับ SlipOK (API key อยู่ฝั่ง server เท่านั้น)
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

export async function POST(req: Request) {
  const { SLIPOK_BRANCH_ID, SLIPOK_API_KEY, TEACHER_PIN } = process.env;
  if (!SLIPOK_BRANCH_ID || !SLIPOK_API_KEY || !TEACHER_PIN) return fail("ยังไม่ได้ตั้งค่าระบบตรวจสลิป", 500);
  if (req.headers.get("x-teacher-key") !== TEACHER_PIN) return fail("รหัสครูไม่ถูกต้อง", 401);

  const file = (await req.formData()).get("slip");
  if (!(file instanceof Blob)) return fail("ไม่พบไฟล์สลิป");
  if (file.size > 4_500_000) return fail("ไฟล์ใหญ่เกินไป");

  const fd = new FormData();
  fd.append("files", file, "slip.jpg");
  fd.append("log", "true"); // ให้ SlipOK เช็คสลิปซ้ำ + เช็คว่าโอนเข้าบัญชีที่ลงทะเบียนไว้

  try {
    const res = await fetch(`https://api.slipok.com/api/line/apikey/${SLIPOK_BRANCH_ID}`, {
      method: "POST",
      headers: { "x-authorization": SLIPOK_API_KEY },
      body: fd,
    });
    const j = await res.json();

    if (!res.ok || !j.success || !j.data?.success) {
      // 1012 สลิปซ้ำ, 1014 บัญชีผู้รับไม่ตรง, 1010 ธนาคารให้รอก่อนตรวจ ฯลฯ
      return fail(j.message ?? "สลิปไม่ผ่านการตรวจสอบ");
    }

    const d = j.data;
    return NextResponse.json({
      ok: true,
      slip: {
        transRef: d.transRef,
        amount: Number(d.amount),
        date: String(d.transDate).replace(/^(\d{4})(\d{2})(\d{2})$/, "$3/$2/$1"),
        time: d.transTime,
        sender: d.sender?.displayName || d.sender?.name || "-",
        receiver: d.receiver?.displayName || d.receiver?.name || "-",
      },
    });
  } catch {
    return fail("ติดต่อระบบตรวจสลิปไม่ได้ ลองใหม่อีกครั้ง", 502);
  }
}