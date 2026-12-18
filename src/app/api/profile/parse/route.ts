import { requireUser } from "@/lib/supabase/server";
import { ask } from "@/lib/ai";
import { ProfileResult } from "@/lib/schemas";
import { bad, errMsg, ok } from "@/lib/server/http";

export const maxDuration = 120;

// Paste a free-text self-introduction; get a filled profile back (the client shows it for review before saving).
export async function POST(req: Request) {
  const u = await requireUser(); if (!u) return bad("unauthorized", 401);
  const { text } = await req.json() as { text: string };
  if (!text?.trim()) return bad("先粘贴一段介绍");
  try {
    const out = await ask({
      system: "把用户的自我介绍整理成穿搭档案。只填写文字里明确提到的信息，没有提到的填 null 或空数组。简体中文；城市用常用名（如 New York）。",
      prompt: text.slice(0, 8000), schema: ProfileResult, effort: "low", maxTokens: 6000,
    });
    return ok(out);
  } catch (e) { return bad(errMsg(e), 500); }
}
