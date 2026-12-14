// path: app/api/donations/facebook/route.ts — โพสต์ภาพลงเพจ (เฉพาะผู้ดูแลกด)
import { db, fail, getMe } from "@/lib/donations/server";
import { download } from "@/lib/donations/onedrive";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX = 10;
const GRAPH = "https://graph.facebook.com";

class FbError extends Error { code?: number; }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function fb(path: string, body: FormData) {
  body.append("access_token", process.env.FB_PAGE_ACCESS_TOKEN!);
  const res = await fetch(`${GRAPH}/${path}`, { method: "POST", body });
  const j = await res.json();
  if (j.error) {
    const x = j.error;
    const e = new FbError(`${x.message} (code ${x.code}${x.error_subcode ? `/${x.error_subcode}` : ""}${x.fbtrace_id ? `, trace ${x.fbtrace_id}` : ""})`);
    e.code = j.error.code;
    throw e;
  }
  if (!res.ok) throw new Error("Facebook ตอบกลับผิดปกติ");
  return j;
}

// อัปโหลดรูปแบบยังไม่เผยแพร่ ลองใหม่ได้ปลอดภัย (ยังไม่มีโพสต์เกิดขึ้น) เมื่อ Facebook ตอบ error ชั่วคราว
async function uploadHidden(page: string, url: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      const fd = new FormData();
      fd.append("url", url);
      fd.append("published", "false");
      return (await fb(`${page}/photos`, fd)).id as string;
    } catch (e: any) {
      const transient = e instanceof FbError && [1, 2, 4, 17, 341].includes(e.code ?? 0);
      if (!transient || attempt >= 2) throw e;
      await sleep(1500 * attempt);
    }
  }
}

export async function POST(req: Request) {
  const me = await getMe(req);
  if (!me) return fail("กรุณาเข้าสู่ระบบ", 401);
  if (!me.manager) return fail("เฉพาะผู้ดูแล", 403);
  const page = process.env.FB_PAGE_ID;
  if (!page || !process.env.FB_PAGE_ACCESS_TOKEN) return fail("ยังไม่ได้ตั้งค่า FB_PAGE_ID / FB_PAGE_ACCESS_TOKEN", 500);

  const { ids } = await req.json();
  if (!Array.isArray(ids) || !ids.length || ids.length > MAX) return fail(`เลือกได้ครั้งละ 1-${MAX} รายการ`);

  const { data: setting } = await db().from("donation_settings").select("value").eq("key", "caption").maybeSingle();
  const caption = setting?.value ?? "";

  // จองรายการก่อน กันสองคนกดพร้อมกันแล้วโพสต์ซ้ำ
  const { data: rows, error } = await db().from("donations")
    .update({ posted_at: new Date().toISOString(), posted_by: me.email })
    .in("id", ids).is("posted_at", null).is("deleted_at", null)
    .select("id, onedrive_id, file_name, created_at");
  if (error) return fail(error.message, 500);

  const release = () => db().from("donations").update({ posted_at: null, posted_by: null }).in("id", (rows ?? []).map(r => r.id));
  if (rows.length !== ids.length) {
    await release();
    return fail("มีบางรายการถูกโพสต์หรือลบไปแล้ว กรุณารีเฟรชแล้วเลือกใหม่", 409);
  }
  rows.sort((a, b) => a.created_at.localeCompare(b.created_at));

  // ให้ Facebook ดึงรูปจากลิงก์ชั่วคราวเอง (เสถียรกว่าส่งไฟล์ตรง) ลิงก์อยู่ 10 นาที แล้วลบไฟล์ทิ้งหลังเสร็จ
  const temps: string[] = [];
  const stage = async (blob: Blob) => {
    const path = `fbtmp/${crypto.randomUUID()}.png`;
    const up = await db().storage.from("donation-files").upload(path, blob, { contentType: "image/png" });
    if (up.error) throw new Error("เตรียมไฟล์ชั่วคราวไม่สำเร็จ: " + up.error.message);
    temps.push(path);
    const signed = await db().storage.from("donation-files").createSignedUrl(path, 600);
    if (signed.error) throw new Error("สร้างลิงก์ชั่วคราวไม่สำเร็จ: " + signed.error.message);
    return signed.data.signedUrl;
  };

  let publishing = false;
  let step = "เตรียมรูป";
  try {
    const images = await Promise.all(rows.map(async r => {
      const res = await download(r.onedrive_id);
      if (!res.ok) throw new FbError(`เปิดไฟล์ ${r.file_name} ใน OneDrive ไม่ได้`);
      return new Blob([await res.arrayBuffer()], { type: "image/png" }); // ระบุชนิดไฟล์ชัดเจน
    }));

    let postId: string;
    step = "อัปโหลดรูปขึ้น Facebook";
    if (images.length === 1) {
      const fd = new FormData();
      fd.append("url", await stage(images[0]));
      fd.append("caption", caption);
      publishing = true; step = "โพสต์รูปเดียว";
      const j = await fb(`${page}/photos`, fd);
      postId = j.post_id ?? j.id;
    } else {
      // อัปโหลดแบบยังไม่เผยแพร่ก่อน แล้วรวมเป็นโพสต์เดียว
      const media: string[] = [];
      for (let i = 0; i < images.length; i++) media.push(await uploadHidden(page, await stage(images[i]))); // ทีละรูป
      const fd = new FormData();
      fd.append("message", caption);
      media.forEach((id, i) => fd.append(`attached_media[${i}]`, JSON.stringify({ media_fbid: id })));
      publishing = true; step = "สร้างโพสต์รวมหลายรูป";
      postId = (await fb(`${page}/feed`, fd)).id;
    }

    const saved = await db().from("donations").update({ fb_post_id: postId }).in("id", rows.map(r => r.id));
    return Response.json({ ok: true, warning: saved.error ? "โพสต์สำเร็จ แต่บันทึกลิงก์โพสต์ไม่ได้" : "" });
  } catch (e: any) {
    // ถ้าส่งคำสั่งเผยแพร่ไปแล้วแต่ไม่รู้ผล ห้ามปลดสถานะ เพราะอาจโพสต์ซ้ำ
    if (publishing && !(e instanceof FbError)) {
      return fail("ไม่ทราบผลการโพสต์ กรุณาตรวจในเพจก่อน ถ้าไม่ขึ้นให้กด 'ยกเลิกโพสต์แล้ว' แล้วโพสต์ใหม่", 502);
    }
    console.error("facebook post failed", { step, code: e.code, message: e.message, count: rows.length });
    await release();
    return fail(`โพสต์ไม่สำเร็จ [ขั้น: ${step}]: ` + e.message + (publishing ? " — ตรวจในเพจก่อนว่ามีโพสต์ขึ้นแล้วหรือไม่ ก่อนกดซ้ำ" : ""), 502);
  } finally {
    if (temps.length) await db().storage.from("donation-files").remove(temps).catch(() => {});
  }
}