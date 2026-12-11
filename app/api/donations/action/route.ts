// path: app/api/donations/action/route.ts — ลบ / โพสต์แล้ว / ยืนยันเงิน / เพิ่มชื่อ / ข้อความโพสต์ / เปิดไฟล์
import { db, fail, getMe } from "@/lib/donations/server";
import { download, remove } from "@/lib/donations/onedrive";
import { normalizeName, SUFFIX } from "@/lib/donations/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET ?id=...&file=image|photo|slip
export async function GET(req: Request) {
  const me = await getMe(req);
  if (!me) return fail("กรุณาเข้าสู่ระบบ", 401);
  const q = new URL(req.url).searchParams;
  const { data: row } = await db().from("donations").select("*").eq("id", q.get("id")).is("deleted_at", null).maybeSingle();
  if (!row) return fail("ไม่พบรายการ", 404);
  const own = row.created_by === me.email;
  const file = q.get("file");

  if (file === "image") {
    const r = await download(row.onedrive_id);
    return r.ok ? new Response(r.body, { headers: { "Content-Type": "image/png" } }) : fail("เปิดไฟล์ใน OneDrive ไม่ได้", 502);
  }
  // รูปต้นฉบับและสลิป: เฉพาะเจ้าของรายการและผู้ดูแล
  if (!me.manager && !own) return fail("ไม่มีสิทธิ์", 403);
  const path = file === "slip" ? row.slip_path : row.photo_path;
  if (!path) return fail("ไม่มีไฟล์", 404);
  const { data } = await db().storage.from("donation-files").download(path);
  return data ? new Response(data, { headers: { "Content-Type": "image/jpeg" } }) : fail("เปิดไฟล์ไม่ได้", 502);
}

export async function POST(req: Request) {
  const me = await getMe(req);
  if (!me) return fail("กรุณาเข้าสู่ระบบ", 401);
  const b = await req.json();

  if (b.action === "addStudent") {
    let name = normalizeName(String(b.name ?? ""));
    if (!name || !me.rooms.includes(b.room)) return fail("กรุณากรอกชื่อและเลือกชั้น");
    if (!name.includes(SUFFIX)) name = `${name} ${SUFFIX}`;
    const { error } = await db().from("donation_students").upsert({ room: b.room, full_name: name }, { onConflict: "room,full_name" });
    return error ? fail(error.message, 500) : Response.json({ ok: true, name });
  }

  if (b.action === "caption") {
    if (!me.canEditCaption) return fail("เฉพาะแอดมิน", 403);
    const { error } = await db().from("donation_settings").upsert({ key: "caption", value: String(b.text ?? "") });
    return error ? fail(error.message, 500) : Response.json({ ok: true });
  }

  // กด "โพสต์แล้ว" ทีละรายการหรือหลายรายการ
  if (b.action === "posted") {
    if (!me.manager) return fail("เฉพาะผู้ดูแล", 403);
    const ids: string[] = Array.isArray(b.ids) ? b.ids : [b.id];
    const at = b.value ? new Date().toISOString() : null;
    for (let i = 0; i < ids.length; i += 100) {
      let q = db().from("donations")
        .update(at ? { posted_at: at, posted_by: me.email } : { posted_at: null, posted_by: null, fb_post_id: null })
        .in("id", ids.slice(i, i + 100)).is("deleted_at", null);
      if (at) q = q.is("posted_at", null);
      const { error } = await q;
      if (error) return fail(error.message, 500);
    }
    return Response.json({ ok: true });
  }

  const { data: row } = await db().from("donations").select("*").eq("id", b.id).is("deleted_at", null).maybeSingle();
  if (!row) return fail("ไม่พบรายการ", 404);

  if (b.action === "delete") {
    if (!me.manager && row.created_by !== me.email) return fail("ลบได้เฉพาะรายการของตัวเอง", 403);
    try { if (row.onedrive_id) await remove(row.onedrive_id); }
    catch (e: any) { return fail(e.message, 502); }
    const { error } = await db().from("donations").update({ deleted_at: new Date().toISOString(), deleted_by: me.email }).eq("id", row.id);
    return error ? fail(error.message, 500) : Response.json({ ok: true });
  }

  if (b.action === "money") {
    if (!me.manager) return fail("เฉพาะผู้ดูแล", 403);
    const at = b.value ? new Date().toISOString() : null;
    const { error } = await db().from("donations").update({ money_confirmed_at: at, money_confirmed_by: at ? me.email : null }).eq("id", row.id);
    return error ? fail(error.message, 500) : Response.json({ ok: true });
  }

  return fail("ไม่รู้จักคำสั่ง");
}
