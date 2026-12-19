"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, useStore } from "@/lib/client/store";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Empty, ItemThumb, LookCard, PageHead } from "@/components/ui";
import { BG_KEY } from "@/components/bgremove";
import { CAT, GROUPS } from "@/lib/taxonomy";
import { safeHex } from "@/lib/color";
import type { Outfit } from "@/lib/types";

const TABS = [["profile", "档案"], ["memory", "审美记忆"], ["calendar", "穿搭日历"], ["stats", "衣橱数据"], ["saved", "收藏"], ["settings", "设置"]];

function Profile() {
  const sp = useSearchParams();
  const [tab, setTab] = useState(sp.get("tab") || "profile");
  useEffect(() => { const t = sp.get("tab"); if (t) setTab(t); }, [sp]);
  return (
    <main>
      <PageHead en="Profile" title="我的" />
      <div className="px-5 scroll-x flex gap-5 border-b hair">{TABS.map(([k, n]) => <button key={k} className="tab" aria-pressed={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
      <div className="px-5 pt-5">
        {tab === "profile" && <ProfileForm />}
        {tab === "memory" && <Memories />}
        {tab === "calendar" && <Calendar />}
        {tab === "stats" && <Stats />}
        {tab === "saved" && <Saved />}
        {tab === "settings" && <Settings />}
      </div>
      <div className="h-10" />
    </main>
  );
}
export default function Page() { return <Suspense><Profile /></Suspense>; }

/* ───────── 档案 ───────── */
type F = Record<string, string>;
const LIST_KEYS = ["colors", "cuts", "fabrics", "trousers", "aesthetics", "goals", "avoid"];
const LABELS: Record<string, string> = {
  display_name: "称呼", gender: "性别", city: "常住城市", usual_size: "常穿尺码", height_cm: "身高 cm", weight_kg: "体重 kg", waist_cm_min: "腰围下限 cm", waist_cm_max: "腰围上限 cm",
  shoe_eu: "鞋码 EU", shoe_us: "鞋码 US", colors: "偏好颜色", cuts: "偏好剪裁", fabrics: "偏好面料", trousers: "偏好裤型", aesthetics: "审美偏好", goals: "造型目标", avoid: "想避免的", notes: "其他备注",
};
function ProfileForm() {
  const sb = supabaseBrowser();
  const { uid } = useStore();
  const [f, setF] = useState<F>({});
  const [paste, setPaste] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!uid) return;
    Promise.all([sb.from("user_profiles").select("*").eq("user_id", uid).maybeSingle(), sb.from("body_measurements").select("*").eq("user_id", uid).maybeSingle(), sb.from("style_preferences").select("*").eq("user_id", uid).maybeSingle()])
      .then(([p, b, s]) => {
        const all = { ...(p.data || {}), ...(b.data || {}), ...(s.data || {}) } as Record<string, unknown>;
        const o: F = {};
        for (const k of Object.keys(LABELS)) { const v = all[k]; o[k] = Array.isArray(v) ? v.join("、") : v == null ? "" : String(v); }
        setF(o);
      });
  }, [sb, uid]);
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const num = (v: string) => (v.trim() === "" || isNaN(Number(v)) ? null : Number(v));
  const arr = (v: string) => v.split(/[、,，;；\n]/).map((x) => x.trim()).filter(Boolean);

  async function parse() {
    setBusy(true); setMsg("AI 正在整理…");
    try {
      const r = await api<Record<string, unknown>>("/api/profile/parse", { text: paste });
      setF((x) => { const o = { ...x }; for (const [k, v] of Object.entries(r)) { if (v == null || (Array.isArray(v) && !v.length)) continue; o[k] = Array.isArray(v) ? v.join("、") : String(v); } return o; });
      setMsg("已填好，检查一下再点保存。");
    } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }
  async function save() {
    if (!uid) return;
    setBusy(true);
    const { data: old } = await sb.from("user_profiles").select("city").eq("user_id", uid).maybeSingle();
    const cityChanged = (old?.city || "") !== (f.city || "");
    const r = await Promise.all([
      sb.from("user_profiles").upsert({ user_id: uid, display_name: f.display_name || null, gender: f.gender || null, city: f.city || null, usual_size: f.usual_size || null, notes: f.notes || null, ...(cityChanged ? { latitude: null, longitude: null } : {}) }),
      sb.from("body_measurements").upsert({ user_id: uid, height_cm: num(f.height_cm || ""), weight_kg: num(f.weight_kg || ""), waist_cm_min: num(f.waist_cm_min || ""), waist_cm_max: num(f.waist_cm_max || ""), shoe_eu: f.shoe_eu || null, shoe_us: f.shoe_us || null }),
      sb.from("style_preferences").upsert({ user_id: uid, ...Object.fromEntries(LIST_KEYS.map((k) => [k, arr(f[k] || "")])) }),
    ]);
    const e = r.find((x) => x.error)?.error;
    setMsg(e ? e.message : "已保存。之后的穿搭都会参考这些信息。");
    setBusy(false);
  }
  return (
    <div>
      <p className="text-sm mute">所有信息都是选填，只有你自己能看到。</p>
      <details className="mt-4 plate px-4 py-4">
        <summary className="text-sm cursor-pointer">粘贴一段自我介绍，让 AI 帮你填</summary>
        <textarea className="field text-sm min-h-32 mt-3" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="比如：身高、体重、腰围、鞋码、常住城市、喜欢的颜色和版型……" />
        <button className="btn btn-ghost w-full mt-3" disabled={busy || !paste.trim()} onClick={parse}>AI 整理</button>
      </details>
      <div className="mt-6 grid grid-cols-2 gap-x-3">
        {Object.keys(LABELS).map((k) => (
          <label key={k} className={`grid gap-1 mb-4 ${LIST_KEYS.includes(k) || k === "notes" ? "col-span-2" : ""}`}>
            <span className="text-xs mute">{LABELS[k]}{LIST_KEYS.includes(k) ? "（用顿号分隔）" : ""}</span>
            <input className="field" value={f[k] || ""} onChange={(e) => set(k, e.target.value)} inputMode={/cm|kg/.test(LABELS[k]) ? "decimal" : undefined} />
          </label>
        ))}
      </div>
      <button className="btn btn-solid w-full" disabled={busy} onClick={save}>保存档案</button>
      {msg && <p className="text-sm mt-3" role="status">{msg}</p>}
    </div>
  );
}

/* ───────── 记忆 ───────── */
interface Mem { id: string; kind: string; content: string; source: string; active: boolean; created_at: string }
const KIND: Record<string, string> = { preference: "偏好", fit: "合身", avoid: "避免", habit: "习惯", item_note: "单品" };
function Memories() {
  const sb = supabaseBrowser();
  const { uid } = useStore();
  const [list, setList] = useState<Mem[]>([]);
  const [add, setAdd] = useState("");
  const load = useCallback(async () => { const { data } = await sb.from("user_memories").select("*").order("created_at", { ascending: false }); setList((data || []) as Mem[]); }, [sb]);
  useEffect(() => { load(); }, [load]);
  async function upd(id: string, patch: Partial<Mem>) { await sb.from("user_memories").update(patch).eq("id", id); load(); }
  async function del(id: string) { await sb.from("user_memories").delete().eq("id", id); load(); }
  async function create() { if (!add.trim() || !uid) return; await sb.from("user_memories").insert({ user_id: uid, content: add.trim(), kind: "preference", source: "manual" }); setAdd(""); load(); }
  return (
    <div>
      <p className="text-sm mute">造型师从对话和你的反馈里记下的长期偏好。你可以修改、停用或删除，推荐只会参考启用的记忆。</p>
      <form className="flex gap-2 mt-4" onSubmit={(e) => { e.preventDefault(); create(); }}>
        <input className="field text-sm" placeholder="手动添加，比如：不想连续两天穿一样的衣服" value={add} onChange={(e) => setAdd(e.target.value)} />
        <button className="link shrink-0">添加</button>
      </form>
      {!list.length && <Empty>还没有记忆。告诉造型师你喜欢或不喜欢什么，它会记住。</Empty>}
      <div className="mt-4">
        {list.map((m) => (
          <div key={m.id} className={`py-3 border-b hair ${m.active ? "" : "opacity-50"}`}>
            <p className="text-[11px] mute mb-1">{KIND[m.kind] || m.kind} · 来自{m.source === "chat" ? "对话" : m.source === "feedback" ? "反馈" : "手动"} · {m.created_at.slice(0, 10)}</p>
            <input className="w-full bg-transparent outline-none text-[15px]" defaultValue={m.content} onBlur={(e) => e.target.value.trim() && e.target.value !== m.content && upd(m.id, { content: e.target.value.trim() })} />
            <div className="flex gap-4 mt-1 text-xs">
              <button className="underline" onClick={() => upd(m.id, { active: !m.active })}>{m.active ? "停用" : "启用"}</button>
              <button className="underline accent" onClick={() => del(m.id)}>删除</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ───────── 日历 ───────── */
interface Wear { id: string; worn_on: string; outfit_id: string | null; item_ids: string[]; comfort: number | null; note: string | null }
function Calendar() {
  const sb = supabaseBrowser();
  const { byId } = useStore();
  const [m, setM] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [wears, setWears] = useState<Wear[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const ym = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`;
  useEffect(() => {
    const last = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    sb.from("wear_history").select("*").gte("worn_on", `${ym}-01`).lte("worn_on", `${ym}-${last}`).order("worn_on").then(({ data }) => setWears((data || []) as Wear[]));
  }, [sb, m, ym]);
  const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const lead = (m.getDay() + 6) % 7;
  const by = wears.reduce<Record<string, Wear[]>>((o, w) => { (o[w.worn_on] ||= []).push(w); return o; }, {});
  const shown = sel ? by[sel] || [] : [];
  return (
    <div>
      <div className="flex items-center justify-between">
        <button className="text-sm underline" onClick={() => setM(new Date(m.getFullYear(), m.getMonth() - 1, 1))}>上个月</button>
        <p className="display text-xl">{m.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</p>
        <button className="text-sm underline" onClick={() => setM(new Date(m.getFullYear(), m.getMonth() + 1, 1))}>下个月</button>
      </div>
      <div className="grid grid-cols-7 mt-4 text-center text-[11px] mute">{"一二三四五六日".split("").map((d) => <span key={d} className="py-1">{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-px">
        {Array.from({ length: lead }).map((_, i) => <span key={"l" + i} className="aspect-square" />)}
        {Array.from({ length: days }).map((_, i) => {
          const d = `${ym}-${String(i + 1).padStart(2, "0")}`; const w = by[d];
          const first = w?.[0]?.item_ids.map((id) => byId(id)).find((x) => x && ["top", "set", "outer"].includes(CAT[x.category]?.slot));
          return (
            <button key={d} onClick={() => setSel(d)} className={`relative aspect-square text-[11px] ${sel === d ? "bg-[var(--fg)] text-[var(--bg)]" : ""}`}>
              {first && <ItemThumb item={first} className="absolute inset-1" />}
              <span className="absolute top-1 left-1.5">{i + 1}</span>
            </button>
          );
        })}
      </div>
      {sel && (
        <div className="mt-5">
          <p className="eyebrow mb-2">{sel}</p>
          {!shown.length && <p className="text-sm mute">这天没有记录。在穿搭详情页点「今天穿」会记在这里。</p>}
          {shown.map((w) => (
            <div key={w.id} className="mb-4">
              <div className="flex gap-2 scroll-x">{w.item_ids.map((id) => byId(id) && <ItemThumb key={id} item={byId(id)} className="w-16 h-16 shrink-0" />)}</div>
              {w.note && <p className="text-sm mt-2">{w.note}</p>}
              {w.outfit_id && <Link href={`/looks/${w.outfit_id}`} className="text-xs underline mt-1 inline-block">查看这套搭配</Link>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────── 数据 ───────── */
function Bars({ rows }: { rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return <div className="space-y-1.5">{rows.map(([k, v]) => (
    <div key={k} className="grid grid-cols-[84px_1fr_40px] items-center gap-3 text-xs"><span className="truncate">{k}</span><span className="h-2 bg-[var(--plate)]"><span className="block h-full bg-[var(--fg)]" style={{ width: `${(v / max) * 100}%` }} /></span><span className="text-right tabular-nums">{Math.round(v).toLocaleString()}</span></div>
  ))}</div>;
}
function Stats() {
  const { items } = useStore();
  const s = useMemo(() => {
    const have = items.filter((i) => ["owned", "idle", "ordered", "transit"].includes(i.status));
    const count = (f: (i: typeof items[0]) => string[]) => { const m: Record<string, number> = {}; for (const i of have) for (const k of f(i)) m[k] = (m[k] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    const priced = items.filter((i) => i.price_amount != null);
    const spend: Record<string, number> = {}; for (const i of priced) spend[i.price_currency || "?"] = (spend[i.price_currency || "?"] || 0) + Number(i.price_amount);
    const holding: Record<string, number> = {}; for (const i of priced.filter((x) => have.includes(x))) holding[i.price_currency || "?"] = (holding[i.price_currency || "?"] || 0) + Number(i.price_amount);
    const cur = Object.entries(spend).sort((a, b) => b[1] - a[1])[0]?.[0];
    const months: Record<string, number> = {}; for (const i of priced) if (i.purchase_date && (i.price_currency || "?") === cur) { const k = i.purchase_date.slice(0, 7); months[k] = (months[k] || 0) + Number(i.price_amount); }
    const brandSpend: Record<string, number> = {}; for (const i of priced) if (i.brand && (i.price_currency || "?") === cur) brandSpend[i.brand] = (brandSpend[i.brand] || 0) + Number(i.price_amount);
    const catSpend: Record<string, number> = {}; for (const i of priced) if ((i.price_currency || "?") === cur) { const g = GROUPS.find((x) => x.k === i.category_group)?.n || "?"; catSpend[g] = (catSpend[g] || 0) + Number(i.price_amount); }
    const cpw = priced.filter((i) => i.wear_count > 0).map((i) => ({ i, v: Number(i.price_amount) / i.wear_count })).sort((a, b) => a.v - b.v);
    const idle = have.filter((i) => i.status === "owned" && (!i.last_worn_on || Date.now() - new Date(i.last_worn_on).getTime() > 60 * 864e5) && Date.now() - new Date(i.created_at).getTime() > 30 * 864e5);
    const dupKey = (i: typeof items[0]) => `${i.category}|${i.color_name}`;
    const dups = Object.values(have.reduce<Record<string, typeof items>>((m, i) => { (m[dupKey(i)] ||= []).push(i); return m; }, {})).filter((g) => g.length > 1);
    return { have, count, priced, spend, holding, cur, months: Object.entries(months).sort().slice(-6), brandSpend: Object.entries(brandSpend).sort((a, b) => b[1] - a[1]).slice(0, 6),
      catSpend: Object.entries(catSpend).sort((a, b) => b[1] - a[1]), cpw, idle, dups, worn: [...have].sort((a, b) => b.wear_count - a.wear_count).filter((i) => i.wear_count > 0).slice(0, 5) };
  }, [items]);
  if (!items.length) return <Empty>上传单品后这里会出现统计。</Empty>;
  const colors = s.count((i) => [i.color_name || "?"]).slice(0, 10);
  return (
    <div className="space-y-10">
      <div className="grid grid-cols-2 gap-x-6">
        {[["在衣橱", `${s.have.length}`], ["累计购买", Object.entries(s.spend).map(([c, v]) => `${Math.round(v).toLocaleString()} ${c}`).join(" + ") || "—"],
          ["当前持有成本", Object.entries(s.holding).map(([c, v]) => `${Math.round(v).toLocaleString()} ${c}`).join(" + ") || "—"], ["价格覆盖", `${s.priced.length}/${items.length} 件`]].map(([k, v]) => (
          <div key={k} className="py-5 border-b hair"><p className="eyebrow">{k}</p><p className="text-[22px] font-medium mt-2 break-words leading-tight tabular-nums">{v}</p></div>
        ))}
      </div>
      <p className="text-xs mute -mt-7">没有价格的单品不计入金额。多币种分开统计，下方按金额最多的币种（{s.cur || "—"}）作图。</p>
      <section><p className="eyebrow mb-3">品类</p><Bars rows={s.count((i) => [GROUPS.find((g) => g.k === i.category_group)?.n || "?"])} /></section>
      {s.months.length > 0 && <section><p className="eyebrow mb-3">每月支出（{s.cur}）</p><Bars rows={s.months} /></section>}
      {s.catSpend.length > 0 && <section><p className="eyebrow mb-3">品类支出（{s.cur}）</p><Bars rows={s.catSpend} /></section>}
      {s.brandSpend.length > 0 && <section><p className="eyebrow mb-3">品牌支出（{s.cur}）</p><Bars rows={s.brandSpend} /></section>}
      <section><p className="eyebrow mb-3">颜色</p><div className="flex flex-wrap gap-3">{colors.map(([k, v]) => {
        const sw = s.have.find((i) => i.color_name === k)?.color_main;
        return <span key={k} className="flex items-center gap-2 text-xs"><span className="w-4 h-4 border hair" style={{ background: safeHex(sw) }} />{k} {v}</span>;
      })}</div></section>
      <section><p className="eyebrow mb-3">风格</p><Bars rows={s.count((i) => i.style_tags).slice(0, 8)} /></section>
      <section><p className="eyebrow mb-3">季节</p><Bars rows={s.count((i) => (i.seasons.length ? i.seasons : ["四季"]))} /></section>
      {s.worn.length > 0 && <ItemList title="最常穿" list={s.worn.map((i) => ({ i, note: `${i.wear_count} 次` }))} />}
      {s.cpw.length > 0 && <ItemList title="单次穿着成本最低" list={s.cpw.slice(0, 5).map(({ i, v }) => ({ i, note: `${v.toFixed(0)} ${i.price_currency || ""}/次` }))} />}
      {s.idle.length > 0 && <ItemList title="长期闲置（60 天以上没穿）" list={s.idle.slice(0, 8).map((i) => ({ i, note: i.last_worn_on ? `上次 ${i.last_worn_on}` : "从没穿过" }))} />}
      {s.dups.length > 0 && <section><p className="eyebrow mb-3">可能重复（同品类同颜色）</p>{s.dups.slice(0, 5).map((g, k) => (
        <div key={k} className="flex gap-2 mb-3">{g.map((i) => <Link key={i.id} href={`/wardrobe/${i.id}`}><ItemThumb item={i} className="w-16 h-16" /></Link>)}</div>
      ))}</section>}
    </div>
  );
}
function ItemList({ title, list }: { title: string; list: { i: ReturnType<typeof useStore>["items"][0]; note: string }[] }) {
  return <section><p className="eyebrow mb-3">{title}</p>{list.map(({ i, note }) => (
    <Link key={i.id} href={`/wardrobe/${i.id}`} className="flex items-center gap-3 py-2 border-b hair"><ItemThumb item={i} className="w-12 h-12 shrink-0" /><span className="text-sm flex-1 truncate">{i.name}</span><span className="text-xs mute shrink-0">{note}</span></Link>
  ))}</section>;
}

/* ───────── 收藏 ───────── */
function Saved() {
  const [list, setList] = useState<Outfit[] | null>(null);
  useEffect(() => { supabaseBrowser().from("outfits").select("*").eq("is_favorite", true).order("created_at", { ascending: false }).then(({ data }) => setList((data || []) as Outfit[])); }, []);
  if (!list) return null;
  if (!list.length) return <Empty>还没有收藏。在穿搭详情页点右上角的心形收藏。</Empty>;
  return <div className="grid grid-cols-2 gap-x-3 gap-y-8">{list.map((o) => <LookCard key={o.id} outfit={o} compact />)}</div>;
}

/* ───────── 设置 ───────── */
const ALL_TABLES = ["outfit_items", "outfit_feedback", "wear_history", "daily_briefs", "messages", "conversations", "item_attributes", "item_measurements", "item_sources", "item_images", "purchase_records", "wishlist", "uploads", "outfits", "wardrobe_items", "user_memories", "style_preferences", "body_measurements", "user_profiles", "inspiration_images", "packing_lists", "travel_plans"];
function Settings() {
  const sb = supabaseBrowser();
  const { uid, refresh } = useStore();
  const [cut, setCut] = useState(true);
  const [sure, setSure] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { setCut(localStorage.getItem(BG_KEY) !== "off"); }, []);
  const [studio, setStudio] = useState<string | null>(null);
  async function studioAll() {
    let after: string | null = null, cut = 0, left = 0, guard = 0;
    setStudio("正在把旧照片统一成白底商品图…");
    try {
      do {
        const j: { cut: number; busy: number; next: string | null } = await api("/api/items/studio", after ? { after } : {});
        cut += j.cut; left += j.busy; after = j.next;
        setStudio(`正在处理… 已完成 ${cut} 件`);
      } while (after && ++guard < 100);
      setStudio(!cut && !left ? "所有单品都已经有白底图了。" : `完成：${cut} 件换成了白底图。${left ? `${left} 件背景太杂，${laterNote()}` : ""}`);
      refresh();
    } catch (e) { setStudio((e as Error).message); }
  }
  const laterNote = () => (localStorage.getItem(BG_KEY) === "off" ? "打开上面的“自动去背景”后会在手机上继续处理。" : "会在你打开 app 时由手机上的模型继续处理。");
  async function wipe() {
    if (sure < 2) { setSure(sure + 1); return; }
    setMsg("正在删除…");
    for (const t of ALL_TABLES) await sb.from(t).delete().eq("user_id", uid!);
    for (const dir of ["uploads", "chat"]) {
      const { data } = await sb.storage.from("wardrobe").list(`${uid}/${dir}`, { limit: 1000 });
      if (data?.length) await sb.storage.from("wardrobe").remove(data.map((f) => `${uid}/${dir}/${f.name}`));
    }
    const { data: folders } = await sb.storage.from("wardrobe").list(`${uid}/items`, { limit: 1000 });
    for (const f of folders || []) {
      const { data } = await sb.storage.from("wardrobe").list(`${uid}/items/${f.name}`);
      if (data?.length) await sb.storage.from("wardrobe").remove(data.map((x) => `${uid}/items/${f.name}/${x.name}`));
    }
    setMsg("你的全部数据和照片已删除。"); setSure(0);
  }
  return (
    <div className="space-y-8 text-sm">
      <label className="flex items-start justify-between gap-4">
        <span><span className="block">自动去背景</span><span className="mute text-xs">在你的手机上运行开源模型，第一次会下载约 40MB。关掉后只用裁剪图。</span></span>
        <input type="checkbox" className="mt-1 w-5 h-5" checked={cut} onChange={(e) => { setCut(e.target.checked); localStorage.setItem(BG_KEY, e.target.checked ? "on" : "off"); }} />
      </label>
      <div>
        <button className="btn btn-ghost w-full" disabled={!!studio && studio.startsWith("正在")} onClick={studioAll}>旧照片统一成白底商品图</button>
        <p className="mute text-xs mt-2">只处理还没有白底图的单品。某件抠得不好，可以进单品页点“重做白底图”。</p>
        {studio && <p className="mt-2" role="status">{studio}</p>}
      </div>
      <div>
        <p className="eyebrow mb-3">导出数据</p>
        <div className="grid grid-cols-2 gap-3"><a className="btn btn-ghost" href="/api/export?format=json">全部数据 JSON</a><a className="btn btn-ghost" href="/api/export?format=csv">衣橱 CSV</a></div>
      </div>
      <button className="btn btn-ghost w-full" onClick={async () => { await sb.auth.signOut(); location.href = "/login"; }}>退出登录</button>
      <div className="pt-4 border-t hair">
        <button className="accent underline" onClick={wipe}>{sure === 0 ? "删除我的全部数据" : sure === 1 ? "确定吗？衣橱、照片、记忆、穿搭都会删除" : "最后一次确认：点这里永久删除"}</button>
        {msg && <p className="mt-3" role="status">{msg}</p>}
      </div>
    </div>
  );
}
