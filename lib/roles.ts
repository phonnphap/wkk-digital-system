// lib/roles.ts
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

// null = ยังโหลดอยู่, true/false = ผลจริง
// ตัดสินสิทธิ์จากฟังก์ชัน is_admin() ในฐานข้อมูล (ดู sql/roster_setup.sql)
// → ถ้าโครงสร้างตารางผู้ใช้ต่างจากที่สมมติ แก้ที่ฟังก์ชัน SQL ที่เดียว
export function useIsAdmin(): boolean | null {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  useEffect(() => {
    supabase.rpc("is_admin").then(({ data, error }: { data: boolean | null; error: unknown }) => {
      setIsAdmin(error ? false : !!data);
    });
  }, []);
  return isAdmin;
}