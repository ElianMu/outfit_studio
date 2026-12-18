import type { SupabaseClient } from "@supabase/supabase-js";
import { CAT } from "../taxonomy";
import type { Item } from "../types";

const KEY_ATTRS = new Set(["material", "texture", "fit", "cut", "length", "rise", "leg", "hem", "toe", "sole", "heel", "shaft", "volume", "presence", "fabric", "structure"]);

export interface Ctx {
  items: Item[]; byRef: Map<string, Item>; refOf: Map<string, string>;
  wardrobeText: string; profileText: string; memoryText: string; recentText: string;
  profile: Record<string, unknown> | null; prefs: Record<string, unknown> | null; weights: Record<string, number>;
}

export const DEFAULT_WEIGHTS = { color: 20, proportion: 20, style: 15, material: 15, accessory: 10, context: 10, personal: 10 };

export async function loadContext(sb: SupabaseClient, uid: string, opts: { statuses?: string[] } = {}): Promise<Ctx> {
  const statuses = opts.statuses ?? ["owned"];
  const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
  const [itemsR, attrsR, profR, bodyR, prefR, memR, wearR] = await Promise.all([
    sb.from("wardrobe_items").select("*").eq("processing_state", "ready").in("status", statuses).order("created_at"),
    sb.from("item_attributes").select("item_id,attr_group,attr_key,value,source"),
    sb.from("user_profiles").select("*").eq("user_id", uid).maybeSingle(),
    sb.from("body_measurements").select("*").eq("user_id", uid).maybeSingle(),
    sb.from("style_preferences").select("*").eq("user_id", uid).maybeSingle(),
    sb.from("user_memories").select("kind,content,created_at").eq("active", true).order("created_at", { ascending: false }).limit(80),
    sb.from("wear_history").select("worn_on,item_ids").gte("worn_on", since).eq("planned", false).order("worn_on", { ascending: false }),
  ]);
  const items = (itemsR.data || []) as Item[];
  const attrs = new Map<string, string[]>();
  for (const a of attrsR.data || []) {
    if (!KEY_ATTRS.has(a.attr_group) || !a.value) continue;
    const l = attrs.get(a.item_id) || []; l.push(`${a.attr_key}:${a.value}${a.source === "ai" ? "?" : ""}`); attrs.set(a.item_id, l);
  }
  const byRef = new Map<string, Item>(), refOf = new Map<string, string>();
  items.forEach((it, i) => { const r = "i" + (i + 1); byRef.set(r, it); refOf.set(it.id, r); });
  const lastWorn = new Map<string, string>();
  for (const w of wearR.data || []) for (const id of w.item_ids || []) if (!lastWorn.has(id)) lastWorn.set(id, w.worn_on);

  const wardrobeText = items.map((it) => {
    const c = CAT[it.category];
    return [refOf.get(it.id), `${c?.p || ""}/${c?.n || it.category}`, it.name, it.brand || "", `${it.color_name || ""}${it.color_main || ""}`,
      (attrs.get(it.id) || []).slice(0, 8).join(","), it.style_tags.join("/"), it.seasons.join("") || "四季", `正式度${it.formality ?? "?"}`,
      it.metal ? `金属:${it.metal}` : "", it.size_label ? `尺码:${it.size_label}` : "", `穿过${it.wear_count}次`,
      lastWorn.get(it.id) ? `最近穿:${lastWorn.get(it.id)}` : ""].filter(Boolean).join(" | ");
  }).join("\n");

  const p = profR.data, b = bodyR.data, s = prefR.data;
  const profileText = [
    p?.gender && `性别：${p.gender}`, p?.city && `城市：${p.city}`,
    b?.height_cm && `身高 ${b.height_cm}cm`, b?.weight_kg && `体重约 ${b.weight_kg}kg`,
    (b?.waist_cm_min || b?.waist_cm_max) && `腰围 ${b?.waist_cm_min ?? ""}–${b?.waist_cm_max ?? ""}cm`,
    (b?.shoe_eu || b?.shoe_us) && `鞋码 EU${b?.shoe_eu ?? "?"} / US${b?.shoe_us ?? "?"}`, p?.usual_size && `常穿尺码 ${p.usual_size}`,
    s?.colors?.length && `偏好颜色：${s.colors.join("、")}`, s?.cuts?.length && `偏好剪裁：${s.cuts.join("、")}`,
    s?.fabrics?.length && `偏好面料：${s.fabrics.join("、")}`, s?.trousers?.length && `偏好裤型：${s.trousers.join("、")}`,
    s?.aesthetics?.length && `审美：${s.aesthetics.join("、")}`, s?.goals?.length && `造型目标：${s.goals.join("、")}`,
    s?.avoid?.length && `避免：${s.avoid.join("、")}`, p?.notes && `备注：${p.notes}`,
  ].filter(Boolean).join("\n") || "（用户还没填写档案）";
  const memoryText = (memR.data || []).map((m) => `- [${m.kind}] ${m.content}`).join("\n") || "（暂无）";
  const recentText = (wearR.data || []).map((w) => `${w.worn_on}: ${(w.item_ids || []).map((id: string) => refOf.get(id) || "已删除单品").join(",")}`).join("\n") || "（暂无）";
  return { items, byRef, refOf, wardrobeText, profileText, memoryText, recentText, profile: p, prefs: s, weights: { ...DEFAULT_WEIGHTS, ...(s?.score_weights || {}) } };
}
