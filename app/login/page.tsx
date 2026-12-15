import { redirect } from "next/navigation";
import { getSessionUser, roleHomePath } from "@/lib/auth";
import { formatShortDate, getClinicToday } from "@/lib/clinic";
import { LoginClient } from "@/components/LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) {
    redirect(roleHomePath(user.role));
  }

  const clinicDateLabel = formatShortDate(getClinicToday());
  return <LoginClient clinicDateLabel={clinicDateLabel} />;
}
