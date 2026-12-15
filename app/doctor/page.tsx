import { redirect } from "next/navigation";
import { getSessionUser, roleHomePath } from "@/lib/auth";
import { formatShortDate, getClinicToday } from "@/lib/clinic";
import { DoctorClient } from "@/components/DoctorClient";

export const dynamic = "force-dynamic";

export default async function DoctorPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "doctor") redirect(roleHomePath(user.role));

  const clinicDateLabel = formatShortDate(getClinicToday());
  return (
    <DoctorClient doctorName={user.name} clinicDateLabel={clinicDateLabel} />
  );
}
