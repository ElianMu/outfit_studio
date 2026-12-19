import { requireUser } from "@/lib/supabase/server";
import { studioCutout } from "@/lib/server/studio";
import { bad, ok } from "@/lib/server/http";

export const maxDuration = 300;
const BUCKET = "wardrobe";

type Img = { id: string; kind: string; storage_path: string; is_primary: boolean };

/**
 * Re-make the white "studio" product shot for existing items.
 * Body: { ids?: string[], force?: boolean, after?: string }
 * - without force: only items that have photos but no cut-out yet (batch, resumable via `after`)
 * - with force: re-cut the given items even if they already have a cut-out
 * Items whose background is too busy for the server are left for the in-browser model.
 */
export async function POST(req: Request) {
  const u = await requireUser(); if (!u) return bad("unauthorized", 401);
  const uid = u.user.id;
  const body = await req.json().catch(() => ({})) as { ids?: string[]; force?: boolean; after?: string };
  let q = u.sb.from("wardrobe_items").select("id, item_images(id,kind,storage_path,is_primary)").order("id").limit(12);
  if (body.ids?.length) q = q.in("id", body.ids.slice(0, 12));
  else if (body.after) q = q.gt("id", body.after);
  const { data, error } = await q;
  if (error) return bad(error.message, 500);
  const items = (data || []) as { id: string; item_images: Img[] }[];

  let cut = 0, skipped = 0, busy = 0;
  const failedIds: string[] = [];
  for (const it of items) {
    const imgs = it.item_images || [];
    const old = imgs.filter((m) => m.kind === "cutout");
    if (!imgs.length || (old.length && !body.force)) { skipped++; continue; }
    const src = imgs.find((m) => m.kind === "crop") || imgs.find((m) => m.kind === "original") || imgs.find((m) => m.kind !== "cutout");
    if (!src) { skipped++; continue; }
    const dl = await u.sb.storage.from(BUCKET).download(src.storage_path);
    if (dl.error) { busy++; failedIds.push(it.id); continue; }
    const png = await studioCutout(Buffer.from(await dl.data.arrayBuffer())).catch(() => null);
    if (!png) { busy++; failedIds.push(it.id); continue; }
    const path = `${uid}/items/${it.id}/cutout-${Date.now().toString(36)}.png`;
    const up = await u.sb.storage.from(BUCKET).upload(path, png, { contentType: "image/png", upsert: true });
    if (up.error) { busy++; failedIds.push(it.id); continue; }
    if (old.length) {
      await u.sb.from("item_images").delete().in("id", old.map((m) => m.id));
      await u.sb.storage.from(BUCKET).remove(old.map((m) => m.storage_path).filter((p) => p.includes(`/items/${it.id}/`)));
    }
    await u.sb.from("item_images").update({ is_primary: false }).eq("item_id", it.id);
    await u.sb.from("item_images").insert({ user_id: uid, item_id: it.id, kind: "cutout", storage_path: path, is_primary: true });
    cut++;
  }
  const last = items.length ? items[items.length - 1].id : null;
  return ok({ cut, skipped, busy, failedIds, next: !body.ids?.length && items.length === 12 ? last : null });
}
