import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { studioCutout } from "./studio";
import { ask, askWithSearch } from "../ai";
import { colorName } from "../color";
import { ExtractResult, type Extracted } from "../schemas";
import { CAT } from "../taxonomy";

const BUCKET = "wardrobe";

const EXTRACT_SYSTEM = `你是 ELIANMU 的衣橱录入助手。用户上传的可能是：商品平铺图、模特图、本人上身照、淘宝/电商详情页或订单截图、品牌官网截图、尺码表截图，或者一段文字/链接说明。
任务：找出其中「用户购买或拥有的」每一件服装、鞋履、包袋、首饰、配饰或香水，为每一件建立一条衣橱记录。
- 订单截图里有多件商品就拆成多条；同一件商品只出一条。模特身上不是商品本身的东西（模特的其他衣服、背景道具）不要录入，除非截图明确在卖它。
- 本人上身照：只录入清晰可辨的单品。
- 如果某件和「已有衣橱」里的单品明显是同一件（同品类、同颜色、同款式/品牌），在 duplicate_of 填它的 ref。
- 只写能从图片/文字确认或合理推测的信息。品牌、型号、尺码、价格、购买日期、材质成分：看得到才填，source=confirmed；看不到就 null 或 source=unknown；凭视觉推测的写 source=ai 并给出 0-1 置信度。严禁编造品牌、材质、价格或真实尺寸。
- attributes 尽量覆盖：材质、视觉质感（哑光/亮面/缎面/磨砂/金属感）、版型（修身/合身/宽松/Oversized）、剪裁（宽肩/垫肩/收腰/落肩/高腰/微喇…）、结构（领型/袖型/肩部/裤脚/扣子）、面料特征（垂坠/厚度/挺括/透明度）、长度（短款/常规/中长/长款）；裤装写腰位、裤型、裤长、裤腿宽度、堆积程度；鞋写鞋头、鞋底厚度、跟高、筒高、视觉体积；首饰配饰写相对大小、金属颜色、视觉重量、细节复杂度、存在感。
- 截图里若有尺码表或明确的厘米数据，写进 measurements（source=confirmed）；没有就从比例推测（source=ai，value_cm 可以为 null，用 value_text 描述如「中长款，约到大腿中部」）。
- bbox 给出该商品在图里的范围（0-1），要紧贴商品的外轮廓，不要带进别的商品或大片背景；文字输入时 bbox 给 0,0,1,1。
- 风格标签优先从这些里选：静奢、老钱风、法式优雅、意式绅士、暗黑先锋、极简、当代奢华、中古、复古、通勤、休闲、街头、运动、正式、浪漫、设计感。
- 全部用简体中文。`;

export async function existingList(sb: SupabaseClient) {
  const { data } = await sb.from("wardrobe_items").select("id,category,name,brand,color_name,color_main").order("created_at");
  const rows = data || [];
  const refs = new Map(rows.map((r, i) => ["i" + (i + 1), r.id as string]));
  const text = rows.map((r, i) => `i${i + 1} | ${CAT[r.category]?.n || r.category} | ${r.name} | ${r.brand || ""} | ${r.color_name || ""}${r.color_main || ""}`).join("\n") || "（空）";
  return { refs, text };
}

async function crop(raw: Buffer, b: Extracted["bbox"]) {
  // Apply EXIF orientation first: metadata() reports the un-rotated size, which skews crops of phone photos.
  const buf = await sharp(raw).rotate().toBuffer();
  const m = await sharp(buf).metadata();
  const W = m.width!, H = m.height!;
  let x0 = Math.max(0, Math.min(1, b.x0)), y0 = Math.max(0, Math.min(1, b.y0)), x1 = Math.max(0, Math.min(1, b.x1)), y1 = Math.max(0, Math.min(1, b.y1));
  if (x1 <= x0 || y1 <= y0) return null;
  if ((x1 - x0) * (y1 - y0) > 0.85) return null; // already fills the frame
  const px = (x1 - x0) * 0.06, py = (y1 - y0) * 0.06;
  x0 = Math.max(0, x0 - px); y0 = Math.max(0, y0 - py); x1 = Math.min(1, x1 + px); y1 = Math.min(1, y1 + py);
  const left = Math.round(x0 * W), top = Math.round(y0 * H), width = Math.max(8, Math.round((x1 - x0) * W)), height = Math.max(8, Math.round((y1 - y0) * H));
  const out = await sharp(buf).extract({ left, top, width: Math.min(width, W - left), height: Math.min(height, H - top) }).jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true });
  return out;
}

const hex = (h: string | null) => (h && /^#[0-9a-f]{6}$/i.test(h) ? h.toLowerCase() : null);
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

export async function processUpload(sb: SupabaseClient, uid: string, uploadId: string) {
  const { data: up } = await sb.from("uploads").select("*").eq("id", uploadId).single();
  if (!up || up.state === "done") return;
  await sb.from("uploads").update({ state: "processing", attempts: (up.attempts || 0) + 1, error: null }).eq("id", uploadId);
  try {
    const ex = await existingList(sb);
    let buf: Buffer | null = null, prompt = "", images;
    if (up.kind === "image") {
      const dl = await sb.storage.from(BUCKET).download(up.storage_path);
      if (dl.error) throw dl.error;
      buf = Buffer.from(await dl.data.arrayBuffer());
      const small = await sharp(buf).rotate().resize({ width: 1568, height: 1568, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
      images = [{ data: small.toString("base64"), media: "image/jpeg" as const }];
      prompt = `已有衣橱：\n${ex.text}\n\n${up.text_input ? `用户补充：${up.text_input}\n\n` : ""}请识别这张图片里的单品。`;
    } else if (up.kind === "link") {
      const found = await askWithSearch("你帮用户查商品信息。只报告搜索到的事实，查不到就说查不到，不要编造。", `用户发来一个商品链接：${up.text_input}\n请搜索并总结：品牌、商品名、型号/货号、颜色、材质成分、版型、尺码表（如有）、官方价格、来源网址。`);
      prompt = `已有衣橱：\n${ex.text}\n\n用户发来的商品链接：${up.text_input}\n联网查到的信息（来源：${found.urls.slice(0, 5).map((u) => u.url).join(" ")}）：\n${found.text}\n\n请据此建立衣橱记录；查到的信息 source=web。`;
    } else {
      prompt = `已有衣橱：\n${ex.text}\n\n用户的文字描述：${up.text_input}\n请据此建立衣橱记录（没有图片，颜色按描述推断）。`;
    }
    const out = await ask({ system: EXTRACT_SYSTEM, prompt, images, schema: ExtractResult, effort: "medium", maxTokens: 20000 });
    const ids: string[] = [];
    let n = 0;
    for (const x of out.items) {
      const cat = CAT[x.category];
      if (!cat) continue;
      const dup = x.duplicate_of ? ex.refs.get(x.duplicate_of.trim()) : undefined;
      let itemId = dup;
      if (!itemId) {
        const { data: it, error } = await sb.from("wardrobe_items").insert({
          user_id: uid, status: up.default_status || "owned", processing_state: "ready", category: cat.k, category_group: cat.g,
          name: x.name.slice(0, 80), brand: x.brand, series: x.series, model: x.model,
          color_main: hex(x.color_main), color_secondary: hex(x.color_secondary), color_name: x.color_name || colorName(x.color_main),
          size_label: x.size_label, price_amount: x.price_amount, price_currency: x.price_currency,
          purchase_date: x.purchase_date && /^\d{4}-\d{2}-\d{2}$/.test(x.purchase_date) ? x.purchase_date : null, purchase_channel: x.purchase_channel,
          style_tags: x.style_tags.slice(0, 6), occasions: x.occasions.slice(0, 6), seasons: x.seasons.filter((s) => "春夏秋冬".includes(s)),
          formality: clamp(Math.round(x.formality || 3), 1, 5), metal: x.metal, upload_id: uploadId,
        }).select("id").single();
        if (error) throw error;
        itemId = it.id as string;
        const attrs = [
          ...x.attributes.map((a) => ({ g: a.group, k: a.key, v: a.value, s: a.source, c: a.confidence })),
          { g: "color", k: "色温", v: x.color_temperature, s: "ai", c: 0.7 }, { g: "color", k: "饱和度", v: x.saturation, s: "ai", c: 0.7 },
          { g: "pairing", k: "搭配建议", v: x.pairing, s: "ai", c: 0.6 },
        ];
        const seen = new Set<string>();
        const rows = attrs.filter((a) => a.v && !seen.has(a.g + a.k) && seen.add(a.g + a.k)).map((a) => ({
          user_id: uid, item_id: itemId, attr_group: a.g, attr_key: a.k, value: String(a.v).slice(0, 300), source: a.s, confidence: clamp(Number(a.c) || 0.5, 0, 1),
        }));
        if (rows.length) await sb.from("item_attributes").insert(rows);
        if (x.measurements.length) await sb.from("item_measurements").insert(x.measurements.map((m) => ({
          user_id: uid, item_id: itemId, name: m.name, value_cm: m.value_cm, value_text: m.value_text, source: m.source, confidence: clamp(m.confidence || 0.5, 0, 1),
          priority: m.source === "confirmed" ? "P1" : m.source === "web" ? "P2" : "P5",
        })));
        if (x.price_amount != null) await sb.from("purchase_records").insert({ user_id: uid, item_id: itemId, amount: x.price_amount, currency: x.price_currency, purchased_on: x.purchase_date && /^\d{4}-\d{2}-\d{2}$/.test(x.purchase_date) ? x.purchase_date : null, channel: x.purchase_channel });
        if (up.kind === "link") await sb.from("item_sources").insert({ user_id: uid, item_id: itemId, url: up.text_input, kind: "link" });
      }
      if (buf && up.storage_path) {
        const hasImgs = dup ? ((await sb.from("item_images").select("id").eq("item_id", itemId)).data || []).length > 0 : false;
        const c = await crop(buf, x.bbox).catch(() => null);
        const imgs: Record<string, unknown>[] = [{ user_id: uid, item_id: itemId, kind: "original", storage_path: up.storage_path, is_primary: !c && !hasImgs }];
        if (c) {
          const path = `${uid}/items/${itemId}/crop-${uploadId.slice(0, 8)}-${n}.jpg`;
          const r = await sb.storage.from(BUCKET).upload(path, c.data, { contentType: "image/jpeg", upsert: true });
          if (!r.error) imgs.push({ user_id: uid, item_id: itemId, kind: "crop", storage_path: path, width: c.info.width, height: c.info.height, is_primary: !hasImgs });
        }
        // Studio cut-out on the server when the background is plain, so the item looks like a product shot right away.
        if (!hasImgs) {
          const cut = await studioCutout(c?.data ?? buf).catch(() => null);
          if (cut) {
            const cpath = `${uid}/items/${itemId}/cutout.png`;
            const r = await sb.storage.from(BUCKET).upload(cpath, cut, { contentType: "image/png", upsert: true });
            if (!r.error) { for (const m of imgs) m.is_primary = false; imgs.push({ user_id: uid, item_id: itemId, kind: "cutout", storage_path: cpath, is_primary: true }); }
          }
        }
        await sb.from("item_images").insert(imgs);
      }
      ids.push(itemId!); n++;
    }
    await sb.from("uploads").update({ state: ids.length ? "done" : "failed", result_item_ids: ids, error: ids.length ? null : (out.notes || "没有识别到商品") }).eq("id", uploadId);
    return { ids, notes: out.notes };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await sb.from("uploads").update({ state: "failed", error: msg.slice(0, 500) }).eq("id", uploadId);
    throw e;
  }
}

/** Process this user's queued (or stuck) uploads one by one. */
export async function drainQueue(sb: SupabaseClient, uid: string, budgetMs = 270_000) {
  const t0 = Date.now();
  const stale = new Date(Date.now() - 10 * 60_000).toISOString();
  for (;;) {
    if (Date.now() - t0 > budgetMs) break;
    const { data } = await sb.from("uploads").select("id,state,updated_at,attempts")
      .or(`state.eq.queued,and(state.eq.processing,updated_at.lt.${stale})`).lt("attempts", 3).order("created_at").limit(1);
    const next = data?.[0];
    if (!next) break;
    await processUpload(sb, uid, next.id).catch(() => {});
  }
}
