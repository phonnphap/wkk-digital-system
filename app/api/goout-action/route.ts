// app/api/goout-action/route.ts — หน้า /goout/action เรียกที่นี่เมื่อผู้อนุมัติกดยืนยัน (ต้องล็อกอิน)
import { NextRequest, NextResponse } from "next/server";
import { admin } from "@/lib/leave-server";
import { applyGooutApproval } from "@/lib/goout-server";

export async function POST(req: NextRequest) {
  const jwt = req.headers.get("authorization")?.replace("Bearer ", "");
  const { data: { user } } = await admin.auth.getUser(jwt ?? "");
  if (!user?.email) return NextResponse.json({ ok: false, error: "ยังไม่ได้ล็อกอิน" }, { status: 401 });

  const { outId, slot, action, reason } = await req.json().catch(() => ({} as any));
  const s = Number(slot);
  if (!outId || ![1, 2].includes(s) || !["approved", "rejected"].includes(action))
    return NextResponse.json({ ok: false, error: "ข้อมูลไม่ครบ" }, { status: 400 });
  try {
    const r = await applyGooutApproval(outId, s as 1 | 2, user.email, action, reason);
    return NextResponse.json({ ok: true, ...r });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? String(e) }, { status: 400 });
  }
}