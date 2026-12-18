import { requireUser } from "@/lib/supabase/server";
import { ask } from "@/lib/ai";
import { MemoriesResult } from "@/lib/schemas";
import { loadContext } from "@/lib/server/context";
import { bad, errMsg, ok } from "@/lib/server/http";

export const maxDuration = 120;

const LEARN_SYSTEM = `你负责维护用户的穿搭长期记忆。根据用户对一套搭配的反馈，提炼出以后推荐时应该记住的偏好、合身反馈、禁忌或习惯。
只提炼有长期价值的结论（例如「不喜欢太宽松的上衣」「银色首饰比金色更适合」「某条裤子实际偏长会拖地」）；一次性的情绪不要记。
如果涉及某件具体单品，item_ref 填它的 ref。没有值得记的就返回空数组。简体中文，每条一句话。`;

// kinds: like | dislike | favorite | unfavorite | wear | swap
export async function POST(req: Request) {
  const u = await requireUser(); if (!u) return bad("unauthorized", 401);
  const b = await req.json() as { outfit_id?: string; kind: string; note?: string; payload?: Record<string, unknown>; worn_on?: string; comfort?: number };
  const { data: o } = b.outfit_id ? await u.sb.from("outfits").select("*").eq("id", b.outfit_id).maybeSingle() : { data: null };
  await u.sb.from("outfit_feedback").insert({ user_id: u.user.id, outfit_id: b.outfit_id ?? null, kind: b.kind, note: b.note ?? null, payload: b.payload ?? {} });

  if (o && (b.kind === "favorite" || b.kind === "unfavorite")) await u.sb.from("outfits").update({ is_favorite: b.kind === "favorite" }).eq("id", o.id);

  if (o && b.kind === "wear") {
    const ids = Object.values(o.slots as Record<string, string>);
    const day = b.worn_on || new Date().toISOString().slice(0, 10);
    await u.sb.from("wear_history").insert({ user_id: u.user.id, worn_on: day, outfit_id: o.id, item_ids: ids, comfort: b.comfort ?? null, note: b.note ?? null });
    const { data: its } = await u.sb.from("wardrobe_items").select("id,wear_count,last_worn_on").in("id", ids);
    for (const it of its || []) {
      await u.sb.from("wardrobe_items").update({ wear_count: (it.wear_count || 0) + 1, last_worn_on: !it.last_worn_on || it.last_worn_on < day ? day : it.last_worn_on }).eq("id", it.id);
    }
  }

  // Learn from explicit words, and from a dislike even without words (as a weak signal).
  let saved: string[] = [];
  if (o && b.note && b.note.trim().length > 1 && ["like", "dislike", "wear", "swap"].includes(b.kind)) {
    try {
      const ctx = await loadContext(u.sb, u.user.id, { statuses: ["owned", "idle", "want", "ordered", "transit"] });
      const look = Object.entries(o.slots as Record<string, string>).map(([s, id]) => `${s}=${ctx.refOf.get(id) || "?"}`).join(", ");
      const out = await ask({
        system: LEARN_SYSTEM, effort: "low", maxTokens: 4000, schema: MemoriesResult,
        prompt: `衣橱：\n${ctx.wardrobeText}\n\n已有记忆：\n${ctx.memoryText}\n\n搭配「${o.name}」：${look}\n用户反馈（${b.kind === "like" ? "喜欢" : b.kind === "dislike" ? "不喜欢" : b.kind === "wear" ? "实际穿着后" : "替换单品时"}）：${b.note}`,
      });
      const rows = out.memories.map((m) => ({ user_id: u.user.id, kind: m.kind, content: m.content.slice(0, 400), source: "feedback", item_id: m.item_ref ? ctx.byRef.get(m.item_ref)?.id ?? null : null }));
      if (rows.length) { await u.sb.from("user_memories").insert(rows); saved = rows.map((r) => r.content); }
    } catch (e) { return ok({ saved, warning: errMsg(e) }); }
  }
  return ok({ saved });
}
