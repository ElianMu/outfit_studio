"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, todayStr, useStore } from "@/lib/client/store";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Collage, ItemThumb, LookCard, PageHead, ScoreBars, Sheet, Spinner, slotLabel } from "@/components/ui";
import { IHeart, ISwap } from "@/components/icons";
import { CAT, SLOTS } from "@/lib/taxonomy";
import type { Outfit } from "@/lib/types";

export default function LookPage() {
  const { id } = useParams<{ id: string }>();
  const sb = supabaseBrowser();
  const { byId, items } = useStore();
  const [o, setO] = useState<Outfit | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [fb, setFb] = useState<"like" | "dislike" | "wear" | null>(null);
  const [note, setNote] = useState("");
  const [swapSlot, setSwapSlot] = useState<string | null>(null);
  const [replace, setReplace] = useState<string[]>([]);
  const [alts, setAlts] = useState<Outfit[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => { const { data } = await sb.from("outfits").select("*").eq("id", id).maybeSingle(); setO(data as Outfit); }, [sb, id]);
  useEffect(() => { load(); }, [load]);
  if (!o) return <Spinner />;

  const entries = SLOTS.filter((s) => o.slots[s.k]).map((s) => ({ slot: s.k, item: byId(o.slots[s.k]) }));
  const prices = entries.reduce<Record<string, number>>((m, e) => { if (e.item?.price_amount != null) { const c = e.item.price_currency || "?"; m[c] = (m[c] || 0) + Number(e.item.price_amount); } return m; }, {});
  const priced = entries.filter((e) => e.item?.price_amount != null).length;
  const a = o.analysis || {};

  async function favorite() {
    const next = !o!.is_favorite; setO({ ...o!, is_favorite: next });
    await api("/api/feedback", { outfit_id: o!.id, kind: next ? "favorite" : "unfavorite" });
  }
  async function sendFeedback() {
    if (!fb) return;
    setBusy(true);
    try {
      const r = await api<{ saved: string[] }>("/api/feedback", { outfit_id: o!.id, kind: fb, note: note.trim() || undefined, worn_on: todayStr() });
      setMsg(fb === "wear" ? "已记录今天穿这套。" : "收到。" + (r.saved.length ? ` 已记住：${r.saved.join("；")}` : ""));
    } catch (e) { setMsg((e as Error).message); }
    setFb(null); setNote(""); setBusy(false);
  }
  async function manualSwap(slot: string, itemId: string | null) {
    const slots = { ...o!.slots }; const old = slots[slot];
    if (itemId) slots[slot] = itemId; else delete slots[slot];
    await sb.from("outfits").update({ slots, analysis: { ...a, edited: true } }).eq("id", o!.id);
    await sb.from("outfit_items").delete().eq("outfit_id", o!.id).eq("slot", slot);
    if (itemId) await sb.from("outfit_items").insert({ outfit_id: o!.id, item_id: itemId, slot, user_id: (await sb.auth.getUser()).data.user!.id });
    api("/api/feedback", { outfit_id: o!.id, kind: "swap", payload: { slot, from: old, to: itemId } }).catch(() => {});
    setSwapSlot(null); load();
  }
  async function aiReplace() {
    setBusy(true); setMsg("正在为选中的部位找替换方案…"); setAlts([]);
    try {
      const r = await api<{ outfits: Outfit[] }>("/api/looks", { base: o!.slots, replaceSlots: replace, keep: Object.entries(o!.slots).filter(([s]) => !replace.includes(s)).map(([, v]) => v), count: 3, occasion: (o!.context?.occasion as string) || undefined });
      setAlts(r.outfits); setMsg(null); setReplace([]);
    } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }

  const swapCands = swapSlot ? items.filter((i) => i.status === "owned" && CAT[i.category]?.slot === (swapSlot === "ring2" ? "ring2" : swapSlot) && i.id !== o.slots[swapSlot]) : [];
  const suggested = swapSlot ? (a.swaps || []).find((s) => s.slot === swapSlot)?.item_ids || [] : [];

  return (
    <main>
      <PageHead back en="The Look" title="穿搭" right={<button onClick={favorite} aria-label={o.is_favorite ? "取消收藏" : "收藏"} className={o.is_favorite ? "accent" : ""}><IHeart on={o.is_favorite} /></button>} />
      <Collage outfit={o} />
      <section className="px-5 pt-6">
        <div className="flex items-start justify-between gap-4">
          <div><p className="eyebrow">{o.style_tags.join(" · ")}</p><h1 className="serif-i text-[16px] mt-2 leading-snug">{o.name}</h1></div>
          {o.total_score != null && <div className="text-right"><p className="text-[13px] font-medium tabular-nums leading-none">{o.total_score}<span className="mute">/100</span></p></div>}
        </div>
        {a.summary && <p className="text-[15px] leading-relaxed mt-4">{a.summary}</p>}
        {(a as { edited?: boolean }).edited && <p className="text-xs mute mt-2">你手动替换过单品，评分和分析是替换前的。</p>}
        <div className="grid grid-cols-3 gap-2 mt-6">
          <button className="btn btn-solid" onClick={() => setFb("wear")}>今天穿</button>
          <button className="btn btn-ghost" onClick={() => setFb("like")}>喜欢</button>
          <button className="btn btn-ghost" onClick={() => setFb("dislike")}>不喜欢</button>
        </div>
        {msg && <p className="text-sm mt-3" role="status">{msg}</p>}
      </section>

      <section className="px-5 pt-8">
        <p className="eyebrow mb-3">Pieces · 单品</p>
        {entries.map(({ slot, item }) => (
          <div key={slot} className="flex items-center gap-3 py-2.5 border-b hair">
            <Link href={item ? `/wardrobe/${item.id}` : "#"} className="flex items-center gap-3 flex-1 min-w-0">
              <ItemThumb item={item} className="w-14 h-14 shrink-0" />
              <div className="min-w-0"><p className="text-sm truncate">{item?.name || "已删除的单品"}</p><p className="text-[11px] mute">{slotLabel(slot, item)}{item?.brand ? ` · ${item.brand}` : ""}</p></div>
            </Link>
            <label className="text-[11px] mute flex items-center gap-1 shrink-0"><input type="checkbox" checked={replace.includes(slot)} onChange={() => setReplace((r) => r.includes(slot) ? r.filter((x) => x !== slot) : [...r, slot])} />换</label>
            <button onClick={() => setSwapSlot(slot)} aria-label="手动替换" className="w-9 h-9 flex items-center justify-center shrink-0"><ISwap /></button>
          </div>
        ))}
        {replace.length > 0 && <button className="btn btn-wine w-full mt-4" disabled={busy} onClick={aiReplace}>保留其余，让 AI 换{replace.length === 1 ? "这个部位" : `这 ${replace.length} 个部位`}</button>}
        {priced > 0 && <p className="text-sm mt-4">已知总价：{Object.entries(prices).map(([c, v]) => `${Math.round(v).toLocaleString()} ${c}`).join(" + ")}<span className="mute">（{priced}/{entries.length} 件有价格）</span></p>}
      </section>

      {alts.length > 0 && (
        <section className="px-5 pt-8 space-y-8"><p className="eyebrow">替换方案</p>{alts.map((x) => <LookCard key={x.id} outfit={x} />)}</section>
      )}

      <section className="px-5 pt-8 space-y-7">
        <ScoreBars scores={o.scores} />
        <List title="推荐理由" items={a.why} />
        <List title="视觉优势" items={a.strengths} />
        <List title="潜在问题" items={a.risks} />
        <List title="穿着细节" items={a.styling} />
        {o.context?.weather ? <p className="text-xs mute">按当时天气：{(o.context.weather as { city: string; condition: string; tempMin: number; tempMax: number }).city} {(o.context.weather as { condition: string }).condition} {Math.round((o.context.weather as { tempMin: number }).tempMin)}°–{Math.round((o.context.weather as { tempMax: number }).tempMax)}°</p> : null}
      </section>
      <div className="h-12" />

      <Sheet open={!!fb} onClose={() => setFb(null)} title={fb === "wear" ? "今天穿这套" : fb === "like" ? "喜欢这套" : "不喜欢这套"}>
        <p className="text-sm mute mb-3">{fb === "dislike" ? "说说哪里不好？AI 会记住，以后避开。" : fb === "wear" ? "穿着感受（可选）：舒适度、哪里不合身…" : "喜欢哪里？（可选）"}</p>
        <textarea className="field min-h-24 text-sm" value={note} onChange={(e) => setNote(e.target.value)} placeholder={fb === "dislike" ? "比如：太普通了，想要更有设计感；裤子太宽松" : ""} />
        <button className="btn btn-solid w-full mt-4 mb-4" disabled={busy} onClick={sendFeedback}>提交</button>
      </Sheet>

      <Sheet open={!!swapSlot} onClose={() => setSwapSlot(null)} title={`替换${swapSlot ? slotLabel(swapSlot, byId(o.slots[swapSlot])) : ""}`}>
        {suggested.length > 0 && <p className="eyebrow mb-2">造型师建议</p>}
        <div className="grid grid-cols-3 gap-2">
          {[...suggested.map((sid) => byId(sid)).filter(Boolean), ...swapCands.filter((c) => !suggested.includes(c.id))].map((c) => (
            <button key={c!.id} onClick={() => manualSwap(swapSlot!, c!.id)} className="text-left"><ItemThumb item={c!} className="aspect-square" /><p className="text-[11px] mt-1 truncate">{c!.name}</p></button>
          ))}
        </div>
        {!swapCands.length && !suggested.length && <p className="text-sm mute">衣橱里没有同部位的其他单品。</p>}
        <button className="btn btn-ghost w-full mt-5 mb-4" onClick={() => manualSwap(swapSlot!, null)}>这套不要这件</button>
      </Sheet>
    </main>
  );
}

function List({ title, items }: { title: string; items?: string[] }) {
  if (!items?.length) return null;
  return <div><p className="eyebrow mb-2">{title}</p><ul className="space-y-2 text-[15px] leading-relaxed">{items.map((t, i) => <li key={i} className="pl-4 relative before:content-[''] before:absolute before:left-0 before:top-[0.7em] before:w-2 before:h-px before:bg-[var(--fg)]">{t}</li>)}</ul></div>;
}
