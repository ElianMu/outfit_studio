"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Item, ItemImage } from "@/lib/types";

export type ItemFull = Item & { item_images: ItemImage[] };
export interface UploadRow { id: string; kind: string; state: string; error: string | null; result_item_ids: string[]; created_at: string; text_input: string | null }

interface Store {
  uid: string | null; items: ItemFull[]; loading: boolean; uploads: UploadRow[];
  refresh: () => Promise<void>; refreshUploads: () => Promise<void>;
  byId: (id: string) => ItemFull | undefined; url: (path?: string | null) => string | undefined; want: (paths: string[]) => void;
}
const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

export function primaryImage(it?: ItemFull) {
  if (!it?.item_images?.length) return undefined;
  const imgs = it.item_images;
  return imgs.find((i) => i.is_primary) || imgs.find((i) => i.kind === "cutout") || imgs.find((i) => i.kind === "crop") || imgs[0];
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const sb = supabaseBrowser();
  const [uid, setUid] = useState<string | null>(null);
  const [items, setItems] = useState<ItemFull[]>([]);
  const [uploads, setUploads] = useState<UploadRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const pending = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    const { data, error } = await sb.from("wardrobe_items").select("*, item_images(*)").order("created_at", { ascending: false });
    if (!error) setItems((data || []) as ItemFull[]);
    setLoading(false);
  }, [sb]);
  const refreshUploads = useCallback(async () => {
    const { data } = await sb.from("uploads").select("id,kind,state,error,result_item_ids,created_at,text_input").order("created_at", { ascending: false }).limit(30);
    setUploads((data || []) as UploadRow[]);
  }, [sb]);

  useEffect(() => {
    sb.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null));
    refresh(); refreshUploads();
    fetch("/api/uploads/process", { method: "POST", body: "{}" }).catch(() => {}); // resume queued work
  }, [sb, refresh, refreshUploads]);

  // While anything is processing, poll so new items appear by themselves.
  const busy = uploads.some((u) => u.state === "queued" || u.state === "processing");
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(async () => { await refreshUploads(); await refresh(); }, 5000);
    return () => clearInterval(t);
  }, [busy, refresh, refreshUploads]);

  const want = useCallback((paths: string[]) => {
    let added = false;
    for (const p of paths) if (p && !urls[p] && !pending.current.has(p)) { pending.current.add(p); added = true; }
    if (!added || timer.current) return;
    timer.current = setTimeout(async () => {
      timer.current = null;
      const batch = [...pending.current]; pending.current.clear();
      const { data } = await sb.storage.from("wardrobe").createSignedUrls(batch, 60 * 60 * 6);
      const next: Record<string, string> = {};
      for (const d of data || []) if (d.signedUrl && d.path) next[d.path] = d.signedUrl;
      setUrls((u) => ({ ...u, ...next }));
    }, 30);
  }, [sb, urls]);

  const map = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const value: Store = {
    uid, items, loading, uploads, refresh, refreshUploads,
    byId: (id) => map.get(id), url: (p) => (p ? urls[p] : undefined), want,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export async function api<T = unknown>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  const r = await fetch(path, { method, headers: body === undefined ? undefined : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `请求失败（${r.status}）`);
  return j as T;
}

export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
