import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { sessionCookieName, revokeSessionByToken } from "@/lib/auth";

/**
 * Server-side logout page: revokes the session row (source of truth), then
 * redirects to /login. Cookie clearing happens in app/api/auth/logout/route.ts
 * (route handlers can mutate cookies; pages cannot in Next 16).
 */
export default async function LogoutPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName())?.value;
  if (token) {
    try {
      revokeSessionByToken(token);
    } catch { /* ignore */ }
  }
  redirect("/login");
}
