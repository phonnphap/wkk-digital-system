// 📁 วางที่: app/api/admission/form/route.ts  [ใหม่]
import { NextResponse } from "next/server";
import { db, graphToken, odUrl, safe, limited, clientIp } from "@/lib/admission-server";
import { folderFor } from "@/lib/admission-config";
import { buildApplicationHTML } from "@/lib/admission-form-html";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * สร้างใบสมัคร (หน้าตาเหมือนฉบับกระดาษ) จากข้อมูลในฐานข้อมูล — HTML ถูกสร้างฝั่ง server เองเท่านั้น (ผู้ใช้ส่งแต่ id+token)
 *  store=true  → แปลงเป็น PDF (ใช้ /api/generate-leave-pdf ตัวเดิมของระบบใบลา) แล้วเก็บไว้ใน OneDrive เป็น …_00_ใบสมัคร.pdf
 *  store=false → แค่คืน HTML ให้หน้าเว็บเปิดพิมพ์
 */
export async function POST(req: Request) {
  if (limited("form:" + clientIp(req), 20)) return NextResponse.json({ ok: false, error: "บ่อยเกินไป" }, { status: 429 });
  const { applicationId, token, store } = await req.json().catch(() => ({}));
  if (!applicationId || !token) return NextResponse.json({ ok: false, error: "ข้อมูลไม่ครบ" }, { status: 400 });

  const { data: app } = await db.from("admission_applications").select("*")
    .eq("id", applicationId).eq("edit_token", token).maybeSingle();
  if (!app) return NextResponse.json({ ok: false, error: "ไม่พบใบสมัคร" }, { status: 404 });

  const origin = (process.env.NEXT_PUBLIC_SITE_URL || "").trim().replace(/\/+$/, "") || new URL(req.url).origin;
  const html = buildApplicationHTML(app, origin);

  let stored = false;
  if (store) {
    try {
      let body: BodyInit = new TextEncoder().encode(html), ext = "html", mime = "text/html;charset=utf-8";
      try {
        const r = await fetch(`${origin}/api/generate-leave-pdf`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ html }),
        });
        if (r.ok && !(r.headers.get("content-type") || "").includes("json")) {
          body = new Uint8Array(await r.arrayBuffer()); ext = "pdf"; mime = "application/pdf";
        }
      } catch (e) { console.warn("[admission form] PDF service failed, storing HTML", e); }

      const who = `${app.application_no}_${safe(app.first_name)}_${safe(app.last_name)}`;
      const path = `${folderFor(app.level, app.program, app.zone)}/${who}/${who}_00_ใบสมัคร.${ext}`;
      const up = await fetch(odUrl(path, ":/content?@microsoft.graph.conflictBehavior=replace"), {
        method: "PUT", headers: { Authorization: `Bearer ${await graphToken()}`, "Content-Type": mime }, body,
      });
      if (up.ok) {
        await db.from("admission_documents").upsert({
          application_id: app.id, doc_type: "application_form", file_name: `${who}_00_ใบสมัคร.${ext}`,
          onedrive_path: path, status: "ok", note: null, uploaded_at: new Date().toISOString(),
        }, { onConflict: "application_id,doc_type" });
        stored = true;
      } else console.error("[admission form] upload failed", up.status, await up.text());
    } catch (e) { console.error("[admission form] store failed", e); }
  }
  return NextResponse.json({ ok: true, html, stored });
}
