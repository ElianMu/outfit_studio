import { requireUser } from "@/lib/supabase/server";
import { bad } from "@/lib/server/http";

const TABLES = ["user_profiles", "body_measurements", "style_preferences", "user_memories", "wardrobe_items", "item_images", "item_attributes", "item_measurements", "item_sources", "purchase_records", "outfits", "outfit_feedback", "wear_history", "conversations", "messages"];

function csv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => { const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
}

export async function GET(req: Request) {
  const u = await requireUser(); if (!u) return bad("unauthorized", 401);
  const fmt = new URL(req.url).searchParams.get("format") || "json";
  if (fmt === "csv") {
    const { data } = await u.sb.from("wardrobe_items").select("*").order("created_at");
    return new Response("\ufeff" + csv(data || []), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="vestiaire-wardrobe.csv"` } });
  }
  const out: Record<string, unknown> = { exported_at: new Date().toISOString() };
  for (const t of TABLES) out[t] = (await u.sb.from(t).select("*")).data || [];
  return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="vestiaire-export.json"` } });
}
