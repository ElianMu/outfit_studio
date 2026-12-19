"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { api, useStore } from "@/lib/client/store";
import { supabaseBrowser } from "@/lib/supabase/client";
import { PageHead } from "@/components/ui";
import { ICamera, IImage } from "@/components/icons";
import { shrinkImage } from "@/lib/client/image";

const ST = [["owned", "已拥有"], ["want", "想购买"], ["ordered", "已下单"], ["transit", "运输中"]];
const STATE: Record<string, string> = { queued: "排队中", processing: "识别中", done: "已入库", failed: "失败" };

export default function Add() {
  const { uid, uploads, refreshUploads } = useStore();
  const [status, setStatus] = useState("owned");
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const cam = useRef<HTMLInputElement>(null), lib = useRef<HTMLInputElement>(null);

  async function sendFiles(files: FileList | null) {
    if (!files?.length || !uid) return;
    const list = [...files].slice(0, 40);
    setDone(null);
    const sb = supabaseBrowser();
    const entries: { kind: "image"; storage_path: string }[] = [];
    let sent = 0, next = 0;
    setBusy(`正在上传 0/${list.length}…`);
    // three at a time: much faster on a phone than one by one
    const worker = async () => {
      while (next < list.length) {
        const f = list[next++];
        try {
          const blob = await shrinkImage(f);
          const ext = blob.type === "image/jpeg" ? "jpg" : (f.name.split(".").pop() || "jpg").toLowerCase();
          const path = `${uid}/uploads/${crypto.randomUUID()}.${ext}`;
          const { error } = await sb.storage.from("wardrobe").upload(path, blob, { contentType: blob.type || "image/jpeg" });
          if (!error) entries.push({ kind: "image", storage_path: path });
        } catch { /* skip unreadable file */ }
        setBusy(`正在上传 ${++sent}/${list.length}…`);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    const skippedNote = files.length > 40 ? `（一次最多 40 张，后面 ${files.length - 40} 张请再选一次）` : "";
    if (!entries.length) { setBusy(null); setDone("上传失败，请检查网络后再试。"); return; }
    try {
      await api("/api/uploads", { entries, status, note: note || undefined });
      setDone(`${entries.length} 张已交给 AI${skippedNote}。识别、拆分、裁剪和入库会在后台完成，你现在就可以离开。`);
      setNote("");
    } catch (e) { setDone((e as Error).message); }
    setBusy(null); refreshUploads();
  }
  async function sendText() {
    const t = text.trim(); if (!t) return;
    setBusy("提交中…");
    const isLink = /^https?:\/\/\S+$/i.test(t);
    try {
      await api("/api/uploads", { entries: [{ kind: isLink ? "link" : "text", text: t }], status });
      setText(""); setDone(isLink ? "链接已提交，AI 会联网查这件商品后入库。" : "已提交，AI 会根据描述建立这件单品。");
    } catch (e) { setDone((e as Error).message); }
    setBusy(null); refreshUploads();
  }

  return (
    <main>
      <PageHead en="Upload" title="添加单品" />
      <section className="px-5 pt-6">
        <p className="serif-i text-[18px] leading-snug">上传照片，剩下的交给 AI。</p>
        <p className="text-sm mute mt-2">商品图、模特图、上身照、淘宝订单或详情页截图都可以。一张截图里有几件，就会拆成几件。</p>
        <div className="flex gap-5 mt-6 border-b hair">
          {ST.map(([k, n]) => <button key={k} className="tab" aria-pressed={status === k} onClick={() => setStatus(k)}>{n}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-3 mt-5">
          <button className="plate h-36 flex flex-col items-center justify-center gap-3 text-sm" disabled={!!busy} onClick={() => cam.current?.click()}><ICamera className="w-7 h-7" />拍照</button>
          <button className="plate h-36 flex flex-col items-center justify-center gap-3 text-sm" disabled={!!busy} onClick={() => lib.current?.click()}><IImage className="w-7 h-7" /><span>相册 / 截图<span className="block text-xs mute mt-1">可多选，一次最多 40 张</span></span></button>
        </div>
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { sendFiles(e.target.files); e.target.value = ""; }} />
        <input ref={lib} type="file" accept="image/*" multiple hidden onChange={(e) => { sendFiles(e.target.files); e.target.value = ""; }} />
        <input className="field mt-3 text-sm" placeholder="给这批照片补充一句（可选），如：这是 M 码，实付 1299 元" value={note} onChange={(e) => setNote(e.target.value)} />

        <p className="eyebrow mt-10 mb-3">或者用文字 / 链接</p>
        <textarea className="field min-h-24 text-sm" placeholder={"我买了一件 The Row 黑色羊绒大衣，M 码\n或粘贴商品链接"} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-ghost w-full mt-3" disabled={!!busy || !text.trim()} onClick={sendText}>提交</button>
        {busy && <p className="text-sm mt-4" role="status">{busy}</p>}
        {done && <p className="text-sm mt-4" role="status">{done} <Link href="/wardrobe" className="underline">去衣橱看看</Link></p>}
      </section>

      {uploads.length > 0 && (
        <section className="px-5 pt-10">
          <p className="eyebrow mb-3">最近上传</p>
          {uploads.slice(0, 12).map((u) => (
            <div key={u.id} className="flex items-center justify-between py-2.5 border-b hair text-sm">
              <span className="truncate mr-3">{u.kind === "image" ? "图片" : u.kind === "link" ? "链接" : "文字"}{u.text_input ? ` · ${u.text_input.slice(0, 24)}` : ""}</span>
              <span className={`shrink-0 ${u.state === "failed" ? "accent" : "mute"}`}>{STATE[u.state]}{u.state === "done" ? ` ${u.result_item_ids.length} 件` : ""}</span>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
