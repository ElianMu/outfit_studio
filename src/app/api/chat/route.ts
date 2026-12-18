import sharp from "sharp";
import { requireUser } from "@/lib/supabase/server";
import { ask } from "@/lib/ai";
import { ChatResult } from "@/lib/schemas";
import { loadContext } from "@/lib/server/context";
import { STYLIST_SYSTEM, lookToSlots, slotFor, totalScore } from "@/lib/server/stylist";
import { getWeather, weatherLine } from "@/lib/weather";
import { bad, errMsg, ok } from "@/lib/server/http";

export const maxDuration = 300;

const CHAT_SYSTEM = STYLIST_SYSTEM + `

你现在在和用户对话。你能看到用户的完整衣橱、档案、长期记忆、最近穿着和今天天气。
- 理解「这件」「刚才那套」「第二双鞋」「上周买的裤子」这类指代，结合对话历史和衣橱清单判断。
- 回答里提到衣橱单品时，把它们的 ref 放进 item_refs（回答正文里用单品名称，不要写 ref）。
- 用户要搭配时，把完整方案放进 looks（每套都要完整、可穿），正文里简要说明。
- 用户发来商品截图问要不要买：分析与衣橱的重复度、与审美和身材的匹配、能和哪些已有单品组成多少套搭配、是否补足缺口、性价比（看得到价格才评），给出 0-100 的各项评分和明确建议；这件商品不在衣橱里，不要给它编 ref。
- 用户发来穿搭参考图：分析风格、色彩、比例、质感和配饰，用衣橱里最接近的单品复刻（looks），并指出缺失的关键单品。
- 用户透露了长期偏好、合身反馈、禁忌或习惯，写进 memories。
- 回答简洁、像懂行的朋友，不要客套。`;

export async function POST(req: Request) {
  const u = await requireUser(); if (!u) return bad("unauthorized", 401);
  const b = await req.json() as { conversation_id?: string; message: string; image_paths?: string[] };
  const text = (b.message || "").trim();
  if (!text && !b.image_paths?.length) return bad("说点什么吧");
  try {
    let convId = b.conversation_id;
    if (!convId) {
      const { data } = await u.sb.from("conversations").insert({ user_id: u.user.id, title: text.slice(0, 40) || "图片" }).select("id").single();
      convId = data!.id as string;
    }
    const { data: hist } = await u.sb.from("messages").select("role,content,image_paths").eq("conversation_id", convId).order("created_at", { ascending: false }).limit(20);
    const history = (hist || []).reverse().map((m) => ({ role: m.role as "user" | "assistant", content: m.content + (m.image_paths?.length ? `\n（这条消息附了 ${m.image_paths.length} 张图片，内容见当时的回答）` : "") }));

    const paths = (b.image_paths || []).filter((p) => p.startsWith(u.user.id + "/")).slice(0, 4);
    const images = [];
    for (const p of paths) {
      const dl = await u.sb.storage.from("wardrobe").download(p);
      if (dl.error) continue;
      const buf = await sharp(Buffer.from(await dl.data.arrayBuffer())).rotate().resize({ width: 1568, height: 1568, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
      images.push({ data: buf.toString("base64"), media: "image/jpeg" as const });
    }
    await u.sb.from("messages").insert({ user_id: u.user.id, conversation_id: convId, role: "user", content: text || "（图片）", image_paths: paths });

    const ctx = await loadContext(u.sb, u.user.id);
    const w = await getWeather((ctx.profile?.city as string) || process.env.DEFAULT_CITY || "New York", ctx.profile?.latitude as number, ctx.profile?.longitude as number).catch(() => null);
    const contextBlock = `## 衣橱清单（ref | 分类 | 名称 | 品牌 | 颜色 | 关键属性 | 风格 | 季节 | 正式度 | 金属 | 尺码 | 使用记录）\n${ctx.wardrobeText || "（空）"}\n\n## 用户档案\n${ctx.profileText}\n\n## 长期记忆\n${ctx.memoryText}\n\n## 最近两周穿着\n${ctx.recentText}\n\n## 今天\n${w ? weatherLine(w) : "天气暂时取不到"}`;
    const out = await ask({
      system: CHAT_SYSTEM, schema: ChatResult, effort: "medium", maxTokens: 24000, images,
      history: [{ role: "user", content: contextBlock }, { role: "assistant", content: "好的，我已经了解你的衣橱和档案。" }, ...history],
      prompt: text || "看看这张图",
    });

    // Save looks the stylist proposed, memories it learned.
    const batch = crypto.randomUUID();
    const lookRows = out.looks.map((l) => {
      const { slots, valid } = lookToSlots(l, ctx);
      if (!valid) return null;
      const swaps = l.swaps.map((s) => ({ slot: ctx.byRef.get(s.ref) ? slotFor(ctx.byRef.get(s.ref)!.category) : "", item_ids: s.alternatives.map((a) => ctx.byRef.get(a)?.id).filter(Boolean), note: s.note })).filter((s) => s.slot && s.item_ids.length);
      return { user_id: u.user.id, name: l.name, style_tags: l.style_tags, slots, scores: l.scores, total_score: totalScore(l.scores, ctx.weights), analysis: { summary: l.summary, why: l.why, strengths: l.strengths, risks: l.risks, styling: l.styling, swaps }, context: { request: text, weather: w }, source: "chat", batch_id: batch };
    }).filter(<T,>(x: T | null): x is T => x !== null);
    let outfitIds: string[] = [];
    if (lookRows.length) {
      const { data } = await u.sb.from("outfits").insert(lookRows).select("id,slots");
      outfitIds = (data || []).map((o) => o.id);
      const links = (data || []).flatMap((o) => Object.entries(o.slots as Record<string, string>).map(([slot, item_id]) => ({ outfit_id: o.id, item_id, slot, user_id: u.user.id })));
      if (links.length) await u.sb.from("outfit_items").insert(links);
    }
    const mems = out.memories.map((m) => ({ user_id: u.user.id, kind: m.kind, content: m.content.slice(0, 400), source: "chat", item_id: m.item_ref ? ctx.byRef.get(m.item_ref)?.id ?? null : null }));
    if (mems.length) await u.sb.from("user_memories").insert(mems);
    const itemIds = out.item_refs.map((r) => ctx.byRef.get(r)?.id).filter(Boolean) as string[];
    const payload = { item_ids: itemIds, outfit_ids: outfitIds, memories: mems.map((m) => m.content) };
    await u.sb.from("messages").insert({ user_id: u.user.id, conversation_id: convId, role: "assistant", content: out.reply, payload });
    await u.sb.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
    return ok({ conversation_id: convId, reply: out.reply, ...payload });
  } catch (e) { return bad(errMsg(e), 500); }
}
