import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ExtractResult, LooksResult, ChatResult, MemoriesResult, ProfileResult } from "../src/lib/schemas";
for (const [n, s] of Object.entries({ ExtractResult, LooksResult, ChatResult, MemoriesResult, ProfileResult })) {
  const f = betaZodOutputFormat(s as never) as unknown as { schema: unknown };
  const txt = JSON.stringify(f.schema ?? f);
  console.log(n, "ok", txt.length, "bytes", /minimum|maximum|minLength/.test(txt) ? "HAS-BOUNDS" : "");
}
const sample = { items: [{ category: "shirt", name: "白色缎面衬衫", brand: null, series: null, model: null, bbox: { x0: 0.1, y0: 0.1, x1: 0.8, y1: 0.9 }, duplicate_of: null, color_main: "#f4f1ea", color_secondary: null, color_name: "米白", color_temperature: "暖", saturation: "低", size_label: "M", price_amount: 399, price_currency: "CNY", purchase_date: null, purchase_channel: "淘宝", style_tags: ["静奢"], occasions: ["约会"], seasons: ["春", "秋"], formality: 3, metal: null, attributes: [{ group: "material", key: "材质", value: "缎面", source: "ai", confidence: 0.7 }], measurements: [], pairing: "黑色垂坠西裤" }], notes: "识别到 1 件" };
console.log("parse:", ExtractResult.safeParse(sample).success);
