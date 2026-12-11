// path: lib/donations/client.ts
// ⚙️ จุดเชื่อมกับระบบล็อกอินเดิม (ฝั่งเบราว์เซอร์)
// ถ้าโปรเจกต์มี supabase client อยู่แล้ว ให้ import ตัวนั้นมาใช้แทน
import { createClient, SupabaseClient } from "@supabase/supabase-js";

let sb: SupabaseClient | null = null;

async function getToken() {
  sb ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? "";
}

export async function call(url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${await getToken()}`);
  return fetch(url, { ...init, headers, cache: "no-store" });
}
