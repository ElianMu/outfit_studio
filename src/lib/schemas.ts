import { z } from "zod/v4";
import { CATS } from "./taxonomy";

const catKeys = CATS.map((c) => c.k) as [string, ...string[]];
export const SourceEnum = z.enum(["confirmed", "web", "ai", "unknown"]);

export const ExtractedItem = z.object({
  category: z.enum(catKeys),
  name: z.string().describe("简短中文商品名，如 白色缎面衬衫"),
  brand: z.string().nullable().describe("只有在图片里清楚可见时才填，否则 null"),
  series: z.string().nullable(),
  model: z.string().nullable().describe("货号/型号，可见才填"),
  bbox: z.object({ x0: z.number(), y0: z.number(), x1: z.number(), y1: z.number() }).describe("该商品在图片中的位置，0-1 归一化坐标，左上为 0,0"),
  duplicate_of: z.string().nullable().describe("若与衣橱里已有单品是同一件，填它的 ref（如 i3），否则 null"),
  color_main: z.string().describe("主色十六进制 #rrggbb"),
  color_secondary: z.string().nullable(),
  color_name: z.string(),
  color_temperature: z.enum(["冷", "暖", "中性"]),
  saturation: z.enum(["低", "中", "高"]),
  size_label: z.string().nullable().describe("用户购买的尺码，只有截图里可见才填"),
  price_amount: z.number().nullable().describe("只有截图里可见实付价/标价才填"),
  price_currency: z.string().nullable(),
  purchase_date: z.string().nullable().describe("YYYY-MM-DD，可见才填"),
  purchase_channel: z.string().nullable(),
  style_tags: z.array(z.string()),
  occasions: z.array(z.string()),
  seasons: z.array(z.string()),
  formality: z.number().describe("1-5"),
  metal: z.string().nullable().describe("首饰/五金的金属色：金/银/玫瑰金/黑金属；不适用为 null"),
  attributes: z.array(z.object({
    group: z.string().describe("material|texture|fit|cut|structure|fabric|length|rise|leg|hem|toe|sole|heel|shaft|volume|size_feel|detail|presence|other"),
    key: z.string().describe("中文属性名，如 材质、版型、肩型、裤型、鞋头"),
    value: z.string(),
    source: SourceEnum,
    confidence: z.number().describe("0-1"),
  })),
  measurements: z.array(z.object({ name: z.string(), value_cm: z.number().nullable(), value_text: z.string().nullable(), source: SourceEnum, confidence: z.number() })),
  pairing: z.string().describe("一两句：适合搭配的颜色、材质和单品"),
});
export const ExtractResult = z.object({
  items: z.array(ExtractedItem),
  notes: z.string().describe("对用户说的一句话：识别到了什么，或为什么没识别到"),
});
export type Extracted = z.infer<typeof ExtractedItem>;

export const ScoreSet = z.object({
  color: z.number(), proportion: z.number(), style: z.number(), material: z.number(), accessory: z.number(), context: z.number(), personal: z.number(),
});
export const Look = z.object({
  name: z.string(),
  style_tags: z.array(z.string()),
  item_refs: z.array(z.string()).describe("只能用衣橱清单里的 ref，如 i3"),
  scores: ScoreSet.describe("每项 0-100"),
  summary: z.string(),
  why: z.array(z.string()),
  strengths: z.array(z.string()),
  risks: z.array(z.string()),
  styling: z.array(z.string()).describe("具体穿法：塞不塞衣摆、扣几颗、袖子、外套开合、项链内外、戒指戴哪只手、手镯腕表分配、裤脚等"),
  swaps: z.array(z.object({ ref: z.string(), alternatives: z.array(z.string()), note: z.string() })),
});
export const LooksResult = z.object({ looks: z.array(Look), notes: z.string() });
export type LookT = z.infer<typeof Look>;

export const MemoryOut = z.object({ kind: z.enum(["preference", "fit", "avoid", "habit", "item_note"]), content: z.string(), item_ref: z.string().nullable() });
export const ChatResult = z.object({
  reply: z.string().describe("给用户的回答，中文，自然口吻，可分段"),
  item_refs: z.array(z.string()).describe("回答里提到的衣橱单品 ref"),
  looks: z.array(Look).describe("如果这轮给出了完整穿搭方案，放在这里；否则空数组"),
  memories: z.array(MemoryOut).describe("用户这轮透露的长期偏好/合身反馈/习惯，值得以后记住的；没有就空数组"),
});
export const MemoriesResult = z.object({ memories: z.array(MemoryOut) });

export const ProfileResult = z.object({
  display_name: z.string().nullable(), gender: z.string().nullable(), city: z.string().nullable(), usual_size: z.string().nullable(),
  height_cm: z.number().nullable(), weight_kg: z.number().nullable(), waist_cm_min: z.number().nullable(), waist_cm_max: z.number().nullable(),
  shoe_eu: z.string().nullable(), shoe_us: z.string().nullable(),
  colors: z.array(z.string()), cuts: z.array(z.string()), fabrics: z.array(z.string()), trousers: z.array(z.string()),
  aesthetics: z.array(z.string()), goals: z.array(z.string()), avoid: z.array(z.string()),
});
