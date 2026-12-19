"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { primaryImage, useStore, type ItemFull } from "@/lib/client/store";
import { safeHex } from "@/lib/color";
import { CAT, SLOT_NAME } from "@/lib/taxonomy";
import type { Outfit } from "@/lib/types";
import { IBack, IClose, IPlus } from "./icons";

export function ItemThumb({ item, className = "", fit = "contain", label, bare }: { item?: ItemFull; className?: string; fit?: "contain" | "cover"; label?: boolean; bare?: boolean }) {
  const { url, want } = useStore();
  const img = primaryImage(item);
  useEffect(() => { if (img) want([img.storage_path]); }, [img, want]);
  const src = url(img?.storage_path);
  return (
    <div className={`relative overflow-hidden ${bare ? "" : "plate"} ${className}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={item?.name || ""} loading="lazy"
          className={`absolute inset-0 w-full h-full ${bare ? "object-contain" : img?.kind === "cutout" && fit === "contain" ? "object-contain p-[12%]" : "object-cover"}`} />
      ) : item ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="w-1/4 aspect-square rounded-full" style={{ background: safeHex(item.color_main) }} />
        </div>
      ) : null}
      {label && item && <span className="absolute left-2 bottom-2 right-2 text-[11px] leading-tight truncate">{item.name}</span>}
    </div>
  );
}

/** Editorial flat-lay: pieces placed like a magazine still life, not a grid. Box = [left, top, width, height] in %. */
type Box = [number, number, number, number, number?];
const SMALL_SPOTS: Box[] = [[84, 3, 13, 11], [86, 16, 10, 9], [3, 64, 11, 9], [86, 28, 10, 9], [40, 88, 9, 9], [86, 40, 10, 9], [52, 88, 9, 9], [3, 54, 10, 9], [72, 88, 9, 9]];
function layout(slots: string[]): Record<string, Box> {
  const has = (k: string) => slots.includes(k);
  const L: Record<string, Box> = {};
  const set = has("set");
  if (has("outer")) L.outer = [3, 3, 50, 60];
  if (has("top")) L.top = has("outer") ? [46, 4, 38, 36, 3] : [6, 4, 52, 50];
  if (has("inner")) L.inner = has("outer") || has("top") ? [58, 2, 26, 26, -4] : [8, 4, 48, 46];
  if (set) L.set = has("outer") ? [46, 6, 44, 78] : [18, 3, 60, 80];
  if (has("bottom")) L.bottom = has("outer") || has("top") || has("inner") ? [54, 32, 42, 62] : [26, 18, 48, 76];
  if (has("shoes")) L.shoes = [4, 70, 36, 24];
  if (has("belt")) L.belt = [32, 62, 28, 10, -8];
  if (has("bag")) L.bag = has("shoes") ? [30, 74, 26, 22] : [6, 70, 30, 26];
  let i = 0;
  for (const k of slots) if (!L[k]) L[k] = SMALL_SPOTS[i++ % SMALL_SPOTS.length];
  return L;
}
const ORDER = ["outer", "set", "bottom", "top", "inner", "shoes", "bag", "belt"];
export function Collage({ outfit, className = "", ratio = "aspect-[4/5]" }: { outfit: Pick<Outfit, "slots">; className?: string; ratio?: string }) {
  const { byId } = useStore();
  const entries = Object.entries(outfit.slots).map(([slot, id]) => ({ slot, item: byId(id) })).filter((e) => e.item)
    .sort((a, b) => (ORDER.indexOf(a.slot) + 1 || 99) - (ORDER.indexOf(b.slot) + 1 || 99));
  const L = layout(entries.map((e) => e.slot));
  // Flat-lay only works with clean cut-outs; with plain photos use a lookbook grid like a brand's product page.
  const allCut = entries.length > 0 && entries.every((e) => e.item!.item_images.some((m) => m.kind === "cutout"));
  if (!allCut) {
    const big = entries.filter((e) => ["outer", "set", "top", "inner", "bottom"].includes(e.slot));
    const small = entries.filter((e) => !big.includes(e));
    return (
      <div className={`grid grid-cols-2 gap-px ${className}`}>
        {big.map((e, i) => <ItemThumb key={e.slot} item={e.item} className={big.length % 2 === 1 && i === 0 ? "col-span-2 aspect-[4/3]" : "aspect-[4/5]"} />)}
        {small.length > 0 && (
          <div className="col-span-2 grid grid-cols-4 gap-px">
            {small.slice(0, 8).map((e) => <ItemThumb key={e.slot} item={e.item} className="aspect-square" />)}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className={`relative plate overflow-hidden ${ratio} ${className}`}>
      {entries.map((e, z) => {
        const [l, t, w, h, r] = L[e.slot];
        return <div key={e.slot} className="absolute" style={{ left: `${l}%`, top: `${t}%`, width: `${w}%`, height: `${h}%`, transform: r ? `rotate(${r}deg)` : undefined, zIndex: z }}><ItemThumb item={e.item} bare className="w-full h-full" /></div>;
      })}
    </div>
  );
}

export const SCORE_LABEL: Record<string, string> = { color: "色彩", proportion: "比例", style: "风格", material: "质感", accessory: "配饰", context: "场景天气", personal: "个人审美" };
export function ScoreBars({ scores }: { scores: Record<string, number> }) {
  return (
    <div className="space-y-2">
      {Object.keys(SCORE_LABEL).map((k) => (
        <div key={k} className="grid grid-cols-[72px_1fr_28px] items-center gap-3 text-xs">
          <span className="mute">{SCORE_LABEL[k]}</span>
          <span className="h-px bg-[var(--line)] relative"><span className="absolute left-0 top-[-1px] h-[3px] bg-[var(--fg)]" style={{ width: `${Math.max(0, Math.min(100, scores[k] ?? 0))}%` }} /></span>
          <span className="text-right tabular-nums">{Math.round(scores[k] ?? 0)}</span>
        </div>
      ))}
    </div>
  );
}

export function LookCard({ outfit, href, compact, index, bleed }: { outfit: Outfit; href?: string; compact?: boolean; index?: string; bleed?: boolean }) {
  return (
    <Link href={href || `/looks/${outfit.id}`} className="block fade-in">
      <Collage outfit={outfit} />
      <div className={`${compact ? "pt-3" : "pt-4"} ${bleed ? "px-5" : ""} flex items-start justify-between gap-4`}>
        <div className="min-w-0">
          {index && <p className="eyebrow mb-2">{index}</p>}
          <h3 className={`serif-i ${compact ? "text-[11px]" : "text-[13px]"} leading-snug`}>{outfit.name}</h3>
          {!!outfit.style_tags?.length && <p className="eyebrow mt-2 truncate">{outfit.style_tags.slice(0, 3).join(" · ")}</p>}
        </div>
        {outfit.total_score != null && <div className="text-right shrink-0"><p className={`tabular-nums font-medium ${compact ? "text-[11px]" : "text-[13px]"} leading-none`}>{outfit.total_score}<span className="mute">/100</span></p></div>}
      </div>
    </Link>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/wordmark.png" alt="ElianMu" className={`wordmark-img ${className}`} />;
}

export function PageHead({ title, en, back, right }: { title: string; en?: string; back?: boolean; right?: React.ReactNode }) {
  const r = useRouter();
  return (
    <header className="sticky top-0 z-20 bg-[var(--bg)]/95 backdrop-blur-sm pt-[var(--safe-top)]">
      <div className="px-5 pt-4 pb-4 flex items-end justify-between gap-3">
        <div className="flex items-end gap-2 min-w-0">
          {back && <button onClick={() => r.back()} aria-label="返回" className="-ml-2 w-9 h-9 flex items-center justify-center shrink-0"><IBack /></button>}
          <div className="min-w-0">
            {en && <p className="eyebrow leading-none mb-2">{en}</p>}
            <h1 className="display text-[15px] leading-none truncate">{title}</h1>
          </div>
        </div>
        {right && <div className="pb-1 shrink-0">{right}</div>}
      </div>
    </header>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", k); document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 max-h-[calc(100dvh-var(--safe-top)-24px)] overflow-y-auto bg-[var(--bg)] pb-[calc(var(--safe-bottom)+20px)] fade-in max-w-xl mx-auto">
        <div className="sticky top-0 bg-[var(--bg)] px-5 h-16 flex items-center justify-between">
          <h2 className="display text-xl">{title}</h2>
          <button onClick={onClose} aria-label="关闭" className="w-10 h-10 -mr-2 flex items-center justify-center"><IClose /></button>
        </div>
        <div className="px-5 pt-4">{children}</div>
      </div>
    </div>
  );
}

const NAV = [
  { href: "/", n: "Today", zh: "首页" },
  { href: "/wardrobe", n: "Wardrobe", zh: "衣橱" },
  { href: "/add", n: "+", zh: "添加" },
  { href: "/stylist", n: "Stylist", zh: "造型师" },
  { href: "/profile", n: "Me", zh: "我的" },
];
export function BottomNav() {
  const p = usePathname();
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-[var(--bg)]/95 backdrop-blur-sm border-t hair pb-[var(--safe-bottom)]">
      <div className="max-w-xl mx-auto grid grid-cols-5">
        {NAV.map(({ href, n, zh }) => {
          const on = href === "/" ? p === "/" : p.startsWith(href);
          const add = href === "/add";
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined} aria-label={zh} className={`h-14 flex items-center justify-center ${on ? "" : "mute"}`}>
              {add ? <IPlus className="w-5 h-5 text-[var(--fg)]" /> : <span className="caps text-[10px]">{n}</span>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function slotLabel(slot: string, item?: ItemFull) { return item ? CAT[item.category]?.n || SLOT_NAME[slot] : SLOT_NAME[slot] || slot; }
export function Empty({ children }: { children: React.ReactNode }) { return <div className="py-20 text-center text-sm mute px-10 leading-relaxed">{children}</div>; }
export function Spinner({ label }: { label?: string }) { return <div className="py-10 text-center text-sm mute" role="status">{label || "加载中…"}</div>; }
