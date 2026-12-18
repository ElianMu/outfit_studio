import type { SupabaseClient } from "@supabase/supabase-js";
import { ask } from "../ai";
import { LooksResult, type LookT } from "../schemas";
import { CAT, type Slot } from "../taxonomy";
import type { Weather } from "../types";
import { weatherLine } from "../weather";
import type { Ctx } from "./context";

export const STYLIST_SYSTEM = `你是 VESTIAIRE 的私人造型师，品味接近 SSENSE、LOEWE、Saint Laurent、The Row 的编辑团队，熟悉男装和女装的剪裁、面料与配饰规则。

规则：
1. 只能使用「衣橱清单」里真实存在的单品，用它们的 ref（如 i3）指代。绝不编造用户没有的单品当作已拥有；如果缺关键单品，在 risks 或 notes 里直说缺什么。
2. 每套必须是能直接穿出门的完整造型：上装+下装（或套装/连衣裙）+鞋；按天气决定是否加外套/保暖层/围巾；配饰按造型需要控制数量，不要为了凑满而堆砌。同一个部位只放一件（戒指可另加一枚尾戒；手链和手镯可同时出现但要说明分配到哪只手）。
3. 综合考虑：色彩关系（同色系/邻近/对比、黑白灰比例、冷暖、主色辅助色点缀色、金属色统一）；比例（上短下长、肩腰比、腿部视觉、松紧关系、外套与内搭长度、裤脚与鞋面衔接、视觉重心）；面料质感（缎面与哑光、羊毛与皮革、挺括与垂坠、反光程度、厚薄层次）；风格一致性与场景适配；用户的身体数据、审美偏好和长期记忆。
4. 尊重长期记忆里的偏好和禁忌；最近两天穿过的单品尽量不重复，除非用户指定。
5. 评分 0-100，要诚实，有明显问题就给低分并在 risks 里写清楚；不同方案之间要有明显差异（风格方向、色彩、廓形）。
6. styling 要具体可执行：衬衫是否塞进裤腰、解开几颗扣、袖子是否挽、外套开合、皮带是否露出、项链在领内还是领外、丝巾系法、戒指戴哪只手哪根指、手镯与腕表分配、裤脚自然垂落还是堆积。
7. 标注为 AI 推测的属性（带 ?）不要当成确定事实。全部用简体中文。`;

export function slotFor(cat: string): Slot { return CAT[cat]?.slot ?? "none"; }

/** Turns a model look into {slot: item_id}, dropping anything not in the wardrobe. */
export function lookToSlots(look: LookT, ctx: Ctx, pinned: string[] = []) {
  const slots: Record<string, string> = {};
  const ids = [...look.item_refs.map((r) => ctx.byRef.get(r.trim())?.id).filter(Boolean) as string[]];
  for (const p of pinned) if (!ids.includes(p) && ctx.items.some((i) => i.id === p)) ids.unshift(p);
  for (const id of ids) {
    const it = ctx.items.find((i) => i.id === id)!;
    let s = slotFor(it.category);
    if (s === "none") continue;
    if (slots[s] && s === "ring") s = "ring2";
    if (slots[s] && s === "wrist") s = "bangle";
    if (slots[s] && s === "ear") s = "ear2";
    if (slots[s]) continue;
    slots[s] = id;
  }
  if (slots.set) { delete slots.bottom; }
  const wearable = (slots.set || (slots.top && slots.bottom) || (slots.outer && slots.bottom));
  return { slots, valid: Boolean(wearable) };
}

export function totalScore(scores: Record<string, number>, w: Record<string, number>) {
  let t = 0, sum = 0;
  for (const [k, v] of Object.entries(w)) { const s = Number(scores[k]); if (Number.isFinite(s)) { t += Math.max(0, Math.min(100, s)) * v; sum += v; } }
  return sum ? Math.round(t / sum) : null;
}

function filterNote(w?: Weather | null) {
  if (!w) return "";
  const hot = w.tempMax >= 26, cold = w.tempMax < 8, wet = w.precipProb >= 50;
  return [hot && "天气热，不要用羽绒服、厚大衣、厚针织。", cold && "天气冷，不要用短裤、凉鞋、拖鞋，需要外套。", wet && "有雨，避开怕水的麂皮和浅色绒面鞋，考虑可防雨的外套。"].filter(Boolean).join("");
}

export interface LookRequest {
  count?: number; occasion?: string | null; plan?: string | null; note?: string | null; weather?: Weather | null;
  pinned?: string[]; keep?: string[]; replaceSlots?: string[]; base?: Record<string, string>;
}

export async function generateLooks(sb: SupabaseClient, uid: string, ctx: Ctx, req: LookRequest, source: string) {
  if (ctx.items.length < 2) throw new Error("衣橱里的单品还太少，先上传几件吧");
  const count = Math.min(5, Math.max(1, req.count ?? 3));
  const ref = (id: string) => ctx.refOf.get(id) || "";
  const pinned = (req.pinned || []).filter((id) => ctx.refOf.has(id));
  const parts = [
    `## 衣橱清单（ref | 分类 | 名称 | 品牌 | 颜色 | 关键属性 | 风格 | 季节 | 正式度 | 金属 | 尺码 | 使用记录）\n${ctx.wardrobeText}`,
    `## 用户档案\n${ctx.profileText}`, `## 长期记忆\n${ctx.memoryText}`, `## 最近两周穿着\n${ctx.recentText}`,
    req.weather ? `## 天气\n${weatherLine(req.weather)}\n${filterNote(req.weather)}` : "",
    req.occasion ? `## 场合\n${req.occasion}` : "", req.plan ? `## 今天的安排\n${req.plan}` : "", req.note ? `## 用户的要求\n${req.note}` : "",
    pinned.length ? `## 必须使用的单品\n${pinned.map(ref).join(", ")}（每套都要包含）` : "",
    req.base && req.replaceSlots?.length
      ? `## 局部替换\n当前搭配：${Object.entries(req.base).map(([s, id]) => `${s}=${ref(id)}`).join(", ")}\n保留：${(req.keep || []).map(ref).join(", ") || "除被替换部位外全部保留"}\n只替换这些部位：${req.replaceSlots.join("、")}，给出 ${count} 个不同的替换方案，每个方案是完整搭配（保留部分原样带上）。`
      : `请给出 ${count} 套差异明显的完整穿搭。`,
  ].filter(Boolean).join("\n\n");

  const out = await ask({ system: STYLIST_SYSTEM, prompt: parts, schema: LooksResult, effort: "high", maxTokens: 24000 });
  const batch = crypto.randomUUID();
  const rows = [];
  for (const l of out.looks.slice(0, count)) {
    const { slots, valid } = lookToSlots(l, ctx, pinned);
    if (!valid) continue;
    const swaps = l.swaps.map((s) => ({
      slot: ctx.byRef.get(s.ref) ? slotFor(ctx.byRef.get(s.ref)!.category) : "",
      item_ids: s.alternatives.map((a) => ctx.byRef.get(a)?.id).filter(Boolean) as string[], note: s.note,
    })).filter((s) => s.slot && s.item_ids.length);
    rows.push({
      user_id: uid, name: l.name, style_tags: l.style_tags, slots, scores: l.scores, total_score: totalScore(l.scores, ctx.weights),
      analysis: { summary: l.summary, why: l.why, strengths: l.strengths, risks: l.risks, styling: l.styling, swaps },
      context: { weather: req.weather ?? null, occasion: req.occasion ?? null, plan: req.plan ?? null, note: req.note ?? null, pinned, notes: out.notes },
      source, batch_id: batch,
    });
  }
  if (!rows.length) throw new Error(out.notes || "这次没能搭出完整的造型，衣橱里可能缺少关键单品");
  const { data, error } = await sb.from("outfits").insert(rows).select("*");
  if (error) throw error;
  const links = data!.flatMap((o) => Object.entries(o.slots as Record<string, string>).map(([slot, item_id]) => ({ outfit_id: o.id, item_id, slot, user_id: uid })));
  if (links.length) await sb.from("outfit_items").insert(links);
  return { outfits: data!, notes: out.notes };
}
