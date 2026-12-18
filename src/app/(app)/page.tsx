"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, useStore } from "@/lib/client/store";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ItemThumb, LookCard, Wordmark } from "@/components/ui";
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
  const [idx, setIdx] = useState(0);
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
  const dateLine = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  const w = t?.weather;
  const idle = owned.filter((i) => (!i.last_worn_on || Date.now() - new Date(i.last_worn_on).getTime() > 30 * 864e5) && Date.now() - new Date(i.created_at).getTime() > 14 * 864e5).slice(0, 10);
  const todayIds = new Set(t?.outfits.map((o) => o.id));
  const n = t?.outfits.length || 0;
  const pad = (x: number) => String(x).padStart(2, "0");

  return (
    <main className="fade-in">
      <header className="safe-t px-5 pt-7 text-center">
        <Wordmark className="mx-auto" />
        <p className="eyebrow mt-3">{dateLine}{w ? <> · {w.city} · {Math.round(w.tempMin)}°–{Math.round(w.tempMax)}°C</> : null}</p>
        {w && <p className="text-[12px] mute mt-1.5">{w.condition} · 体感 {Math.round(w.feelsMin)}°–{Math.round(w.feelsMax)}°{w.precipProb >= 30 ? ` · 降水 ${w.precipProb}%` : ""}{w.windMax >= 30 ? ` · 风大` : ""}</p>}
      </header>

      {!loading && items.length === 0 ? (
        <section className="px-6 pt-24 pb-16 text-center">
          <p className="serif-i text-[34px] leading-[1.15]">One photo.<br />One wardrobe.<br />Endless outfits.</p>
          <p className="text-sm mute mt-8 leading-relaxed">拍下你的衣服、鞋子、首饰，或者直接上传订单截图。<br />剩下的交给 AI。</p>
          <Link href="/add" className="btn btn-solid mt-10 w-full">上传第一件</Link>
        </section>
      ) : (
        <>
          <section className="pt-8">
            <div className="px-5 flex items-end justify-between">
              <h2 className="display text-[42px] leading-none">Today</h2>
              <div className="flex items-center gap-5 pb-1">
                {n > 1 && <span className="caps text-[10px] tabular-nums">{pad(idx + 1)} / {pad(n)}</span>}
                <button className="link disabled:opacity-30" disabled={gen || owned.length < 2} onClick={() => generate()}>{gen ? "搭配中" : "换一批"}</button>
              </div>
            </div>
            <div className="px-5 mt-5 scroll-x flex gap-6">
              {OCCASIONS.slice(0, 7).map((o) => <button key={o} className="tab" aria-pressed={occ === o} onClick={() => { setOcc(o); }}>{o}</button>)}
            </div>
            <form className="px-5 mt-1 flex items-center gap-3" onSubmit={(e) => { e.preventDefault(); generate(); }}>
              <input className="field text-[15px]" placeholder="今天的安排，比如下午去美术馆" value={plan} onChange={(e) => setPlan(e.target.value)} />
              <button className="link shrink-0" disabled={gen}>搭配</button>
            </form>
            {err && <p className="px-5 mt-4 text-sm accent">{err}</p>}
            {gen && !n && <div className="mx-5 mt-6 plate aspect-[4/5] flex items-center justify-center px-10 text-center"><p className="serif-i text-lg leading-relaxed mute">正在根据天气和你的衣橱<br />搭配今天的造型…</p></div>}
            {!gen && owned.length < 3 && !n && <div className="mx-5 mt-6 plate aspect-[4/5] flex flex-col items-center justify-center px-10 text-center"><p className="serif-i text-xl leading-relaxed">再添加几件衣服，<br />每天这里会出现今日穿搭。</p><p className="eyebrow mt-4">{owned.length} / 3 pieces</p><Link href="/add" className="btn btn-solid mt-8">添加单品</Link></div>}
            {!!n && (
              <div className={`snap-row gap-4 px-5 pt-6 ${gen ? "opacity-40" : ""}`} style={{ scrollPaddingLeft: 20 }}
                onScroll={(e) => { const el = e.currentTarget; const c = el.firstElementChild as HTMLElement | null; if (c) setIdx(Math.round(el.scrollLeft / (c.offsetWidth + 16))); }}>
                {t!.outfits.map((o) => <div key={o.id} className="w-[calc(100vw-40px)] max-w-[540px]"><LookCard outfit={o} /></div>)}
              </div>
            )}
          </section>

          <section className="px-5 pt-14">
            <p className="eyebrow mb-2">Studio</p>
            {[["/stylist/studio", "搭配工作台", "按场合让 AI 出几套"], ["/stylist/studio?mode=pin", "指定单品搭配", "围绕一件衣服来搭"], ["/stylist", "问造型师", "买不买、怎么穿、复刻灵感图"], ["/profile?tab=saved", "收藏的穿搭", ""]].map(([h, nm, sub]) => (
              <Link key={h} href={h} className="flex items-baseline justify-between py-4 border-b hair">
                <span className="display text-[19px]">{nm}</span>
                <span className="text-[12px] mute">{sub}</span>
              </Link>
            ))}
          </section>

          {items.length > 0 && <Row title="New In" zh="最近添加" items={items.slice(0, 10)} href="/wardrobe" />}
          {idle.length > 0 && <Row title="Rediscover" zh="很久没穿" items={idle} />}
          {week.filter((o) => !todayIds.has(o.id)).length > 0 && (
            <section className="pt-14">
              <div className="px-5 flex items-baseline justify-between"><h2 className="display text-[26px]">This Week</h2><span className="eyebrow">本周的搭配</span></div>
              <div className="snap-row gap-4 px-5 pt-5" style={{ scrollPaddingLeft: 20 }}>
                {week.filter((o) => !todayIds.has(o.id)).map((o) => <div key={o.id} className="w-[58%]"><LookCard outfit={o} compact /></div>)}
              </div>
            </section>
          )}
          <div className="h-14" />
        </>
      )}
    </main>
  );
}

function Row({ title, zh, items, href }: { title: string; zh: string; items: ReturnType<typeof useStore>["items"]; href?: string }) {
  return (
    <section className="pt-14">
      <div className="px-5 flex items-baseline justify-between"><h2 className="display text-[26px]">{title}</h2>{href ? <Link href={href} className="link">{zh}</Link> : <span className="eyebrow">{zh}</span>}</div>
      <div className="snap-row gap-3 px-5 pt-5" style={{ scrollPaddingLeft: 20 }}>
        {items.map((i) => (
          <Link key={i.id} href={`/wardrobe/${i.id}`} className="w-[40%]">
            <ItemThumb item={i} className="aspect-[4/5]" />
            {i.brand && <p className="eyebrow mt-3 truncate text-[var(--fg)]">{i.brand}</p>}
            <p className="text-[12px] mt-1 truncate mute">{i.name}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
