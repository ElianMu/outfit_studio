import { after } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { drainQueue } from "@/lib/server/process";
import { bad, ok } from "@/lib/server/http";

export const maxDuration = 300;

// POST: register uploads (files are already in Storage), then process them in the background.
export async function POST(req: Request) {
  const u = await requireUser(); if (!u) return bad("unauthorized", 401);
  const body = await req.json() as { entries: { kind: "image" | "text" | "link"; storage_path?: string; text?: string }[]; status?: string; note?: string };
  const status = ["owned", "want", "ordered", "transit"].includes(body.status || "") ? body.status : "owned";
  const rows = (body.entries || []).slice(0, 40).map((e) => ({
    user_id: u.user.id, kind: e.kind, storage_path: e.kind === "image" ? e.storage_path : null,
    text_input: e.kind === "image" ? (body.note || null) : (e.text || "").slice(0, 2000), default_status: status,
  })).filter((r) => (r.kind === "image" ? r.storage_path?.startsWith(u.user.id + "/") : r.text_input));
  if (!rows.length) return bad("没有可处理的内容");
  const { data, error } = await u.sb.from("uploads").insert(rows).select("id");
  if (error) return bad(error.message, 500);
  after(() => drainQueue(u.sb, u.user.id));
  return ok({ ids: data.map((d) => d.id) });
}

export async function GET() {
  const u = await requireUser(); if (!u) return bad("unauthorized", 401);
  const { data } = await u.sb.from("uploads").select("id,kind,state,error,result_item_ids,created_at,text_input").order("created_at", { ascending: false }).limit(30);
  return ok({ uploads: data || [] });
}
