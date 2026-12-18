"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { api, useStore } from "@/lib/client/store";
import { Empty, ItemThumb, PageHead } from "@/components/ui";
import { ISearch } from "@/components/icons";
import { CAT, GROUPS, STATUS_NAME } from "@/lib/taxonomy";

const ACTIVE = ["owned", "idle", "ordered", "transit"];

export default function Wardrobe() {
  const { items, loading, uploads, refreshUploads } = useStore();
  const [g, setG] = useState<string>("all");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const working = uploads.filter((u) => u.state === "queued" || u.state === "processing");
  const failed = uploads.filter((u) => u.state === "failed").slice(0, 3);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((i) => {
      if (g === "want") { if (i.status !== "want") return false; }
      else if (g === "archive") { if (!["returned", "sold"].includes(i.status)) return false; }
      else { if (!ACTIVE.includes(i.status)) return false; if (g !== "all" && i.category_group !== g) return false; }
      if (cat && i.category !== cat) return false;
      if (!s) return true;
      return [i.name, i.brand, i.color_name, CAT[i.category]?.n, ...i.style_tags].filter(Boolean).join(" ").toLowerCase().includes(s);
    });
  }, [items, g, q, cat]);
  const cats = useMemo(() => [...new Set(items.filter((i) => g === "all" || i.category_group === g).map((i) => i.category))], [items, g]);

  return (
    <main>
      <PageHead en="Wardrobe" title={`我的衣橱 · ${items.filter((i) => ACTIVE.includes(i.status)).length} 件`} right={<Link href="/add" className="text-sm underline underline-offset-4">添加</Link>} />
      <div className="px-5 pt-4">
        <label className="flex items-center gap-2 border-b hair pb-2">
          <ISearch className="w-4 h-4 mute" />
          <input className="flex-1 bg-transparent outline-none text-[16px]" placeholder="搜索名称、品牌、颜色、风格" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="scroll-x flex gap-5 mt-2 border-b hair">
          {[["all", "全部"], ...GROUPS.map((x) => [x.k, x.n]), ["want", "愿望清单"], ["archive", "已退/已售"]].map(([k, n]) => (
            <button key={k} className="tab" aria-pressed={g === k} onClick={() => { setG(k); setCat(""); }}>{n}</button>
          ))}
        </div>
        {cats.length > 1 && g !== "want" && g !== "archive" && (
          <div className="scroll-x flex gap-2 mt-3">
            {cats.map((c) => <button key={c} onClick={() => setCat(cat === c ? "" : c)} className={`shrink-0 text-xs px-3 h-8 border ${cat === c ? "border-[var(--fg)]" : "hair mute"}`}>{CAT[c]?.n || c}</button>)}
          </div>
        )}
        {working.length > 0 && <p className="mt-4 text-sm" role="status">AI 正在识别 {working.length} 份上传，完成后会自动出现在这里。你可以离开这个页面。</p>}
        {failed.map((f) => (
          <div key={f.id} className="mt-3 text-sm flex items-center justify-between gap-3 border hair px-3 py-2">
            <span className="accent truncate">一份上传没识别出来：{f.error || "未知原因"}</span>
            <button className="shrink-0 underline" onClick={async () => { await api("/api/uploads/process", { retry: f.id }); refreshUploads(); }}>重试</button>
          </div>
        ))}
      </div>
      {loading ? null : list.length === 0 ? (
        <Empty>{items.length ? "没有符合条件的单品。" : <>衣橱还是空的。<br /><Link href="/add" className="underline">上传第一件</Link></>}</Empty>
      ) : (
        <div className="grid grid-cols-2 gap-x-3 gap-y-6 px-5 pt-5">
          {list.map((i) => (
            <Link key={i.id} href={`/wardrobe/${i.id}`} className="block">
              <ItemThumb item={i} className="aspect-[3/4]" />
              <p className="text-[13px] mt-2 leading-snug line-clamp-2">{i.name}</p>
              <p className="text-[11px] mute mt-0.5 truncate">{[i.brand, i.status !== "owned" ? STATUS_NAME[i.status] : null].filter(Boolean).join(" · ") || CAT[i.category]?.n}</p>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
