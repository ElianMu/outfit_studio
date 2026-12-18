"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Wordmark } from "@/components/ui";

export default function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [mode, setMode] = useState<"link" | "password">("link");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const sb = supabaseBrowser();
    if (mode === "link") {
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/auth/callback` } });
      setMsg(error ? error.message : "登录链接已发到你的邮箱，在这台手机上点开即可。");
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password: pw });
      if (error) setMsg(error.message); else location.href = "/";
    }
    setBusy(false);
  }

  return (
    <main className="min-h-dvh flex flex-col safe-t">
      <div className="flex-1 flex flex-col justify-center px-8 max-w-md mx-auto w-full">
        <p className="eyebrow mb-6">AI Personal Stylist</p>
        <h1><Wordmark className="!h-9" /></h1>
        <p className="display italic text-lg mt-4 mute">One Photo. One Wardrobe. Endless Outfits.</p>
        <form onSubmit={submit} className="mt-14 space-y-3">
          <input className="field" type="email" required autoComplete="email" placeholder="邮箱" value={email} onChange={(e) => setEmail(e.target.value)} />
          {mode === "password" && <input className="field" type="password" required autoComplete="current-password" placeholder="密码" value={pw} onChange={(e) => setPw(e.target.value)} />}
          <button className="btn btn-solid w-full" disabled={busy}>{mode === "link" ? "发送登录链接" : "登录"}</button>
        </form>
        <button className="mt-4 text-sm mute underline underline-offset-4 self-start" onClick={() => setMode(mode === "link" ? "password" : "link")}>
          {mode === "link" ? "用密码登录" : "用邮箱链接登录"}
        </button>
        {msg && <p className="mt-6 text-sm" role="status">{msg}</p>}
      </div>
      <p className="text-center text-xs mute pb-8">私人衣橱 · 数据只属于你</p>
    </main>
  );
}
