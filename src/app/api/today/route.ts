import { requireUser } from "@/lib/supabase/server";
import { loadContext } from "@/lib/server/context";
import { generateLooks } from "@/lib/server/stylist";
import { getWeather, geocode } from "@/lib/weather";
import { bad, errMsg, ok } from "@/lib/server/http";
import type { Weather } from "@/lib/types";

export const maxDuration = 300;

async function weatherFor(sb: Awaited<ReturnType<typeof requireUser>>) {
  const { data: p } = await sb!.sb.from("user_profiles").select("city,latitude,longitude").eq("user_id", sb!.user.id).maybeSingle();
  const city = p?.city || process.env.DEFAULT_CITY || "New York";
  let lat = p?.latitude, lon = p?.longitude;
  if (p?.city && (lat == null || lon == null)) {
    try { const g = await geocode(p.city); lat = g.lat; lon = g.lon; await sb!.sb.from("user_profiles").update({ latitude: lat, longitude: lon, timezone: g.timezone }).eq("user_id", sb!.user.id); } catch { /* fall back to name lookup */ }
  }
  return getWeather(city, lat, lon);
}

// GET: today's weather + today's looks (generated once per day, then cached).
export async function GET(req: Request) {
  const u = await requireUser(); if (!u) return bad("unauthorized", 401);
  const day = new URL(req.url).searchParams.get("day");
  let weather: Weather | null = null, werr: string | null = null;
  try { weather = await weatherFor(u); } catch (e) { werr = errMsg(e); }
  const today = weather?.date || day || new Date().toISOString().slice(0, 10);
  const { data: brief } = await u.sb.from("daily_briefs").select("*").eq("day", today).maybeSingle();
  let outfits: unknown[] = [];
  if (brief?.outfit_ids?.length) {
    const { data } = await u.sb.from("outfits").select("*").in("id", brief.outfit_ids);
    outfits = (data || []).sort((a, b) => brief.outfit_ids.indexOf(a.id) - brief.outfit_ids.indexOf(b.id));
  }
  return ok({ weather, weatherError: werr, day: today, plan: brief?.plan ?? null, outfits, generated: Boolean(brief) });
}

// POST: (re)generate today's looks. Body: {occasion?, plan?, count?}
export async function POST(req: Request) {
  const u = await requireUser(); if (!u) return bad("unauthorized", 401);
  const body = await req.json().catch(() => ({})) as { occasion?: string; plan?: string; count?: number };
  try {
    const weather = await weatherFor(u).catch(() => null);
    const ctx = await loadContext(u.sb, u.user.id);
    const { outfits, notes } = await generateLooks(u.sb, u.user.id, ctx, { count: body.count ?? 4, occasion: body.occasion, plan: body.plan, weather }, "today");
    const day = weather?.date || new Date().toISOString().slice(0, 10);
    await u.sb.from("daily_briefs").upsert({ user_id: u.user.id, day, weather, outfit_ids: outfits.map((o) => o.id), plan: body.plan ?? null });
    return ok({ weather, outfits, notes, day });
  } catch (e) { return bad(errMsg(e), 500); }
}
