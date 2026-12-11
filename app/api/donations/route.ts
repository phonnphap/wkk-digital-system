// path: app/api/donations/route.ts — รายการทั้งหมด + บันทึกใหม่/แก้ไข
import { db, fail, getMe, publicColumns, toPublic } from "@/lib/donations/server";
import { remove, upload } from "@/lib/donations/onedrive";
import { Kind, MIN_AMOUNT, nameKey, normalizeName } from "@/lib/donations/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Supabase คืนได้ครั้งละไม่เกิน 1000 แถว จึงต้องดึงเป็นช่วง
async function all(query: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: any }>) {
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query(from, from + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return rows;
  }
}

export async function GET(req: Request) {
  const me = await getMe(req);
  if (!me) return fail("กรุณาเข้าสู่ระบบ", 401);

  try {
    const [list, students, setting] = await Promise.all([
      all((a, b) => db().from("donations").select(publicColumns).is("deleted_at", null).order("created_at", { ascending: false }).order("id").range(a, b)),
      all((a, b) => db().from("donation_students").select("room, full_name").in("room", me.rooms).order("full_name").order("room").range(a, b)),
      db().from("donation_settings").select("value").eq("key", "caption").maybeSingle(),
    ]);
    return Response.json({ ok: true, me, items: list.map(toPublic), students, caption: setting.data?.value ?? "" });
  } catch (e: any) {
    return fail(e.message ?? "โหลดข้อมูลไม่สำเร็จ", 500);
  }
}

export async function POST(req: Request) {
  const me = await getMe(req);
  if (!me) return fail("กรุณาเข้าสู่ระบบ", 401);

  const form = await req.formData();
  const d = JSON.parse(String(form.get("data") ?? "{}"));
  const image = form.get("image"), photo = form.get("photo"), slip = form.get("slip");

  const name = normalizeName(String(d.name ?? ""));
  const room = String(d.room ?? "");
  const kind = d.kind as Kind;
  const amount = kind === "gift" ? null : Number(d.amount);
  const gift = kind === "gift" ? String(d.gift ?? "").trim() : null;

  if (!name) return fail("กรุณากรอกชื่อ");
  if (!me.rooms.includes(room)) return fail("เลือกชั้นเรียนไม่ถูกต้อง");
  if (!["transfer", "cash", "gift"].includes(kind)) return fail("ประเภทไม่ถูกต้อง");
  if (kind === "gift" && !gift) return fail("กรุณาระบุของขวัญ");
  if (kind !== "gift" && !(amount! >= MIN_AMOUNT)) return fail(`จำนวนเงินต้องตั้งแต่ ${MIN_AMOUNT} บาทขึ้นไป`);
  if (!(image instanceof Blob)) return fail("ไม่พบภาพ");

  // รายการเดิม (กรณีแก้ไข)
  let old: any = null;
  if (d.replaceId) {
    const r = await db().from("donations").select("*").eq("id", d.replaceId).is("deleted_at", null).maybeSingle();
    old = r.data;
    if (!old) return fail("ไม่พบรายการเดิม อาจถูกแก้ไขหรือลบไปแล้ว", 404);
    if (!me.manager && old.created_by !== me.email) return fail("แก้ไขได้เฉพาะรายการของตัวเอง", 403);
  }

  const hasSlip = slip instanceof Blob || !!old?.slip_path;
  const slipQr: string | null = kind === "transfer" ? (d.slipQr || old?.slip_qr || null) : null;
  if (kind === "transfer" && (!hasSlip || !slipQr)) return fail("กรุณาแนบสลิปที่มี QR");

  if (slipQr) {
    let q = db().from("donations").select("file_name, display_name").eq("slip_qr", slipQr).is("deleted_at", null);
    if (old) q = q.neq("id", old.id);
    const { data } = await q.limit(1);
    if (data?.length) return fail(`สลิปนี้ถูกใช้แล้ว (${data[0].display_name} · ${data[0].file_name})`, 409);
  }

  if (!d.confirmDuplicate) {
    let q = db().from("donations").select("display_name, room, created_by_name").eq("name_key", nameKey(name)).is("deleted_at", null);
    if (old) q = q.neq("id", old.id);
    const { data } = await q.limit(1);
    if (data?.length) {
      const x = data[0];
      return fail(`มีชื่อ "${x.display_name}" แล้ว (ชั้น ${x.room} บันทึกโดย ${x.created_by_name})`, 409, { duplicate: true });
    }
  }

  const now = new Date();
  const day = now.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }); // 2026-12-11
  const weekday = now.toLocaleDateString("th-TH", { weekday: "long", timeZone: "Asia/Bangkok" }).replace("วัน", "");

  const save = async (blob: FormDataEntryValue | null, folder: string) => {
    if (!(blob instanceof Blob)) return null;
    const path = `${folder}/${crypto.randomUUID()}.jpg`;
    const { error } = await db().storage.from("donation-files").upload(path, blob, { contentType: "image/jpeg" });
    if (error) throw error;
    return path;
  };

  let newId = "";
  let oldHidden = false;
  try {
    const photoPath = (await save(photo, "photo")) ?? (d.keepPhoto ? old?.photo_path : null);
    const slipPath = kind === "transfer" ? ((await save(slip, "slip")) ?? old?.slip_path) : null;

    // ซ่อนรายการเก่าก่อน (เพื่อให้ใช้สลิปเดิมได้) ถ้าบันทึกใหม่พลาดจะกู้คืน
    if (old) {
      const { data } = await db().from("donations").update({ deleted_at: now.toISOString(), deleted_by: me.email })
        .eq("id", old.id).is("deleted_at", null).select("id");
      if (!data?.length) return fail("รายการนี้เพิ่งถูกแก้ไขโดยคนอื่น", 409);
      oldHidden = true;
    }

    // จองเลขลำดับของวัน ถ้าครูสองคนกดพร้อมกันจะลองเลขถัดไป
    let fileName = "";
    for (let attempt = 0; attempt < 10 && !newId; attempt++) {
      const { data: last } = await db().from("donations").select("seq").eq("day", day).order("seq", { ascending: false }).limit(1);
      const seq = (last?.[0]?.seq ?? 0) + 1;
      fileName = `${weekday}_${seq}.png`;
      const { data, error } = await db().from("donations").insert({
        day, seq, file_name: fileName,
        display_name: name, name_key: nameKey(name), room, kind, amount, gift,
        slip_qr: slipQr, slip_path: slipPath, photo_path: photoPath,
        created_by: old?.created_by ?? me.email,
        created_by_name: old?.created_by_name ?? me.name,
        updated_by: old ? me.email : null,
      }).select("id").single();
      if (data) newId = data.id;
      else if (error.code !== "23505") throw error;
      else if (error.message.includes("slip")) throw new Error("สลิปนี้ถูกใช้แล้ว");
    }
    if (!newId) throw new Error("ออกเลขไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง");

    const itemId = await upload(`วันเด็ก_ขอบคุณ/${day}/${fileName}`, image);
    const { error } = await db().from("donations").update({ onedrive_id: itemId }).eq("id", newId);
    if (error) { await remove(itemId); throw error; }

    let warning = "";
    if (old?.onedrive_id) await remove(old.onedrive_id).catch(() => { warning = `บันทึกแล้ว แต่ลบไฟล์เก่า ${old.file_name} ไม่สำเร็จ กรุณาลบเองใน OneDrive`; });
    if (old?.posted_at) warning += ` ⚠️ ภาพเดิมโพสต์ไปแล้ว กรุณาแก้โพสต์ในเพจด้วย`;
    return Response.json({ ok: true, fileName, warning: warning.trim() });
  } catch (e: any) {
    if (newId) await db().from("donations").delete().eq("id", newId);
    if (oldHidden) await db().from("donations").update({ deleted_at: null, deleted_by: null }).eq("id", old.id);
    return fail(e.message ?? "บันทึกไม่สำเร็จ", 500);
  }
}
