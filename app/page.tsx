import { redirect } from "next/navigation";
import { getSessionUser, roleHomePath } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  redirect(roleHomePath(user.role));
}
