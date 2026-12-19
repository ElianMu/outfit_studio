import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Keeps the Supabase session fresh and sends signed-out visitors to /login.
export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  let refreshed = false;
  const { data } = await sb.auth.getUser();
  refreshed = res.cookies.getAll().some((c) => c.name.startsWith("sb-"));
  const p = req.nextUrl.pathname;
  const open = p.startsWith("/login") || p.startsWith("/auth") || p.startsWith("/manifest") || p.startsWith("/icon");
  if (!data.user && !open) {
    if (p.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const u = req.nextUrl.clone(); u.pathname = "/login"; return NextResponse.redirect(u);
  }
  // Safari caps cookies written by JavaScript at 7 days. Re-issue the auth cookies from the server on every
  // signed-in request so they keep their long lifetime and the phone stays signed in.
  if (data.user && !refreshed) {
    for (const c of req.cookies.getAll()) {
      if (c.name.startsWith("sb-") && c.name.includes("-auth-token")) {
        res.cookies.set(c.name, c.value, { path: "/", sameSite: "lax", secure: req.nextUrl.protocol === "https:", maxAge: 60 * 60 * 24 * 400 });
      }
    }
  }
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|webp)$).*)"] };
