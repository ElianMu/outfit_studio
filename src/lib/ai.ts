import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";

export const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
let _client: Anthropic | null = null;
export const claude = () => (_client ??= new Anthropic());

type Effort = "low" | "medium" | "high";
type ImgMedia = "image/jpeg" | "image/png" | "image/webp" | "image/gif";
export interface ImgIn { data: string; media: ImgMedia }

/** One structured-output call. Server-side refusal fallback is on (falls back to another model if this one declines). */
export async function ask<T extends z.ZodType>(opts: {
  system: string; prompt: string; schema: T; images?: ImgIn[]; effort?: Effort; maxTokens?: number;
  history?: { role: "user" | "assistant"; content: string }[];
}): Promise<z.infer<T>> {
  const userContent: Anthropic.Beta.BetaContentBlockParam[] = [
    ...(opts.images || []).map((im) => ({ type: "image" as const, source: { type: "base64" as const, media_type: im.media, data: im.data } })),
    { type: "text" as const, text: opts.prompt },
  ];
  const res = await claude().beta.messages.parse({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
    output_config: { effort: opts.effort ?? "medium", format: betaZodOutputFormat(opts.schema) },
    messages: [...(opts.history || []), { role: "user", content: userContent }],
  });
  if (res.stop_reason === "refusal") throw new Error("模型拒绝了这次请求");
  if (!res.parsed_output) throw new Error("AI 返回的格式不对，请重试");
  return res.parsed_output as z.infer<T>;
}

/** Free-text call with Anthropic's web search tool (Phase 2: product lookup). */
export async function askWithSearch(system: string, prompt: string, maxUses = 4) {
  const res = await claude().beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    output_config: { effort: "medium" },
    tools: [{ type: "web_search_20260318", name: "web_search", max_uses: maxUses }],
    messages: [{ role: "user", content: prompt }],
  });
  const text = res.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("\n");
  const urls: { url: string; title: string }[] = [];
  for (const b of res.content) {
    if (b.type === "web_search_tool_result" && Array.isArray((b as { content: unknown }).content)) {
      for (const r of (b as unknown as { content: { url: string; title: string }[] }).content) if (r.url) urls.push({ url: r.url, title: r.title });
    }
  }
  return { text, urls };
}

export function parseLooseJson(text: string): unknown {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fence ? fence[1] : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  return JSON.parse(body);
}
