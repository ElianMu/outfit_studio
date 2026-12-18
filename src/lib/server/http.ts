import { NextResponse } from "next/server";
export const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
export const ok = (data: unknown) => NextResponse.json(data);
export function errMsg(e: unknown) {
  const m = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
  if (/api[_ -]?key|authentication/i.test(m)) return "AI 服务没有配置好（检查 ANTHROPIC_API_KEY）";
  if (/rate|429|overloaded/i.test(m)) return "AI 现在比较忙，稍后再试";
  return m.slice(0, 300);
}
