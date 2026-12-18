"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, useStore } from "@/lib/client/store";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ItemThumb, LookCard } from "@/components/ui";
import type { Outfit, Weather } from "@/lib/types";
import { OCCASIONS } from "@/lib/taxonomy";

interface Today { weather: Weather | null; weatherError: string | null; day: string; plan: string | null; outfits: Outfit[]; generated: boolean }

export default function Home() {
  const { items, loading } = useStore();
  const [t, setT] = useState<Today | null>(null);
  const [gen, setGen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [occ, setOcc] = useState("日常");
  const [plan, setPlan] = useState("");
  const [week, setWeek] = useState<Outfit[]>([]);
  const auto = useRef(false);
  const owned = items.filter((i) => i.status === "owned" && i.processing_state === "ready");

  const generate = useCallback(async (o = occ, p = plan) => {
    setGen(true); setErr(null);
    try {
      const r = await api<{ weather: Weather | null; outfits: Outfit[]; day: string }>("/api/today", { occasion: o, plan: p || null });
      setT((x) => ({ weather: r.weather ?? x?.weather ?? null, weatherError: null, day: r.day, plan: p || null, outfits: r.outfits, generated: true }));
    } catch (e) { setErr((e as Error).message); }
    setGen(false);
  }, [occ, plan]);

  useEffect(() => {
    api<Today>("/api/today?day=" + new Date().toISOString().slice(0, 10)).then((r) => { setT(r); if (r.plan) setPlan(r.plan); }).catch((e) => setErr(e.message));
    const since = new Date(Date.now() - 7 * 864e5).toISOString();
    supabaseBrowser().from("outfits").select("*").gte("created_at", since).order("created_at", { ascending: false }).limit(12).then(({ data }) => setWeek((data || []) as Outfit[]));
  }, []);

  // First open of the day with enough clothes: make today's looks automatically.
  useEffect(() => {
    if (!t || t.generated || auto.current || loading || owned.length < 3) return;
    auto.current = true; generate();
  }, [t, loading, owned.length, generate]);

  const d = new Date();
  const dateLine = d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const w = t?.weather;
  const idle = owned.filter((i) => (!i.last_worn_on || Date.now() - new Date(i.last_worn_on).getTime() > 30 * 864e5) && Date.now() - new Date(i.created_at).getTime() > 14 * 864e5).slice(0, 10);
  const todayIds = new Set(t?.outfits.map((o) => o.id));

  return (
    <main className="fade-in">
      <header className="safe-t px-5 pt-6 pb-5 text-center border-b hair">
        <p className="wordmark text-[22px]">VESTIAIRE</p>
        <p className="eyebrow mt-3">{dateLine}</p>
        <p className="text-sm mt-2">
          {w ? <>{w.city} · {w.condition} · {Math.round(w.tempMin)}° / {Math.round(w.tempMax)}° · 体感 {Math.round(w.feelsMin)}°–{Math.round(w.feelsMax)}°{w.precipProb >= 30 ? ` · 降水 ${w.precipProb}%` : ""}{w.windMax >= 30 ? ` · 风 ${Math.round(w.windMax)}km/h` : ""}</>
            : t?.weatherError ? <span className="mute">天气暂时取不到</span> : <span className="mute">&nbsp;</span>}
        </p>
      </header>

      {!loading && items.length === 0 ? (
        <section className="px-5 py-16 text-center">
          <p className="display italic text-3xl leading-tight">One Photo.<br />One Wardrobe.<br />Endless Outfits.</p>
          <p className="text-sm mute mt-6">上传你买过的衣服、鞋子、首饰的照片或订单截图，剩下的交给 AI。</p>
          <Link href="/add" className="btn btn-solid mt-8">上传第一件</Link>
        </section>
      ) : (
        <>
          <section className="pt-7">
            <div className="px-5 flex items-end justify-between">
              <div><p className="eyebrow">Today&apos;s Look</p><h2 className="display text-[30px] leading-tight mt-1">今日穿搭</h2></div>
              <button className="text-sm underline underline-offset-4 disabled:opacity-40" disabled={gen || owned.length < 2} onClick={() => generate()}>{gen ? "搭配中…" : "换一批"}</button>
            </div>
            <div className="px-5 mt-4 scroll-x flex gap-5 border-b hair">
              {OCCASIONS.slice(0, 7).map((o) => <button key={o} className="tab" aria-pressed={occ === o} onClick={() => setOcc(o)}>{o}</button>)}
            </div>
            <form className="px-5 mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); generate(); }}>
              <input className="field text-sm" placeholder="今天的安排，比如：下午去美术馆，晚上和朋友吃饭" value={plan} onChange={(e) => setPlan(e.target.value)} />
              <button className="btn btn-ghost shrink-0" disabled={gen}>搭配</button>
            </form>
            {err && <p className="px-5 mt-3 text-sm accent">{err}</p>}
            {gen && !t?.outfits.length && <p className="px-5 py-14 text-center text-sm mute">正在根据天气和你的衣橱搭配今天的造型，大约需要半分钟到一分钟…</p>}
            {!gen && owned.length < 3 && !t?.outfits.length && <p className="px-5 py-10 text-sm mute">衣橱里至少有 3 件在用的单品后，这里每天会自动出今日穿搭。现在有 {owned.length} 件。</p>}
            {!!t?.outfits.length && (
              <div className={`snap-row gap-4 px-5 pt-5 pb-2 ${gen ? "opacity-50" : ""}`} style={{ scrollPaddingLeft: 20 }}>
                {t.outfits.map((o) => <div key={o.id} className="w-[84%]"><LookCard outfit={o} /></div>)}
              </div>
            )}
          </section>

          <section className="px-5 pt-10">
            <p className="eyebrow mb-3">Shortcuts</p>
            <div className="grid grid-cols-2 border-t border-l hair">
              {[["/add", "上传新单品"], ["/stylist/studio", "AI 自动搭配"], ["/stylist/studio?mode=pin", "指定单品搭配"], ["/stylist", "问造型师"], ["/wardrobe", "我的衣橱"], ["/profile?tab=saved", "收藏穿搭"]].map(([h, n]) => (
                <Link key={h} href={h} className="h-16 px-4 flex items-center border-r border-b hair text-sm">{n}</Link>
              ))}
            </div>
          </section>

          {items.length > 0 && <Row title="最近添加" en="New In" items={items.slice(0, 10)} />}
          {idle.length > 0 && <Row title="很久没穿" en="Rediscover" items={idle} />}
          {week.filter((o) => !todayIds.has(o.id)).length > 0 && (
            <section className="pt-10">
              <div className="px-5"><p className="eyebrow">This Week</p><h2 className="text-lg mt-1">本周的搭配</h2></div>
              <div className="snap-row gap-4 px-5 pt-4" style={{ scrollPaddingLeft: 20 }}>
                {week.filter((o) => !todayIds.has(o.id)).map((o) => <div key={o.id} className="w-[46%]"><LookCard outfit={o} compact /></div>)}
              </div>
            </section>
          )}
          <div className="h-10" />
        </>
      )}
    </main>
  );
}

function Row({ title, en, items }: { title: string; en: string; items: ReturnType<typeof useStore>["items"] }) {
  return (
    <section className="pt-10">
      <div className="px-5"><p className="eyebrow">{en}</p><h2 className="text-lg mt-1">{title}</h2></div>
      <div className="snap-row gap-3 px-5 pt-4" style={{ scrollPaddingLeft: 20 }}>
        {items.map((i) => (
          <Link key={i.id} href={`/wardrobe/${i.id}`} className="w-[34%]">
            <ItemThumb item={i} className="aspect-[3/4]" />
            <p className="text-xs mt-2 truncate">{i.name}</p>
            {i.brand && <p className="text-[11px] mute truncate">{i.brand}</p>}
          </Link>
        ))}
      </div>
    </section>
  );
}
