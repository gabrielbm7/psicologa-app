import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isAdmin, makeOAuthState } from "@/lib/admin";
import { makeAuthUrl } from "@/lib/google";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "psi_oauth_state";

export async function GET(req: Request) {
  if (!(await isAdmin())) return NextResponse.redirect(new URL("/admin", req.url));
  const state = makeOAuthState();
  (await cookies()).set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return NextResponse.redirect(makeAuthUrl(state));
}
