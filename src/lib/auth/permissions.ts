import type { SessionUser } from "@/types";

export function canManagePod(user: SessionUser, targetPodId: string): boolean {
  if (user.role === "OPS_MANAGER") return true;
  if (user.role === "POD_LEAD" && user.podId === targetPodId) return true;
  return false;
}
