import { requireUser } from "@/lib/supabase/server";
import { askWithSearch, parseLooseJson } from "@/lib/ai";
import { CAT } from "@/lib/taxonomy";
import { bad, errMsg, ok } from "@/lib/server/http";

export const maxDuration = 300;

// Phase 2: look the product up on the web (brand site / retailers) and fill in material, measurements, price.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser(); if (!u) return bad("unauthorized", 401);
  const { id } = await params;
  const { data: it } = await u.sb.from("wardrobe_items").select("*").eq("id", id).maybeSingle();
  if (!it) return bad("找不到这件单品", 404);
  if (!it.brand && !it.model) return bad("需要先知道品牌或货号才能联网查。可以在单品里手动补上品牌。");
  try {
    const q = [it.brand, it.series, it.model, it.name, CAT[it.category]?.n].filter(Boolean).join(" ");
    const r = await askWithSearch(
      "你帮用户查一件商品的官方信息。只报告搜到的事实并给出处，查不到的字段写 null，不要编造。最后只输出一个 JSON 代码块。",
      `商品：${q}，颜色：${it.color_name || ""}。用户买的尺码：${it.size_label || "未知"}。
请搜索品牌官网或大型零售商，输出 JSON：{"matched": 是否确认找到同款(true/false), "official_name": string|null, "material": string|null, "price": {"amount": number, "currency": string}|null,
"attributes": [{"key": "版型/剪裁/面料特征等中文名", "value": string}], "measurements": [{"name": "如 衣长/肩宽/腰围（用户尺码）", "value_cm": number|null, "value_text": string|null}], "sources": [{"url": string, "title": string}]}`,
    );
    const j = parseLooseJson(r.text) as {
      matched: boolean; official_name: string | null; material: string | null; price: { amount: number; currency: string } | null;
      attributes: { key: string; value: string }[]; measurements: { name: string; value_cm: number | null; value_text: string | null }[]; sources: { url: string; title: string }[];
    };
    if (!j.matched) return ok({ matched: false, sources: r.urls.slice(0, 5) });
    const attrs = [...(j.material ? [{ key: "材质", value: j.material }] : []), ...(j.attributes || [])].map((a) => ({
      user_id: u.user.id, item_id: id, attr_group: a.key === "材质" ? "material" : "web", attr_key: a.key, value: String(a.value).slice(0, 300), source: "web", confidence: 0.85,
    }));
    if (attrs.length) await u.sb.from("item_attributes").upsert(attrs, { onConflict: "item_id,attr_group,attr_key" });
    if (j.measurements?.length) await u.sb.from("item_measurements").insert(j.measurements.map((m) => ({ user_id: u.user.id, item_id: id, name: m.name, value_cm: m.value_cm, value_text: m.value_text, source: "web", confidence: 0.8, priority: "P2" })));
    const srcs = [...(j.sources || []), ...r.urls].filter((s) => /^https:\/\//.test(s.url)).slice(0, 6);
    if (srcs.length) await u.sb.from("item_sources").insert(srcs.map((s) => ({ user_id: u.user.id, item_id: id, url: s.url, title: s.title, kind: "web" })));
    if (j.price && it.price_amount == null) await u.sb.from("wardrobe_items").update({ price_amount: j.price.amount, price_currency: j.price.currency }).eq("id", id);
    return ok({ matched: true, added: attrs.length, measurements: j.measurements?.length || 0, sources: srcs });
  } catch (e) { return bad(errMsg(e), 500); }
}
