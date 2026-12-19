"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Wordmark } from "@/components/ui";

/** Turn Supabase auth errors into something a person can act on. */
function explain(raw: string): string {
  const m = raw.toLowerCase();
  if (m.includes("invalid login credentials")) return "邮箱或密码不对。如果还没设过密码，点下面的「第一次用，注册」。";
  if (m.includes("email not confirmed")) return "这个邮箱还没验证。去邮箱点一下确认邮件，或者改用验证码登录。";
  if (m.includes("signups not allowed") || m.includes("signup is disabled")) return "注册已经在 Supabase 里关掉了。先去 Authentication → Providers → Email 打开注册，登录成功后再关。";
  if (m.includes("rate limit") || m.includes("security purposes")) return "邮件发得太频繁了，Supabase 免费版每小时只能发几封。等一会儿再试，或者改用密码登录。";
  if (m.includes("code verifier") || m.includes("auth code") || m.includes("flow state")) return "登录链接要在发起登录的同一个浏览器里打开（主屏幕上的 App 和 Safari 不共用登录状态）。请改用邮件里的 6 位验证码。";
  if (m.includes("expired") || (m.includes("invalid") && m.includes("otp"))) return "验证码不对或已过期，重新发一次。";
  if (m.includes("password should be")) return "密码至少 6 位。";
  if (m.includes("user already registered")) return "这个邮箱已经注册过了，直接登录即可。";
  if (m.includes("failed to fetch") || m.includes("network")) return "连不上 Supabase。检查 Vercel 里的 NEXT_PUBLIC_SUPABASE_URL 和 ANON_KEY 是否填对，改完要重新部署。";
  return raw;
}

export default function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [code, setCode] = useState("");
  const [mode, setMode] = useState<"code" | "password">("password");
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const e = new URLSearchParams(location.search).get("error");
    if (e) setMsg(explain(e));
  }, []);

  async function run(fn: () => Promise<string | null>) {
    setBusy(true); setMsg(null);
    try { const r = await fn(); if (r) setMsg(r); } catch (e) { setMsg(explain((e as Error).message)); }
    setBusy(false);
  }
  const sb = () => supabaseBrowser();

  const sendCode = () => run(async () => {
    const { error } = await sb().auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${location.origin}/auth/callback` } });
    if (error) return explain(error.message);
    setSent(true);
    return "已发送。输入邮件里的 6 位验证码；如果邮件里只有链接，就在这个浏览器里点开它。";
  });
  const verify = () => run(async () => {
    const { error } = await sb().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    if (error) return explain(error.message);
    location.href = "/"; return null;
  });
  const signIn = () => run(async () => {
    const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password: pw });
    if (error) return explain(error.message);
    location.href = "/"; return null;
  });
  const signUp = () => run(async () => {
    const { data, error } = await sb().auth.signUp({ email: email.trim(), password: pw, options: { emailRedirectTo: `${location.origin}/auth/callback` } });
    if (error) return explain(error.message);
    if (data.session) { location.href = "/"; return null; }
    return "账号已创建。去邮箱点确认链接（或在 Supabase 里关掉 Confirm email），然后回来用密码登录。";
  });

  return (
    <main className="min-h-dvh flex flex-col pt-[var(--safe-top)] pb-[var(--safe-bottom)]">
      <div className="flex-1 flex flex-col justify-center px-8 max-w-md mx-auto w-full">
        <p className="eyebrow mb-6">AI Personal Stylist</p>
        <h1><Wordmark className="!h-9" /></h1>
        <p className="serif-i text-lg mt-4 mute">One photo. One wardrobe. Endless outfits.</p>

        <div className="flex gap-6 mt-12">
          <button className="tab" aria-pressed={mode === "password"} onClick={() => { setMode("password"); setMsg(null); }}>密码</button>
          <button className="tab" aria-pressed={mode === "code"} onClick={() => { setMode("code"); setMsg(null); }}>邮箱验证码</button>
        </div>

        {mode === "code" ? (
          <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); if (sent && code) verify(); else sendCode(); }}>
            <input className="field" type="email" required autoComplete="email" placeholder="邮箱" value={email} onChange={(e) => { setEmail(e.target.value); setSent(false); }} />
            {sent && <input className="field tracking-[0.4em] text-lg" inputMode="numeric" autoComplete="one-time-code" maxLength={10} placeholder="验证码" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />}
            <button className="btn btn-solid w-full" disabled={busy || !email}>{busy ? "请稍候" : sent && code ? "登录" : sent ? "重新发送" : "发送验证码"}</button>
          </form>
        ) : (
          <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); signIn(); }}>
            <input className="field" type="email" required autoComplete="email" placeholder="邮箱" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input className="field" type="password" required minLength={6} autoComplete="current-password" placeholder="密码（至少 6 位）" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button className="btn btn-solid w-full" disabled={busy}>{busy ? "请稍候" : "登录"}</button>
            <button type="button" className="btn btn-ghost w-full" disabled={busy || !email || pw.length < 6} onClick={signUp}>第一次用，注册</button>
          </form>
        )}
        {msg && <p className="mt-6 text-sm leading-relaxed" role="status">{msg}</p>}
      </div>
      <p className="text-center text-xs mute pb-8">私人衣橱 · 数据只属于你</p>
    </main>
  );
}
