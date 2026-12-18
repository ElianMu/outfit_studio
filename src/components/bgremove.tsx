"use client";
import { useEffect, useRef } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useStore } from "@/lib/client/store";

export const BG_KEY = "vestiaire.autoCutout";

/**
 * Background removal runs in the browser (open-source model, no API cost).
 * While the app is open it quietly makes a transparent cut-out for every item that has a photo but no cut-out yet.
 */
export function BackgroundRemover() {
  const { items, uid, refresh } = useStore();
  const running = useRef(false);
  const failed = useRef(new Set<string>());
  useEffect(() => {
    if (!uid || running.current) return;
    if (typeof window === "undefined" || localStorage.getItem(BG_KEY) === "off") return;
    const todo = items.filter((i) => i.item_images.length && !i.item_images.some((m) => m.kind === "cutout") && !failed.current.has(i.id));
    if (!todo.length) return;
    running.current = true;
    (async () => {
      const sb = supabaseBrowser();
      const { removeBackground } = await import("@imgly/background-removal");
      for (const it of todo.slice(0, 6)) {
        const src = it.item_images.find((m) => m.kind === "crop") || it.item_images.find((m) => m.is_primary) || it.item_images[0];
        try {
          const dl = await sb.storage.from("wardrobe").download(src.storage_path);
          if (dl.error) throw dl.error;
          const png = await removeBackground(dl.data, { output: { format: "image/png" } });
          const path = `${uid}/items/${it.id}/cutout.png`;
          const up = await sb.storage.from("wardrobe").upload(path, png, { contentType: "image/png", upsert: true });
          if (up.error) throw up.error;
          await sb.from("item_images").update({ is_primary: false }).eq("item_id", it.id);
          await sb.from("item_images").insert({ user_id: uid, item_id: it.id, kind: "cutout", storage_path: path, is_primary: true });
        } catch { failed.current.add(it.id); }
      }
      running.current = false;
      refresh();
    })();
  }, [items, uid, refresh]);
  return null;
}
