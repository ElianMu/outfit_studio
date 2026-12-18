import { requireUser } from "@/lib/supabase/server";
import { loadContext } from "@/lib/server/context";
import { generateLooks } from "@/lib/server/stylist";
import { getWeather } from "@/lib/weather";
import { bad, errMsg, ok } from "@/lib/server/http";

export const maxDuration = 300;

// Outfit Studio: full-auto, pinned items, or partial replacement.
export async function POST(req: Request) {
  const u = await requireUser(); if (!u) return bad("unauthorized", 401);
  const b = await req.json() as {
    count?: number; occasion?: string; note?: string; pinned?: string[]; base?: Record<string, string>; replaceSlots?: string[]; keep?: string[]; useWeather?: boolean;
  };
  try {
    let weather = null;
    if (b.useWeather !== false) {
      const { data: p } = await u.sb.from("user_profiles").select("city,latitude,longitude").eq("user_id", u.user.id).maybeSingle();
      weather = await getWeather(p?.city || process.env.DEFAULT_CITY || "New York", p?.latitude, p?.longitude).catch(() => null);
    }
    const ctx = await loadContext(u.sb, u.user.id);
    const r = await generateLooks(u.sb, u.user.id, ctx, { ...b, weather }, b.replaceSlots?.length ? "replace" : b.pinned?.length ? "pinned" : "studio");
    return ok(r);
  } catch (e) { return bad(errMsg(e), 500); }
}
