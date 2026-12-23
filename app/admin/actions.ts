"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { checkAdminKey, clearAdminCookie, isAdmin, setAdminCookie } from "@/lib/admin";
import { finalizeConfirmed } from "@/lib/booking";
import { appUrl } from "@/lib/config";

export async function login(formData: FormData) {
  const key = String(formData.get("key") || "");
  if (!process.env.ADMIN_KEY || !checkAdminKey(key)) {
    await new Promise((r) => setTimeout(r, 1500)); // atrasa tentativas de adivinhar a chave
    redirect("/admin?erro=1");
  }
  await setAdminCookie();
  redirect("/admin");
}

export async function logout() {
  await clearAdminCookie();
  redirect("/admin");
}

export async function sync(formData: FormData) {
  if (!(await isAdmin())) redirect("/admin");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") || "https"}://${h.get("host")}`;
  await finalizeConfirmed(String(formData.get("id") || ""), appUrl(origin));
  revalidatePath("/admin");
}
