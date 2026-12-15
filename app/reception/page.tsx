import { redirect } from "next/navigation";
import { getSessionUser, roleHomePath } from "@/lib/auth";
import { formatShortDate, getClinicToday } from "@/lib/clinic";
import { ReceptionClient } from "@/components/ReceptionClient";

export const dynamic = "force-dynamic";

export default async function ReceptionPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "reception") redirect(roleHomePath(user.role));

  const clinicDateLabel = formatShortDate(getClinicToday());
  return <ReceptionClient clinicDateLabel={clinicDateLabel} />;
}
