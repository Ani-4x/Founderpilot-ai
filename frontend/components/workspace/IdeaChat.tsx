"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, Loader2, MessagesSquare, RotateCcw, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { kitSay } from "@/lib/kit";
import type { ChatMessage, ChatView, Idea } from "@/types";
import { Panel, host, safeHref } from "./parts";
import { Plain } from "@/components/Term";

const BASIS: Record<string, [string, string]> = {
  research: ["Based on this idea's research", "tag-ok"], estimate: ["Estimate · check the assumptions", "tag-warn"], general: ["General guidance", "tag-muted"],
};

/** Renders **bold** inside a line as React nodes; never injects HTML. */
function inline(text: string, seen: Set<string>): ReactNode {
  return <Plain text={text} seen={seen} />;
}

/** Paragraphs and "- " / "1. " lists: the only formatting the advisor is asked to use. */
export function Rich({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const seen = new Set<string>();   // explain each jargon term once per answer
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(<Tag key={blocks.length} className={list.ordered ? "chat-ol" : "chat-ul"}>{list.items.map((item, i) => <li key={i}>{inline(item, seen)}</li>)}</Tag>);
    list = null;
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const bullet = line.match(/^[-*•]\s+(.*)$/), numbered = line.match(/^\d+[.)]\s+(.*)$/);
    if (bullet || numbered) {
      const ordered = !!numbered;
      if (list && list.ordered !== ordered) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
    } else {
      flush();
      if (line) blocks.push(<p key={blocks.length}>{inline(line.replace(/^#+\s*/, ""), seen)}</p>);
    }
  }
  flush();
  return <div className="chat-rich">{blocks}</div>;
}

export function Answer({ m }: { m: ChatMessage }) {
  const [label, cls] = BASIS[m.basis ?? "general"] ?? BASIS.general;
  return <div className="chat-answer">
    <Rich text={m.content} />
    {!!m.highlights?.length && <ul className="chat-highlights" aria-label="Key points">{m.highlights.map((h, i) => <li key={i}>{h}</li>)}</ul>}
    <div className="chat-meta">
      <span className={`tag ${cls}`}>{label}</span>
      {m.sources?.map(url => { const href = safeHref(url); return href && <a key={url} className="claim-src" href={href} target="_blank" rel="noopener noreferrer">{host(url)}</a>; })}
    </div>
  </div>;
}

export default function IdeaChat({ projectId, idea, hasResearch }: { projectId: number; idea: Idea; hasResearch: boolean }) {
  const [view, setView] = useState<ChatView | null>(null);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; question?: string } | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let current = true;
    api.chat(projectId, idea.id).then(v => { if (current) setView(v); })
      .catch((e: Error) => { if (current) setError({ message: e.message }); });
    // Follow-up questions asked from research sections land in this same conversation.
    const refresh = (e: Event) => { if ((e as CustomEvent<number>).detail === idea.id) api.chat(projectId, idea.id).then(v => { if (current) setView(v); }).catch(() => undefined); };
    window.addEventListener("idea-chat-updated", refresh);
    return () => { current = false; window.removeEventListener("idea-chat-updated", refresh); };
  }, [projectId, idea.id]);

  // Bring the newest question to the top of the log so its answer reads from the start; never scrolls the page.
  useEffect(() => {
    const el = log.current;
    const questions = el?.querySelectorAll<HTMLElement>(".chat-q");
    const last = questions?.[questions.length - 1];
    if (el && last) el.scrollTop = last.offsetTop - 4;   // .chat-log is position: relative, so offsetTop is measured from it
  }, [view?.messages.length, pending]);

  async function ask(question: string) {
    const q = question.trim();
    if (q.length < 2 || pending) return;
    setPending(q); setDraft(""); setError(null);
    kitSay("think", 120_000);
    try { setView(await api.ask(projectId, idea.id, q)); kitSay("happy"); }
    catch (e) { setError({ message: (e as Error).message, question: q }); setDraft(q); kitSay("oops"); }
    finally { setPending(null); input.current?.focus(); }
  }
  async function clear() {
    if (pending) return;
    try { setView(await api.clearChat(projectId, idea.id)); setError(null); } catch (e) { setError({ message: (e as Error).message }); }
  }

  const messages = view?.messages ?? [];
  const suggestions = view?.suggestions ?? [];
  return <Panel icon={MessagesSquare} title="Ask anything about this idea" className="idea-chat"
    note={`Answers use this idea, your brief${hasResearch ? " and its research" : ""}. You don't need to re-explain it.`}
    action={messages.length > 0 && <button type="button" className="icon-button" onClick={clear} disabled={!!pending} aria-label="Start a new conversation about this idea" title="Start over"><RotateCcw size={16} /></button>}>
    {(messages.length > 0 || pending) && <div className="chat-log" ref={log} aria-live="polite">
      {messages.map(m => m.role === "user" ? <p key={m.id} className="chat-q">{m.content}</p> : <Answer key={m.id} m={m} />)}
      {pending && <><p className="chat-q">{pending}</p>
        <div className="chat-thinking" role="status"><Loader2 size={15} className="animate-spin" />Thinking about {idea.title}…</div></>}
    </div>}
    {!view && !error && <div className="skeleton h-2 w-2/3" aria-hidden="true" />}
    {error && <div className="chat-error" role="alert"><span>{error.message}</span>
      {error.question && <button type="button" className="link" onClick={() => ask(error.question!)}>Try again</button>}</div>}
    {!pending && suggestions.length > 0 && <div className="chat-suggestions" aria-label="Suggested questions">
      <span><Sparkles size={13} />{messages.length ? "Ask next" : "Try asking"}</span>
      {suggestions.map(s => <button type="button" key={s} onClick={() => ask(s)}>{s}</button>)}
    </div>}
    <form className="chat-input" onSubmit={e => { e.preventDefault(); void ask(draft); }}>
      <label className="sr-only" htmlFor={`ask-${idea.id}`}>Ask a question about {idea.title}</label>
      <textarea id={`ask-${idea.id}`} ref={input} rows={1} maxLength={1000} value={draft} disabled={!!pending}
        placeholder="e.g. Can I start this with limited capital?" onChange={e => setDraft(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(draft); } }} />
      <button type="submit" className="chat-send" disabled={!!pending || draft.trim().length < 2} aria-label="Send question">
        {pending ? <Loader2 size={17} className="animate-spin" /> : <ArrowUp size={17} />}</button>
    </form>
  </Panel>;
}
