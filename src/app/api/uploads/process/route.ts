import { after } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { drainQueue } from "@/lib/server/process";
import { bad, ok } from "@/lib/server/http";

export const maxDuration = 300;

// Resume anything still queued (called when the app opens). Optional {retry: id} re-queues a failed upload.
export async function POST(req: Request) {
  const u = await requireUser(); if (!u) return bad("unauthorized", 401);
  const body = await req.json().catch(() => ({})) as { retry?: string };
  if (body.retry) await u.sb.from("uploads").update({ state: "queued", attempts: 0, error: null }).eq("id", body.retry);
  after(() => drainQueue(u.sb, u.user.id));
  return ok({ started: true });
}
