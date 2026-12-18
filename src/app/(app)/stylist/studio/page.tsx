"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api, useStore } from "@/lib/client/store";
import { ItemThumb, LookCard, PageHead } from "@/components/ui";
import { OCCASIONS } from "@/lib/taxonomy";
import type { Outfit } from "@/lib/types";
import Link from "next/link";

function Studio() {
  const sp = useSearchParams();
  const { items } = useStore();
  const [mode, setMode] = useState<"auto" | "pin" | "free">(sp.get("pin") || sp.get("mode") === "pin" ? "pin" : "auto");
  const [pinned, setPinned] = useState<string[]>(sp.get("pin") ? [sp.get("pin")!] : []);
  const [occ, setOcc] = useState("日常");
  const [note, setNote] = useState("");
  const [count, setCount] = useState(3);
  const [res, setRes] = useState<Outfit[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { const p = sp.get("pin"); if (p) { setPinned([p]); setMode("pin"); } }, [sp]);
  const owned = items.filter((i) => i.status === "owned" && i.processing_state === "ready");

  async function go() {
    setBusy(true); setErr(null); setRes([]);
    try {
      const body = mode === "free"
        ? { pinned, count: 1, occasion: occ, note: `自由搭配评价：严格只使用「必须使用的单品」，不要添加任何其他单品；如实评分，并在 risks 里写清楚问题、在 swaps 里给出改进替换。${note}` }
        : { pinned: mode === "pin" ? pinned : [], count, occasion: occ, note };
      const r = await api<{ outfits: Outfit[] }>("/api/looks", body);
      setRes(r.outfits);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  const toggle = (id: string) => setPinned((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <main>
      <PageHead back en="Outfit Studio" title="搭配工作台" right={<Link href="/stylist" className="text-sm underline underline-offset-4">对话</Link>} />
      <div className="px-5 pt-3 flex gap-6 border-b hair">
        {[["auto", "全自动"], ["pin", "指定单品"], ["free", "自由搭配"]].map(([k, n]) => <button key={k} className="tab" aria-pressed={mode === k} onClick={() => setMode(k as typeof mode)}>{n}</button>)}
      </div>
      <section className="px-5 pt-4 space-y-4">
        <p className="text-sm mute">{mode === "auto" ? "AI 从整个衣橱里挑选，按天气和场合给出几套差异明显的方案。" : mode === "pin" ? "选一件或几件必须穿的单品，其余交给 AI。" : "自己挑好一套，AI 评分并给出改进建议。"}</p>
        <div className="scroll-x flex gap-5 border-b hair">{OCCASIONS.map((o) => <button key={o} className="tab" aria-pressed={occ === o} onClick={() => setOcc(o)}>{o}</button>)}</div>
        <textarea className="field text-sm min-h-20" value={note} onChange={(e) => setNote(e.target.value)} placeholder="补充要求，比如：想走黑色老钱风，但不要太正式；增加一点设计感" />
        {mode !== "free" && (
          <div className="flex items-center gap-3 text-sm"><span className="mute">方案数</span>{[3, 4, 5].map((n) => <button key={n} className="tab" aria-pressed={count === n} onClick={() => setCount(n)}>{n} 套</button>)}</div>
        )}
        {mode !== "auto" && (
          <div>
            <p className="eyebrow mb-2">{mode === "pin" ? "必须使用" : "这套包含"} · 已选 {pinned.length}</p>
            <div className="grid grid-cols-4 gap-2 max-h-[46vh] overflow-y-auto">
              {owned.map((i) => (
                <button key={i.id} onClick={() => toggle(i.id)} aria-pressed={pinned.includes(i.id)} className={`relative ${pinned.includes(i.id) ? "outline outline-2 outline-[var(--fg)]" : ""}`}>
                  <ItemThumb item={i} className="aspect-square" />
                </button>
              ))}
            </div>
          </div>
        )}
        <button className="btn btn-solid w-full" disabled={busy || (mode !== "auto" && !pinned.length)} onClick={go}>{busy ? "搭配中，约半分钟到一分钟…" : mode === "free" ? "请 AI 评价" : "生成穿搭"}</button>
        {err && <p className="text-sm accent">{err}</p>}
      </section>
      <section className="px-5 pt-8 space-y-10">{res.map((o) => <LookCard key={o.id} outfit={o} />)}</section>
      <div className="h-10" />
    </main>
  );
}
export default function Page() { return <Suspense><Studio /></Suspense>; }
