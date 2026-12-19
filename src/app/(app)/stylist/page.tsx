"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, useStore } from "@/lib/client/store";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ItemThumb, LookCard, PageHead } from "@/components/ui";
import { IImage, ISend, IClose } from "@/components/icons";
import type { Outfit } from "@/lib/types";
import { shrinkImage } from "@/lib/client/image";

interface Msg { id: string; role: "user" | "assistant"; content: string; image_paths: string[]; payload: { item_ids?: string[]; outfit_ids?: string[]; memories?: string[] } }
const SUGGEST = ["今天穿什么？", "用我新买的那件衬衫搭一套约会的衣服", "今天想走黑色老钱风，但不要太正式", "我衣橱里缺什么关键单品？", "帮我搭三套适合巴黎街头拍照的衣服"];

type SR = { start: () => void; stop: () => void; lang: string; interimResults: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void };

export default function Stylist() {
  const sb = supabaseBrowser();
  const { uid, byId, url, want } = useStore();
  const [conv, setConv] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [looks, setLooks] = useState<Record<string, Outfit>>({});
  const [text, setText] = useState("");
  const [imgs, setImgs] = useState<{ path: string; preview: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rec, setRec] = useState<SR | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);

  const loadLooks = useCallback(async (ids: string[]) => {
    const need = ids.filter((i) => !looks[i]); if (!need.length) return;
    const { data } = await sb.from("outfits").select("*").in("id", need);
    setLooks((l) => ({ ...l, ...Object.fromEntries((data || []).map((o) => [o.id, o as Outfit])) }));
  }, [sb, looks]);

  const open = useCallback(async (id: string | null) => {
    setConv(id); setMsgs([]);
    if (!id) return;
    const { data } = await sb.from("messages").select("*").eq("conversation_id", id).order("created_at");
    const m = (data || []) as Msg[];
    setMsgs(m); loadLooks(m.flatMap((x) => x.payload?.outfit_ids || []));
    want(m.flatMap((x) => x.image_paths || []));
  }, [sb, loadLooks, want]);

  useEffect(() => {
    sb.from("conversations").select("id").order("updated_at", { ascending: false }).limit(1).then(({ data }) => { if (data?.[0]) open(data[0].id); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);

  async function attach(files: FileList | null) {
    if (!files || !uid) return;
    for (const f of [...files].slice(0, 4 - imgs.length)) {
      const blob = await shrinkImage(f, 1800);
      const path = `${uid}/chat/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from("wardrobe").upload(path, blob, { contentType: "image/jpeg" });
      if (!error) setImgs((x) => [...x, { path, preview: URL.createObjectURL(blob) }]);
    }
  }
  async function send(t = text) {
    const message = t.trim();
    if ((!message && !imgs.length) || busy) return;
    setBusy(true); setErr(null);
    const mine: Msg = { id: "tmp" + Date.now(), role: "user", content: message || "（图片）", image_paths: imgs.map((i) => i.path), payload: {} };
    setMsgs((m) => [...m, mine]); setText("");
    const paths = imgs.map((i) => i.path); setImgs([]);
    want(paths);
    try {
      const r = await api<{ conversation_id: string; reply: string; item_ids: string[]; outfit_ids: string[]; memories: string[] }>("/api/chat", { conversation_id: conv, message, image_paths: paths });
      setConv(r.conversation_id);
      setMsgs((m) => [...m, { id: "a" + Date.now(), role: "assistant", content: r.reply, image_paths: [], payload: { item_ids: r.item_ids, outfit_ids: r.outfit_ids, memories: r.memories } }]);
      loadLooks(r.outfit_ids);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  function mic() {
    const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const C = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!C) { setErr("这个浏览器不支持语音输入"); return; }
    if (rec) { rec.stop(); return; }
    const r = new C(); r.lang = "zh-CN"; r.interimResults = true;
    const base = text;
    r.onresult = (e) => setText(base + Array.from(e.results).map((x) => x[0].transcript).join(""));
    r.onend = () => setRec(null);
    r.start(); setRec(r);
  }

  return (
    <main className="flex flex-col min-h-[calc(100dvh-80px)]">
      <PageHead en="Stylist" title="私人造型师" right={<div className="flex gap-4 text-sm"><Link href="/stylist/studio" className="underline underline-offset-4">工作台</Link><button className="underline underline-offset-4" onClick={() => open(null)}>新对话</button></div>} />
      <div className="flex-1 px-5 pt-5 space-y-6">
        {!msgs.length && (
          <div className="pt-6">
            <p className="serif-i text-[18px] leading-snug">今天想穿成什么样？</p>
            <p className="text-sm mute mt-2">我能看到你的整个衣橱、档案、长期偏好和今天的天气。也可以发商品截图问要不要买，或发一张穿搭图让我用你的衣服复刻。</p>
            <div className="mt-6 space-y-2">{SUGGEST.map((s) => <button key={s} onClick={() => send(s)} className="block w-full text-left text-sm py-3 border-b hair">{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m) => (
          <div key={m.id} className={m.role === "user" ? "flex flex-col items-end" : ""}>
            {!!m.image_paths?.length && <div className="flex gap-2 mb-2">{m.image_paths.map((p) => url(p) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p} src={url(p)} alt="" className="w-20 h-20 object-cover" />) : <div key={p} className="w-20 h-20 plate" />)}</div>}
            <div className={m.role === "user" ? "max-w-[85%] bg-[var(--fg)] text-[var(--bg)] px-4 py-2.5 text-[15px] whitespace-pre-wrap" : "text-[15px] leading-relaxed whitespace-pre-wrap"}>{m.content}</div>
            {!!m.payload?.item_ids?.length && (
              <div className="snap-row gap-2 mt-3">{m.payload.item_ids.map((id) => byId(id) && (
                <Link key={id} href={`/wardrobe/${id}`} className="w-24"><ItemThumb item={byId(id)} className="aspect-square" /><p className="text-[11px] mt-1 truncate">{byId(id)!.name}</p></Link>
              ))}</div>
            )}
            {!!m.payload?.outfit_ids?.length && <div className="snap-row gap-4 mt-4">{m.payload.outfit_ids.map((id) => looks[id] && <div key={id} className="w-[78%]"><LookCard outfit={looks[id]} compact /></div>)}</div>}
            {!!m.payload?.memories?.length && <p className="text-xs mute mt-3">已记住：{m.payload.memories.join("；")}</p>}
          </div>
        ))}
        {busy && <p className="text-sm mute" role="status">造型师正在翻你的衣橱…</p>}
        {err && <p className="text-sm accent">{err}</p>}
        <div ref={end} />
      </div>
      <div className="sticky bottom-[var(--nav-h)] z-20 bg-[var(--bg)] border-t hair px-4 pt-3 pb-3 mt-6">
        {!!imgs.length && <div className="flex gap-2 mb-2">{imgs.map((i) => (
          <div key={i.path} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={i.preview} alt="" className="w-14 h-14 object-cover" />
            <button aria-label="移除" onClick={() => setImgs((x) => x.filter((y) => y.path !== i.path))} className="absolute -top-2 -right-2 w-6 h-6 bg-[var(--fg)] text-[var(--bg)] flex items-center justify-center"><IClose className="w-3 h-3" /></button>
          </div>))}</div>}
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <button type="button" aria-label="附图片" onClick={() => file.current?.click()} className="w-10 h-11 flex items-center justify-center shrink-0"><IImage className="w-5 h-5" /></button>
          <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { attach(e.target.files); e.target.value = ""; }} />
          <textarea rows={1} className="field text-[15px] resize-none max-h-32" placeholder="问问造型师…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
          <button type="button" aria-label="语音输入" onClick={mic} className={`w-10 h-11 shrink-0 text-xs ${rec ? "accent" : "mute"}`}>{rec ? "停止" : "语音"}</button>
          <button aria-label="发送" disabled={busy} className="w-11 h-11 shrink-0 bg-[var(--fg)] text-[var(--bg)] flex items-center justify-center disabled:opacity-40"><ISend /></button>
        </form>
      </div>
    </main>
  );
}
