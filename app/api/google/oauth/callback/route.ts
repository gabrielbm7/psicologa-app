import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isAdmin, safeEqual, verifyOAuthState } from "@/lib/admin";
import { connectGoogleAccount } from "@/lib/google";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "psi_oauth_state";

export async function GET(req: NextRequest) {
  const back = (msg: string) => NextResponse.redirect(new URL(`/admin?google=${msg}`, req.url));

  if (!(await isAdmin())) return NextResponse.redirect(new URL("/admin", req.url));

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state") || "";
  const jar = await cookies();
  const expected = jar.get(STATE_COOKIE)?.value || "";
  jar.delete(STATE_COOKIE);

  if (req.nextUrl.searchParams.get("error")) return back("cancelado");
  if (!code || !expected || !safeEqual(state, expected) || !verifyOAuthState(state)) return back("invalido");

  try {
    await connectGoogleAccount(code);
    return back("ok");
  } catch (e) {
    console.error("Erro ao conectar Google:", e);
    return back("erro");
  }
}
