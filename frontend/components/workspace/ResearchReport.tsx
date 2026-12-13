"use client";
import { useState } from "react";
import { AlertTriangle, ArrowRight, BarChart3, Building2, CheckCircle2, Clock, ExternalLink, FileSearch, FileText, FlaskConical, Layers, MessageSquareQuote, ScrollText } from "lucide-react";
import type { Idea, Research } from "@/types";
import { IdeaList, Panel, ReportHero, host, safeHref } from "./parts";
import IdeaChat from "./IdeaChat";
import { VALUE_TYPES } from "./ValueType";

const STATUS: Record<string, [string, string]> = {
  fetched_verified: ["Verified", "tag-ok"], failed: ["Failed", "tag-bad"],
};

/** Research results laid out like the design reference, using only data the research agent actually recorded. */
export default function ResearchReport({ projectId, ideas, research }: { projectId: number; ideas: Idea[]; research: Research[] }) {
  const [focus, setFocus] = useState<number | null>(research[0]?.idea_id ?? null);
  const [allSources, setAllSources] = useState(false);
  const [allClaims, setAllClaims] = useState(false);
  const researched = research.map(r => ideas.find(i => i.id === r.idea_id) ?? { id: r.idea_id, title: r.idea_title, description: "", target_audience: "", pros: [], cons: [], complexity: "", assumptions: [], selected: true });
  const r = research.find(x => x.idea_id === focus) ?? research[0];
  if (!r) return <Panel icon={FileSearch} title="No research saved yet"><p className="text-sm text-slate-600">Findings appear here once the research step finishes.</p></Panel>;
  const idea = researched.find(i => i.id === r.idea_id);
  const claims = [...r.claims].sort((x, y) => Number(y.status === "source_supported") - Number(x.status === "source_supported"));
  const supported = r.claims.filter(c => c.status === "source_supported").length;
  const verified = r.sources.filter(s => s.verification_status === "fetched_verified").length;
  const sources = allSources ? r.sources : r.sources.slice(0, 4);

  return <div className="ws-grid">
    <div className="ws-col">
      <IdeaList title={`Researched Ideas (${researched.length})`} note="Select an idea to view its report." ideas={researched}
        focus={r.idea_id} onFocus={id => { setFocus(id); setAllClaims(false); setAllSources(false); }} isSelected={() => true} />
    </div>

    <div className="ws-col">
      <ReportHero kicker={`Research report${idea?.value_type ? ` · ${VALUE_TYPES[idea.value_type].label}` : ""}`} title={r.idea_title} description={idea?.description} badge="Shortlisted" />
      <div className="metric-row">
        <div className="metric"><Building2 size={20} strokeWidth={1.6} /><div><b>{r.competitors.length}</b><span>Verified competitors</span></div></div>
        <div className="metric"><BarChart3 size={20} strokeWidth={1.6} /><div><b>{supported}/{r.claims.length}</b><span>Claims supported by a source</span></div></div>
        <div className="metric"><FileText size={20} strokeWidth={1.6} /><div><b>{verified}/{r.sources.length}</b><span>Pages fetched &amp; verified</span></div></div>
        <div className="metric"><Clock size={20} strokeWidth={1.6} /><div><b>{Math.round(r.duration_seconds)}s</b><span>{r.iterations} search round{r.iterations === 1 ? "" : "s"}</span></div></div>
      </div>

      <div className="split">
        <Panel icon={MessageSquareQuote} title="Key Claims from Research" note={`${supported} of ${r.claims.length} backed by a quote found on the source page.`}>
          {r.claims.length ? <ul className="claim-list">{(allClaims ? claims : claims.slice(0, 8)).map((c, i) => {
            const ok = c.status === "source_supported"; const href = safeHref(c.source_url);
            return <li key={i} className="claim">
              <div className="claim-head">
                <span className={`tag ${ok ? "tag-ok" : "tag-hyp"}`}>{ok ? <CheckCircle2 size={13} /> : <FlaskConical size={13} />}{ok ? "Source-supported" : "Hypothesis"}</span>
                {href && <a className="claim-src" href={href} target="_blank" rel="noopener noreferrer">{host(c.source_url)}</a>}
              </div>
              <p className="claim-text">{c.claim}</p>
              {ok && c.quote && c.quote !== c.claim && <blockquote className="claim-quote">“{c.quote}”</blockquote>}
            </li>; })}</ul> : <p className="empty-note">No claims were extracted.</p>}
          {r.claims.length > 8 && <button type="button" className="more-link mt-2" onClick={() => setAllClaims(!allClaims)}>
            {allClaims ? "Show fewer claims" : `Show all ${r.claims.length} claims`}</button>}
        </Panel>
        <Panel icon={AlertTriangle} title="Missing Information">
          {r.missing_information.length ? <ul className="dot-list">{r.missing_information.map((m, i) => <li key={i}>{m}</li>)}</ul> : <p className="empty-note">No gaps recorded.</p>}
        </Panel>
      </div>

      {idea && <IdeaChat key={idea.id} projectId={projectId} idea={idea} hasResearch />}

      <Panel icon={Layers} title={`Sources (${r.sources.length})`}
        action={r.sources.length > 4 && <button type="button" className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline" onClick={() => setAllSources(!allSources)}>
          {allSources ? "Show fewer" : "View all sources"} <ArrowRight size={14} /></button>}>
        {sources.length ? sources.map((s, i) => {
          const [label, cls] = STATUS[s.verification_status] ?? [s.verification_status.replace(/_/g, " "), "tag-muted"]; const href = safeHref(s.url);
          return <div key={i} className="source-row">
            <FileText size={16} />
            {href ? <a className="title" href={href} target="_blank" rel="noopener noreferrer" title={s.url}>{s.title || s.url} <span className="host">— {host(s.url)}</span></a> : <span className="title">{s.title || s.url}</span>}
            <span className={`tag ${cls}`}>{label}</span>
            {href ? <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${s.title || s.url}`} className="text-slate-600 hover:text-accent"><ExternalLink size={16} /></a> : <span />}
          </div>; }) : <p className="empty-note">No sources were recorded.</p>}
      </Panel>
    </div>

    <div className="ws-col">
      <Panel icon={BarChart3} title="Competitor Comparison">
        {r.competitors.length ? <div className="-mx-[18px] overflow-x-auto"><table className="comp-table">
          <thead><tr><th className="pl-[18px]">Competitor</th><th>Focus</th><th>Strengths</th><th>Limitations</th></tr></thead>
          <tbody>{r.competitors.map((c, i) => <tr key={i}>
            <td className="pl-[18px]">{c.name}{c.pricing && <span className="sans mt-1 block text-[11px] font-normal text-slate-500">{c.pricing}</span>}</td>
            <td><span className="clamp">{c.features.slice(0, 2).join(", ") || "—"}</span></td><td><span className="clamp">{c.strengths.slice(0, 2).join(", ") || "—"}</span></td><td><span className="clamp">{c.weaknesses.slice(0, 2).join(", ") || "—"}</span></td>
          </tr>)}</tbody></table></div> :
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">No competitor could be verified against a fetched page. That is not proof none exist.</p>}
        {r.competitors.length > 0 && <p className="panel-note mt-3">Names and prices are checked against the source page. Focus, strengths and limitations are the AI&apos;s reading of that page.</p>}
      </Panel>
      <Panel icon={ScrollText} title="Research Log">
        <ul className="check-list">
          {r.queries_used.map((q, i) => <li key={`q${i}`}><FileSearch size={16} /><span>Searched: “{q}”</span></li>)}
          {r.failures.map((f, i) => <li key={`f${i}`} className="text-red-700"><AlertTriangle size={16} /><span>{f}</span></li>)}
        </ul>
        {!r.queries_used.length && !r.failures.length && <p className="empty-note">No activity recorded.</p>}
      </Panel>
    </div>
  </div>;
}
