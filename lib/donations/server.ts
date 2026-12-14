// path: lib/donations/server.ts — ใช้ฝั่ง server เท่านั้น
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getDisplayPrefix } from "@/lib/student-prefix";
import { Me, normalizeName } from "./shared";

const MANAGERS = [
  "varunya@khienkhet.ac.th",
  "nantawan@khienkhet.ac.th",
  "sumalin@khienkhet.ac.th",
  "phonnapha@khienkhet.ac.th",
  "admin@khienkhet.ac.th",
];
const admins = () => (process.env.DONATION_ADMIN_EMAILS ?? "").toLowerCase().split(",").map(s => s.trim()).filter(Boolean);

let client: SupabaseClient | null = null;
export const db = () =>
  (client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  }));

export const fail = (error: string, status = 400, extra: object = {}) =>
  Response.json({ ok: false, error, ...extra }, { status });

// client ในนามครูที่ล็อกอินอยู่ (อ่าน session จาก cookie เดียวกับหน้าเช็คชื่อ)
async function userClient() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list: { name: string; value: string; options: any }[]) => {
        try { list.forEach(c => store.set(c.name, c.value, c.options)); } catch {}
      },
    },
  });
}

type Classroom = { classroom_id: string; room_name: string };

/** ชื่อปีการศึกษาปัจจุบัน */
async function currentYear(): Promise<string> {
  const { data, error } = await db().from("academic_years").select("year_name, start_date, is_current").order("start_date", { ascending: false });
  if (error) throw new Error("โหลดปีการศึกษาไม่สำเร็จ: " + error.message);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
  const year = data?.find(y => y.is_current) ?? data?.find(y => y.start_date <= today) ?? data?.[0];
  if (!year) throw new Error("ยังไม่มีข้อมูลปีการศึกษา");
  return String(year.year_name);
}

/** ห้องของปีปัจจุบัน: ผู้ดูแล = ทั้งโรงเรียน, ครูทั่วไป = ห้องประจำชั้น (ฟังก์ชันเดียวกับระบบเช็คชื่อ) */
async function classroomsFor(manager: boolean): Promise<Classroom[]> {
  const year = await currentYear();
  if (!manager) {
    const sb = await userClient();
    const { data, error } = await sb.rpc("get_my_classrooms");
    if (error) throw new Error("โหลดห้องเรียนไม่สำเร็จ: " + error.message);
    return ((data ?? []) as (Classroom & { year_name: string })[]).filter(c => String(c.year_name) === year);
  }
  const { data, error } = await db().from("classrooms")
    .select("id, room_name, academic_years!inner(year_name)")
    .eq("academic_years.year_name", year).limit(1000);
  if (error) throw new Error("โหลดห้องเรียนไม่สำเร็จ: " + error.message);
  return (data ?? []).map(c => ({ classroom_id: c.id as string, room_name: c.room_name as string }));
}

const byRoom = (a: string, b: string) => a.localeCompare(b, "th", { numeric: true });

export async function getMe(_req?: Request): Promise<Me | null> {
  const sb = await userClient();
  const { data } = await sb.auth.getUser();
  const email = data.user?.email?.toLowerCase();
  if (!email || !email.endsWith("@khienkhet.ac.th")) return null;

  const isAdmin = admins().includes(email);
  const manager = isAdmin || MANAGERS.includes(email);

  const names = (list: Classroom[]) => [...new Set(list.map(c => c.room_name))].sort(byRoom);
  const mine = names(await classroomsFor(false));
  const rooms = manager ? names(await classroomsFor(true)) : mine;

  return {
    email,
    name: data.user?.user_metadata?.full_name ?? data.user?.user_metadata?.name ?? email,
    manager,
    canEditCaption: admins().length ? isAdmin : manager,
    rooms,
    homeroom: mine[0] ?? "", // ผู้ดูแลที่เป็นครูประจำชั้นจะเลือกห้องตัวเองให้ก่อน
  };
}

/** รายชื่อนักเรียน: จากระบบหลัก + ชื่อที่ครูเพิ่มเองในหน้านี้ */
export async function getStudents(me: Me) {
  const found = new Map<string, { room: string; full_name: string }>();
  const add = (room: string, full_name: string) => found.set(`${room}|${full_name}`, { room, full_name });

  const roomOf = new Map((await classroomsFor(me.manager)).map(c => [c.classroom_id, c.room_name]));
  const ids = [...roomOf.keys()]; // จำกัดเฉพาะห้องที่มีสิทธิ์
  for (let i = 0; i < ids.length; i += 50) {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db().from("students")
        .select("id, classroom_id, seat_number, prefix, first_name, last_name, gender, birth_date")
        .in("classroom_id", ids.slice(i, i + 50)).is("moved_out_at", null)
        .order("seat_number").order("id").range(from, from + 999);
      if (error) throw new Error("โหลดรายชื่อนักเรียนไม่สำเร็จ: " + error.message);
      for (const s of data ?? [])
        add(roomOf.get(s.classroom_id)!, normalizeName(`${getDisplayPrefix(s.gender, s.birth_date, s.prefix)}${s.first_name} ${s.last_name}`));
      if ((data?.length ?? 0) < 1000) break;
    }
  }

  for (let from = 0; ; from += 1000) {
    const { data, error } = await db().from("donation_students").select("room, full_name")
      .in("room", me.rooms).order("room").order("full_name").range(from, from + 999);
    if (error) throw error;
    for (const s of data ?? []) add(s.room, s.full_name);
    if ((data?.length ?? 0) < 1000) break;
  }
  return [...found.values()];
}

export const publicColumns =
  "id, display_name, room, kind, amount, gift, file_name, created_by, created_by_name, created_at, posted_at, fb_post_id, money_confirmed_at, photo_path, slip_path";

/** ไม่ส่ง path ไฟล์ภายในออกไปให้เบราว์เซอร์ */
export const toPublic = ({ photo_path, slip_path, ...r }: any) => ({ ...r, has_photo: !!photo_path, has_slip: !!slip_path });
