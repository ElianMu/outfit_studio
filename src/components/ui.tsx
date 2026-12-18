"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { primaryImage, useStore, type ItemFull } from "@/lib/client/store";
import { safeHex } from "@/lib/color";
import { CAT, GARMENT_SLOTS, SLOT_NAME } from "@/lib/taxonomy";
import type { Outfit } from "@/lib/types";
import { IBack, IClose, IHanger, IHome, IPlus, ISpark, IUser } from "./icons";

export function ItemThumb({ item, className = "", fit = "contain", label }: { item?: ItemFull; className?: string; fit?: "contain" | "cover"; label?: boolean }) {
  const { url, want } = useStore();
  const img = primaryImage(item);
  useEffect(() => { if (img) want([img.storage_path]); }, [img, want]);
  const src = url(img?.storage_path);
  return (
    <div className={`relative plate overflow-hidden ${className}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={item?.name || ""} className={`absolute inset-0 w-full h-full ${fit === "contain" ? "object-contain p-[8%]" : "object-cover"}`} loading="lazy" />
      ) : item ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="w-1/3 aspect-square rounded-full" style={{ background: safeHex(item.color_main) }} />
        </div>
      ) : null}
      {label && item && <span className="absolute left-2 bottom-2 right-2 text-[11px] leading-tight truncate">{item.name}</span>}
    </div>
  );
}

/** Flat-lay collage: garments large, accessories small. */
export function Collage({ outfit, className = "" }: { outfit: Pick<Outfit, "slots">; className?: string }) {
  const { byId } = useStore();
  const entries = Object.entries(outfit.slots).map(([slot, id]) => ({ slot, item: byId(id) })).filter((e) => e.item);
  const big = entries.filter((e) => GARMENT_SLOTS.includes(e.slot as never) && e.slot !== "bag");
  const small = entries.filter((e) => !big.includes(e));
  return (
    <div className={`grid grid-cols-6 gap-px bg-[var(--line)] ${className}`}>
      {big.map((e, i) => (
        <ItemThumb key={e.slot} item={e.item} className={`${big.length === 1 || (big.length === 3 && i === 0) ? "col-span-6 aspect-[4/3]" : "col-span-3 aspect-[3/4]"}`} />
      ))}
      {small.map((e) => <ItemThumb key={e.slot} item={e.item} className={`${small.length <= 3 ? "col-span-2" : small.length === 4 ? "col-span-3 sm:col-span-2" : "col-span-2"} aspect-square`} />)}
      {small.length % 3 !== 0 && small.length > 4 && Array.from({ length: 3 - (small.length % 3) }).map((_, i) => <div key={i} className="col-span-2 plate" />)}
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

export function LookCard({ outfit, href, compact }: { outfit: Outfit; href?: string; compact?: boolean }) {
  return (
    <Link href={href || `/looks/${outfit.id}`} className="block fade-in">
      <Collage outfit={outfit} />
      <div className="pt-3 flex items-start justify-between gap-3">
        <div>
          <h3 className={`${compact ? "text-[15px]" : "text-lg"} leading-snug`}>{outfit.name}</h3>
          <p className="text-xs mute mt-1">{outfit.style_tags.slice(0, 3).join(" · ")}</p>
        </div>
        {outfit.total_score != null && <span className="display text-2xl leading-none">{outfit.total_score}</span>}
      </div>
    </Link>
  );
}

export function PageHead({ title, en, back, right }: { title: string; en?: string; back?: boolean; right?: React.ReactNode }) {
  const r = useRouter();
  return (
    <header className="safe-t sticky top-0 z-20 bg-[var(--bg)]/95 backdrop-blur-sm">
      <div className="h-14 px-5 flex items-center justify-between gap-3 border-b hair">
        <div className="flex items-center gap-2 min-w-0">
          {back && <button onClick={() => r.back()} aria-label="返回" className="-ml-2 w-10 h-10 flex items-center justify-center"><IBack /></button>}
          <div className="min-w-0">
            {en && <p className="eyebrow leading-none mb-1">{en}</p>}
            <h1 className="text-[17px] leading-none truncate">{title}</h1>
          </div>
        </div>
        {right}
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
      <div className="absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto bg-[var(--bg)] pb-[calc(env(safe-area-inset-bottom)+20px)] fade-in max-w-xl mx-auto">
        <div className="sticky top-0 bg-[var(--bg)] px-5 h-14 flex items-center justify-between border-b hair">
          <h2 className="text-base">{title}</h2>
          <button onClick={onClose} aria-label="关闭" className="w-10 h-10 -mr-2 flex items-center justify-center"><IClose /></button>
        </div>
        <div className="px-5 pt-4">{children}</div>
      </div>
    </div>
  );
}

const NAV = [
  { href: "/", n: "Home", zh: "首页", I: IHome },
  { href: "/wardrobe", n: "Wardrobe", zh: "衣橱", I: IHanger },
  { href: "/add", n: "Add", zh: "添加", I: IPlus },
  { href: "/stylist", n: "Stylist", zh: "造型师", I: ISpark },
  { href: "/profile", n: "Profile", zh: "我的", I: IUser },
];
export function BottomNav() {
  const p = usePathname();
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-[var(--bg)] border-t hair pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-xl mx-auto grid grid-cols-5">
        {NAV.map(({ href, n, zh, I }) => {
          const on = href === "/" ? p === "/" : p.startsWith(href);
          const add = href === "/add";
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`h-16 flex flex-col items-center justify-center gap-1 ${on ? "" : "mute"}`}>
              {add ? <span className="w-10 h-10 -mt-1 flex items-center justify-center bg-[var(--fg)] text-[var(--bg)]"><I className="w-5 h-5" /></span> : <I className="w-[22px] h-[22px]" />}
              {!add && <span className="text-[10px] tracking-[0.08em]">{zh}</span>}
              <span className="sr-only">{n}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function slotLabel(slot: string, item?: ItemFull) { return item ? CAT[item.category]?.n || SLOT_NAME[slot] : SLOT_NAME[slot] || slot; }
export function Empty({ children }: { children: React.ReactNode }) { return <div className="py-16 text-center text-sm mute px-8">{children}</div>; }
export function Spinner({ label }: { label?: string }) { return <div className="py-10 text-center text-sm mute" role="status">{label || "加载中…"}</div>; }
