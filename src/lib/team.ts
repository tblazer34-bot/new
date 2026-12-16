import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** What the signed-in person may do; rows come from `user_roles` under RLS (own rows only). */
export async function fetchMyAccess(userId: string) {
  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw error;
  const roles = data.map((r) => r.role);
  return { isStaff: roles.includes("staff"), isAdmin: roles.includes("admin") };
}

export const teamQuery = queryOptions({
  queryKey: ["team"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("list_team");
    if (error) throw error;
    return data;
  },
});

export const ROLES = [
  { value: "none", label: "No access" },
  { value: "staff", label: "Staff" },
  { value: "admin", label: "Admin" },
] as const;
export type TeamRole = (typeof ROLES)[number]["value"];

export function roleOf(person: { is_staff: boolean; is_admin: boolean }): TeamRole {
  return person.is_admin ? "admin" : person.is_staff ? "staff" : "none";
}

/** The database checks that the caller is an admin and is not changing their own role. */
export async function setUserRole(userId: string, role: TeamRole) {
  const { error } = await supabase.rpc("set_user_role", { _user_id: userId, _role: role });
  if (error) throw error;
}
