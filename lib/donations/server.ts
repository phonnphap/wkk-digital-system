// path: lib/donations/server.ts — ใช้ฝั่ง server เท่านั้น
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { Me } from "./shared";

const MANAGERS = [
  "varunya@khienkhet.ac.th",
  "nantawan@khienkhet.ac.th",
  "sumalin@khienkhet.ac.th",
  "phonnapha@khienkhet.ac.th",
];
const admins = () => (process.env.DONATION_ADMIN_EMAILS ?? "").toLowerCase().split(",").map(s => s.trim()).filter(Boolean);

let client: SupabaseClient | null = null;
export const db = () =>
  (client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  }));

export const fail = (error: string, status = 400, extra: object = {}) =>
  Response.json({ ok: false, error, ...extra }, { status });

// ⚙️ จุดเชื่อมกับระบบเดิม: ใครล็อกอินอยู่ และสอนสายชั้นไหน
export async function getMe(req: Request): Promise<Me | null> {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return null;
  const { data } = await db().auth.getUser(token);
  const email = data.user?.email?.toLowerCase();
  if (!email || !email.endsWith("@khienkhet.ac.th")) return null;

  const { data: t } = await db().from("donation_teachers").select("*").eq("email", email).maybeSingle();
  const isAdmin = admins().includes(email);
  const manager = isAdmin || MANAGERS.includes(email);

  // "ป.2/3" -> สายชั้น "ป.2"
  const { data: all, error } = await db().from("donation_rooms").select("room").order("room");
  if (error) throw error;
  const level = t?.homeroom?.split("/")[0];
  const rooms = (all ?? []).map(r => r.room as string).filter(r => manager || r.split("/")[0] === level);

  return {
    email,
    name: t?.full_name ?? data.user?.user_metadata?.full_name ?? email,
    manager,
    canEditCaption: admins().length ? isAdmin : manager,
    rooms,
    homeroom: t?.homeroom ?? "",
  };
}

export const publicColumns =
  "id, display_name, room, kind, amount, gift, file_name, created_by, created_by_name, created_at, posted_at, money_confirmed_at, photo_path, slip_path";

/** ไม่ส่ง path ไฟล์ภายในออกไปให้เบราว์เซอร์ */
export const toPublic = ({ photo_path, slip_path, ...r }: any) => ({ ...r, has_photo: !!photo_path, has_slip: !!slip_path });
