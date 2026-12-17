"use client";
import { useId, useState } from "react";
import { ArrowUp, ChevronDown, CornerDownRight, ExternalLink, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import type { ChatMessage, Fact, QA, SourceRef } from "@/types";
import { host, safeHref } from "@/components/workspace/parts";
import { Answer, Rich } from "@/components/workspace/IdeaChat";
import { Plain } from "@/components/Term";

export const FACT_STATUS: Record<Fact["status"], [string, string, string]> = {
  verified: ["Checked ✓", "tag-ok", "We found this exact wording on a web page we read"],
  estimate: ["Best guess", "tag-warn", "An estimate worked out by the AI, not a number from a source"],
  interpretation: ["AI's opinion", "tag-hyp", "The AI's reading of the sources, not a quoted fact"],
  unavailable: ["Not found", "tag-muted", "None of the pages we read mention this"],
};

export function SourceLink({ url, children }: { url?: string; children?: React.ReactNode }) {
  const href = url && safeHref(url);
  return href ? <a className="claim-src" href={href} target="_blank" rel="noopener noreferrer">{children ?? host(url!)}</a> : null;
}

export function FactRow({ f }: { f: Fact }) {
  const [label, cls, hint] = FACT_STATUS[f.status];
  return <div className="fact-row" data-status={f.status}>
    <dt>{f.label}</dt>
    <dd>
      <span className="fact-value">{f.status === "unavailable" ? "Not found in the pages we read" : <Plain text={f.value} />}</span>
      <span className="fact-meta"><span className={`tag ${cls}`} title={hint}>{label}</span><SourceLink url={f.source_url} /></span>
      {f.quote && <q className="fact-quote" title="The exact words on the source page">{f.quote}</q>}
    </dd>
  </div>;
}

/** One link per site, first five visible: references without the clutter. */
export function Sources({ items, label = "Sources" }: { items: SourceRef[]; label?: string }) {
  const [all, setAll] = useState(false);
  const bySite = new Map<string, SourceRef>();
  for (const s of items) if (safeHref(s.url) && !bySite.has(host(s.url))) bySite.set(host(s.url), s);
  const list = [...bySite.values()];
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, 5);
  return <div className="qa-sources"><span>{label}</span>{shown.map(s =>
    <a key={s.url} href={safeHref(s.url)} target="_blank" rel="noopener noreferrer" title={s.title}>{host(s.url)}<ExternalLink size={11} /></a>)}
    {list.length > 5 && <button type="button" className="link text-xs" onClick={() => setAll(!all)}>{all ? "Show fewer" : `+${list.length - 5} more`}</button>}
  </div>;
}

const CONF: Record<QA["confidence"], string> = { high: "Strong evidence", medium: "Some evidence", low: "Little evidence" };

function FollowUp({ projectId, ideaId, question }: { projectId: number; ideaId: number; question: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<ChatMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  async function send() {
    const q = text.trim();
    if (q.length < 2 || busy) return;
    setBusy(true); setError(null);
    try {
      const view = await api.ask(projectId, ideaId, `Follow-up on "${question}": ${q}`);
      setReply([...view.messages].reverse().find(m => m.role === "assistant") ?? null);
      setText("");
      window.dispatchEvent(new CustomEvent("idea-chat-updated", { detail: ideaId }));
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <div className="qa-followup">
    {reply && <Answer m={reply} />}
    {error && <p className="chat-error">{error}</p>}
    <form className="chat-input" onSubmit={e => { e.preventDefault(); void send(); }}>
      <CornerDownRight size={15} className="flex-none self-center text-slate-500" />
      <label htmlFor={id} className="sr-only">Ask a follow-up about: {question}</label>
      <textarea id={id} rows={1} maxLength={800} value={text} disabled={busy} placeholder="Ask a follow-up about this…"
        onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
      <button type="submit" className="chat-send" disabled={busy || text.trim().length < 2} aria-label="Send follow-up">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowUp size={16} />}</button>
    </form>
  </div>;
}

/** One answer, easiest part first: the bottom line, the key points, the explanation, then the evidence on request. */
function QABody({ q }: { q: QA }) {
  const short = q.short_answer?.trim();
  const points = !!q.highlights.length && <div className="qa-part"><h4 className="qa-sub">Key points</h4>
    <ul className="chat-highlights">{q.highlights.map((h, n) => <li key={n}><Plain text={h} /></li>)}</ul></div>;
  const details = <div className="qa-part">{short && <h4 className="qa-sub">The details</h4>}<Rich text={q.answer} /></div>;
  return <>
    {short && <p className="qa-short"><span className="qa-short-tag">In short</span><span><Plain text={short} /></span></p>}
    {short ? <>{points}{details}</> : <>{details}{points}</>}
    {!!q.facts.length && <details className="qa-evidence"><summary>Show the evidence ({q.facts.length} {q.facts.length === 1 ? "fact" : "facts"})</summary>
      <dl className="fact-list">{q.facts.map((f, n) => <FactRow key={n} f={f} />)}</dl></details>}
  </>;
}

/** "People also ask"-style questions: collapsed by default, each opening to a direct answer, evidence and a follow-up box. */
export function QAList({ items, projectId, ideaId, openFirst = true }: { items: QA[]; projectId: number; ideaId: number; openFirst?: boolean }) {
  const [open, setOpen] = useState<number | null>(openFirst && items.length ? 0 : null);
  const base = useId();
  if (!items.length) return <p className="empty-note">No questions were produced for this section.</p>;
  return <div className="qa-list">{items.map((q, i) => {
    const expanded = open === i;
    return <div key={i} className="qa-item" data-open={expanded}>
      <h3><button type="button" aria-expanded={expanded} aria-controls={`${base}-${i}`} onClick={() => setOpen(expanded ? null : i)}>
        <span>{q.question}</span><span className="qa-conf" data-level={q.confidence} title={CONF[q.confidence]} /><ChevronDown size={18} />
      </button></h3>
      {expanded && <div id={`${base}-${i}`} className="qa-body">
        <QABody q={q} />
        <div className="qa-foot"><span className="qa-conf-label" data-level={q.confidence}>How sure: {CONF[q.confidence]}</span><Sources items={q.sources} /></div>
        <FollowUp projectId={projectId} ideaId={ideaId} question={q.question} />
      </div>}
    </div>;
  })}</div>;
}
