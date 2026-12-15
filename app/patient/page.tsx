import { redirect } from "next/navigation";
import { getSessionUser, roleHomePath } from "@/lib/auth";
import { formatShortDate, getClinicToday } from "@/lib/clinic";
import { PatientClient } from "@/components/PatientClient";

export const dynamic = "force-dynamic";

export default async function PatientPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "patient") redirect(roleHomePath(user.role));

  const clinicDateLabel = formatShortDate(getClinicToday());
  return <PatientClient userName={user.name} clinicDateLabel={clinicDateLabel} />;
}
