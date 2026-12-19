"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, useStore } from "@/lib/client/store";
import { supabaseBrowser } from "@/lib/supabase/client";
import { PageHead, Sheet, Spinner } from "@/components/ui";
import { CAT, CATS, GROUPS, METALS, SEASONS, STATUSES, STATUS_NAME, STYLE_TAGS } from "@/lib/taxonomy";
import { colorName, safeHex } from "@/lib/color";
import type { Attr } from "@/lib/types";

const SRC: Record<string, string> = { confirmed: "已确认", web: "网络检索", ai: "AI 推测", unknown: "未知" };
const IMGK: Record<string, string> = { cutout: "去背景", crop: "裁剪", original: "原图", onbody: "上身", sizechart: "尺码表" };
interface Meas { id: string; name: string; value_cm: number | null; value_text: string | null; source: string; confidence: number | null; priority: string | null }
interface Src { id: string; url: string | null; title: string | null; kind: string }

export default function ItemPage() {
  const { id } = useParams<{ id: string }>();
  const r = useRouter();
  const sb = supabaseBrowser();
  const { byId, refresh, url, want, loading } = useStore();
  const it = byId(id);
  const [attrs, setAttrs] = useState<Attr[]>([]);
  const [meas, setMeas] = useState<Meas[]>([]);
  const [srcs, setSrcs] = useState<Src[]>([]);
  const [img, setImg] = useState(0);
  const [edit, setEdit] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);

  const loadDetail = useCallback(async () => {
    const [a, m, s] = await Promise.all([
      sb.from("item_attributes").select("*").eq("item_id", id).order("attr_group"),
      sb.from("item_measurements").select("*").eq("item_id", id).order("created_at"),
      sb.from("item_sources").select("*").eq("item_id", id),
    ]);
    setAttrs((a.data || []) as Attr[]); setMeas((m.data || []) as Meas[]); setSrcs((s.data || []) as Src[]);
  }, [sb, id]);
  useEffect(() => { loadDetail(); }, [loadDetail]);
  const imgs = useMemo(() => (it ? [...it.item_images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary)) : []), [it]);
  useEffect(() => { want(imgs.map((m) => m.storage_path)); }, [imgs, want]);

  if (!it) return loading ? <Spinner /> : <main><PageHead back title="单品" /><p className="p-8 text-sm mute">这件单品不存在或已删除。</p></main>;
  const cur = imgs[img];

  async function enrich() {
    setBusy(true); setMsg("正在联网查这件商品，大约 30 秒…");
    try {
      const j = await api<{ matched: boolean; added?: number; measurements?: number }>(`/api/items/${id}/enrich`, {});
      setMsg(j.matched ? `找到了：补充了 ${j.added} 项属性、${j.measurements} 项尺寸。` : "没有找到确定的同款，信息没有改动。");
      await loadDetail(); await refresh();
    } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }
  async function restudio() {
    setBusy(true); setMsg("正在重新做白底商品图…");
    try {
      const j = await api<{ cut: number }>("/api/items/studio", { ids: [id], force: true });
      setMsg(j.cut ? "已换成新的白底商品图。" : "这张照片背景太杂，抠不干净。可以在上面切到“裁剪”或“原图”设为主图，或在纯色背景上重拍一张。");
      await refresh(); setImg(0);
    } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }
  async function setPrimary(imgId: string) {
    await sb.from("item_images").update({ is_primary: false }).eq("item_id", id);
    await sb.from("item_images").update({ is_primary: true }).eq("id", imgId);
    await refresh(); setImg(0);
  }
  async function del() {
    if (!sure) { setSure(true); return; }
    setBusy(true);
    const own = it!.item_images.filter((m) => m.storage_path.includes(`/items/${id}/`)).map((m) => m.storage_path);
    const originals = it!.item_images.filter((m) => m.kind === "original").map((m) => m.storage_path);
    const { data: shared } = originals.length ? await sb.from("item_images").select("storage_path").in("storage_path", originals).neq("item_id", id) : { data: [] };
    const orphan = originals.filter((p) => !(shared || []).some((s) => s.storage_path === p));
    await sb.from("wardrobe_items").delete().eq("id", id);
    if (own.length + orphan.length) await sb.storage.from("wardrobe").remove([...own, ...orphan]);
    await refresh(); r.replace("/wardrobe");
  }

  const groups = attrs.reduce<Record<string, Attr[]>>((m, a) => { (m[a.attr_group] ||= []).push(a); return m; }, {});
  const cpw = it.price_amount != null && it.wear_count > 0 ? (it.price_amount / it.wear_count).toFixed(0) : null;

  return (
    <main>
      <PageHead back en={CAT[it.category]?.en} title={CAT[it.category]?.n || "单品"} right={<button className="text-sm underline underline-offset-4" onClick={() => setEdit(true)}>编辑</button>} />
      <div className="relative plate aspect-square">
        {cur && url(cur.storage_path) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url(cur.storage_path)} alt={it.name} className="absolute inset-0 w-full h-full object-contain p-[6%]" />
        ) : <div className="absolute inset-0 flex items-center justify-center"><span className="w-24 h-24 rounded-full" style={{ background: safeHex(it.color_main) }} /></div>}
      </div>
      {imgs.length > 0 && (
        <div className="px-5 pt-3 flex items-center gap-4 text-xs scroll-x">
          {imgs.length > 1 && imgs.map((m, i) => (
            <button key={m.id} onClick={() => setImg(i)} className="tab" aria-pressed={i === img}>{IMGK[m.kind] || m.kind}{m.is_primary ? " · 主图" : ""}</button>
          ))}
          {cur && !cur.is_primary
            ? <button className="text-xs underline ml-auto shrink-0" onClick={() => setPrimary(cur.id)}>设为主图</button>
            : <button className="text-xs underline ml-auto shrink-0" disabled={busy} onClick={restudio}>重做白底图</button>}
        </div>
      )}

      <section className="px-5 pt-6">
        {it.brand && <p className="eyebrow">{it.brand}</p>}
        <h1 className="display text-[16px] leading-snug mt-1">{it.name}</h1>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <span className="flex items-center gap-2"><span className="w-3.5 h-3.5 border hair" style={{ background: safeHex(it.color_main) }} />{it.color_name || colorName(it.color_main)}</span>
          {it.size_label && <span>尺码 {it.size_label}</span>}
          {it.status !== "owned" && <span className="accent">{STATUS_NAME[it.status]}</span>}
        </div>
        {!!it.style_tags.length && <p className="text-sm mute mt-3">{it.style_tags.join(" · ")}</p>}
        <div className="grid grid-cols-2 gap-3 mt-6">
          <Link href={`/stylist/studio?pin=${it.id}`} className="btn btn-solid">一键搭配</Link>
          <button className="btn btn-ghost" disabled={busy} onClick={enrich}>联网补全信息</button>
        </div>
        {msg && <p className="text-sm mt-3" role="status">{msg}</p>}
      </section>

      <details className="mx-5 mt-8 border-t hair">
        <summary className="py-4 text-sm cursor-pointer flex justify-between"><span>AI 分析详情</span><span className="mute">{attrs.length} 项</span></summary>
        <div className="pb-6 space-y-5 text-sm">
          {Object.entries(groups).map(([g, list]) => (
            <div key={g}>{list.map((a) => (
              <div key={a.id} className="grid grid-cols-[88px_1fr] gap-3 py-1.5 border-b hair">
                <span className="mute">{a.attr_key}</span>
                <span>{a.value}<span className="text-[11px] mute ml-2">{SRC[a.source] || a.source}{a.source === "ai" && a.confidence != null ? ` ${Math.round(a.confidence * 100)}%` : ""}</span></span>
              </div>
            ))}</div>
          ))}
          {meas.length > 0 && (
            <div><p className="eyebrow mb-2">尺寸</p>{meas.map((m) => (
              <div key={m.id} className="grid grid-cols-[88px_1fr] gap-3 py-1.5 border-b hair">
                <span className="mute">{m.name}</span>
                <span>{m.value_cm != null ? `${m.value_cm} cm` : m.value_text}<span className="text-[11px] mute ml-2">{SRC[m.source] || m.source}{m.priority ? ` · ${m.priority}` : ""}</span></span>
              </div>
            ))}</div>
          )}
          <div>
            <p className="eyebrow mb-2">购买与使用</p>
            {[["价格", it.price_amount != null ? `${it.price_amount} ${it.price_currency || ""}` : "—"], ["购买日期", it.purchase_date || "—"], ["渠道", it.purchase_channel || "—"],
              ["穿着次数", String(it.wear_count)], ["最近穿着", it.last_worn_on || "—"], ["单次穿着成本", cpw ? `${cpw} ${it.price_currency || ""}` : "—"],
              ["季节", it.seasons.join("") || "四季"], ["正式度", it.formality ? `${it.formality}/5` : "—"], ["金属色", it.metal || "—"]].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[88px_1fr] gap-3 py-1.5 border-b hair"><span className="mute">{k}</span><span>{v}</span></div>
            ))}
          </div>
          {srcs.length > 0 && <div><p className="eyebrow mb-2">来源</p>{srcs.map((s) => s.url && /^https?:\/\//.test(s.url) ? <a key={s.id} href={s.url} target="_blank" rel="noreferrer" className="block underline truncate py-1">{s.title || s.url}</a> : null)}</div>}
        </div>
      </details>

      <div className="px-5 py-10">
        <button className="text-sm accent underline" disabled={busy} onClick={del}>{sure ? "再点一次，永久删除这件和它的照片" : "删除这件单品"}</button>
      </div>

      <EditSheet open={edit} onClose={() => setEdit(false)} item={it} onSaved={async () => { setEdit(false); await refresh(); }} />
    </main>
  );
}

function EditSheet({ open, onClose, item, onSaved }: { open: boolean; onClose: () => void; item: NonNullable<ReturnType<ReturnType<typeof useStore>["byId"]>>; onSaved: () => void }) {
  const [f, setF] = useState(item);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) setF(item); }, [open, item]);
  const set = (k: string, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const tog = (k: "style_tags" | "seasons", v: string) => set(k, (f[k] as string[]).includes(v) ? (f[k] as string[]).filter((x) => x !== v) : [...(f[k] as string[]), v]);
  async function save() {
    const c = CAT[f.category];
    const { error } = await supabaseBrowser().from("wardrobe_items").update({
      name: f.name, brand: f.brand || null, category: f.category, category_group: c.g, status: f.status, color_main: f.color_main, color_name: colorName(f.color_main),
      size_label: f.size_label || null, price_amount: f.price_amount === null || (f.price_amount as unknown) === "" ? null : Number(f.price_amount), price_currency: f.price_currency || null,
      purchase_date: f.purchase_date || null, purchase_channel: f.purchase_channel || null, style_tags: f.style_tags, seasons: f.seasons, formality: f.formality, metal: f.metal || null,
    }).eq("id", item.id);
    if (error) setErr(error.message); else onSaved();
  }
  const row = "grid gap-1 mb-4"; const lab = "text-xs mute";
  return (
    <Sheet open={open} onClose={onClose} title="编辑单品">
      <label className={row}><span className={lab}>名称</span><input className="field" value={f.name} onChange={(e) => set("name", e.target.value)} /></label>
      <label className={row}><span className={lab}>品牌</span><input className="field" value={f.brand || ""} onChange={(e) => set("brand", e.target.value)} /></label>
      <label className={row}><span className={lab}>分类</span>
        <select className="field" value={f.category} onChange={(e) => set("category", e.target.value)}>
          {GROUPS.map((g) => <optgroup key={g.k} label={g.n}>{CATS.filter((c) => c.g === g.k).map((c) => <option key={c.k} value={c.k}>{c.p} · {c.n}</option>)}</optgroup>)}
        </select></label>
      <label className={row}><span className={lab}>状态</span>
        <select className="field" value={f.status} onChange={(e) => set("status", e.target.value)}>{STATUSES.map((s) => <option key={s.k} value={s.k}>{s.n}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-3">
        <label className={row}><span className={lab}>主色</span><input type="color" className="field p-1" value={safeHex(f.color_main)} onChange={(e) => set("color_main", e.target.value)} /></label>
        <label className={row}><span className={lab}>尺码</span><input className="field" value={f.size_label || ""} onChange={(e) => set("size_label", e.target.value)} /></label>
        <label className={row}><span className={lab}>价格</span><input className="field" inputMode="decimal" value={f.price_amount ?? ""} onChange={(e) => set("price_amount", e.target.value)} /></label>
        <label className={row}><span className={lab}>币种</span><input className="field" placeholder="USD / CNY / EUR" value={f.price_currency || ""} onChange={(e) => set("price_currency", e.target.value.toUpperCase())} /></label>
        <label className={row}><span className={lab}>购买日期</span><input type="date" className="field" value={f.purchase_date || ""} onChange={(e) => set("purchase_date", e.target.value)} /></label>
        <label className={row}><span className={lab}>渠道</span><input className="field" value={f.purchase_channel || ""} onChange={(e) => set("purchase_channel", e.target.value)} /></label>
      </div>
      <div className={row}><span className={lab}>季节（不选表示四季）</span><div className="flex flex-wrap gap-2">{SEASONS.map((s) => <Chip key={s} on={f.seasons.includes(s)} onClick={() => tog("seasons", s)}>{s}</Chip>)}</div></div>
      <div className={row}><span className={lab}>风格</span><div className="flex flex-wrap gap-2">{[...new Set([...STYLE_TAGS, ...f.style_tags])].map((s) => <Chip key={s} on={f.style_tags.includes(s)} onClick={() => tog("style_tags", s)}>{s}</Chip>)}</div></div>
      <label className={row}><span className={lab}>正式度 {f.formality ?? 3}/5</span><input type="range" min={1} max={5} value={f.formality ?? 3} onChange={(e) => set("formality", Number(e.target.value))} /></label>
      <div className={row}><span className={lab}>金属色</span><div className="flex flex-wrap gap-2">{METALS.map((m) => <Chip key={m} on={f.metal === m} onClick={() => set("metal", f.metal === m ? null : m)}>{m}</Chip>)}</div></div>
      {err && <p className="text-sm accent mb-3">{err}</p>}
      <button className="btn btn-solid w-full mb-4" onClick={save}>保存</button>
    </Sheet>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={on} className={`h-9 px-3 text-[13px] border ${on ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)]" : "hair"}`}>{children}</button>;
}
