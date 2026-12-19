import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";

// Email-link landing. Supports both the PKCE `code` (works only in the browser that asked for the link)
// and `token_hash` links (work in any browser, incl. the home-screen app) if the email template uses them.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const fail = (m: string) => NextResponse.redirect(new URL("/login?error=" + encodeURIComponent(m), url.origin));
  const errDesc = url.searchParams.get("error_description");
  if (errDesc) return fail(errDesc);
  const sb = await supabaseServer();
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  if (tokenHash && type) {
    const { error } = await sb.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) return fail(error.message);
  } else {
    const code = url.searchParams.get("code");
    if (!code) return fail("登录链接不完整");
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (error) return fail(error.message);
  }
  return NextResponse.redirect(new URL("/", url.origin));
}
