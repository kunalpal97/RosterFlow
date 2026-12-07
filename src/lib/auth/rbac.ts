import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import type { SessionUser, UserRole } from "@/types";

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  if (!session?.user) return null;
  const u = session.user as unknown as SessionUser;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    employeeId: u.employeeId ?? null,
    podId: u.podId ?? null,
  };
}

export async function requireAuth(allowedRoles?: UserRole[]) {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json({ error: "Unauthorized. Please sign in." }, { status: 401 }),
    };
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      user: null,
      error: NextResponse.json(
        { error: `Forbidden. Requires role: ${allowedRoles.join(" or ")}` },
        { status: 403 }
      ),
    };
  }

  return { user, error: null };
}

export { canManagePod } from "./permissions";
