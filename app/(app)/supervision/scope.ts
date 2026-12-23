"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase: any = createClient();
export type Scope = { isAdmin: boolean; heads: string[]; canView: boolean; can: (dep: string) => boolean };

export function useScope() {
  const [scope, setScope] = useState<Scope | null>(null);
  useEffect(() => {
    (async () => {
      const { data: me } = await supabase.rpc("sv_me");
      const { data: u } = await supabase.from("users").select("role,extra_roles,department_id").eq("id", me).maybeSingle();
      const isAdmin = ["admin", "director", "deputy_director"].includes(u?.role);
      const heads: string[] = String(u?.extra_roles).includes("subject_dept_head") && u.department_id ? [u.department_id] : [];
      setScope({ isAdmin, heads, canView: isAdmin || heads.length > 0, can: dep => isAdmin || heads.includes(dep) });
    })();
  }, []);
  return scope;
}
