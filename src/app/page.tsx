import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/rbac";
import { DashboardClient } from "@/components/layout/DashboardClient";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  return <DashboardClient user={user} />;
}
