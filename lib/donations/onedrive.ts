// path: lib/donations/onedrive.ts — อัปโหลด/ลบ/ดาวน์โหลดไฟล์ใน OneDrive ของ general@
const GRAPH = "https://graph.microsoft.com/v1.0";
const owner = () => encodeURIComponent(process.env.ONEDRIVE_USER ?? "general@khienkhet.ac.th");

let cached = { token: "", until: 0 };
async function token() {
  if (Date.now() < cached.until) return cached.token;
  const res = await fetch(`https://login.microsoftonline.com/${process.env.MICROSOFT_TENANT_ID}/oauth2/v2.0/token`, {
    method: "POST",
    body: new URLSearchParams({
      client_id: process.env.MICROSOFT_CLIENT_ID!,
      client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error("เข้าสู่ระบบ Microsoft ไม่สำเร็จ: " + (j.error_description ?? res.status));
  cached = { token: j.access_token, until: Date.now() + (j.expires_in - 120) * 1000 };
  return cached.token;
}

async function graph(path: string, init: RequestInit = {}) {
  return fetch(GRAPH + path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${await token()}` } });
}

/** อัปโหลด (โฟลเดอร์ที่ยังไม่มีจะถูกสร้างให้) คืน id ของไฟล์ */
export async function upload(path: string, png: Blob): Promise<string> {
  const p = path.split("/").map(encodeURIComponent).join("/");
  const res = await graph(`/users/${owner()}/drive/root:/${p}:/content?@microsoft.graph.conflictBehavior=rename`, {
    method: "PUT",
    headers: { "Content-Type": "image/png" },
    body: await png.arrayBuffer(),
  });
  const j = await res.json();
  if (!res.ok) throw new Error("อัปโหลด OneDrive ไม่สำเร็จ: " + (j.error?.message ?? res.status));
  return j.id;
}

/** ลบ (ไฟล์จะไปอยู่ถังรีไซเคิลของ OneDrive กู้คืนได้) */
export async function remove(id: string) {
  const res = await graph(`/users/${owner()}/drive/items/${id}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error("ลบไฟล์ใน OneDrive ไม่สำเร็จ");
}

export const download = (id: string) => graph(`/users/${owner()}/drive/items/${id}/content`);
