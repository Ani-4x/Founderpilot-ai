"use client";
import { useState } from "react";
import { Building2, ChevronDown, Globe, Hash, Lightbulb, MapPin, Search, Target, Users, Zap } from "lucide-react";
import type { Channel, CompetitorDive, CompetitorProfile, CustomerDive, Fact, MarketDive, MarketLevel, QA, Range } from "@/types";
import { Panel, host, safeHref } from "@/components/workspace/parts";
import { FactRow, QAList, SourceLink, Sources } from "./QAList";
import { Plain } from "@/components/Term";

type Ctx = { projectId: number; ideaId: number };

// ---------- Key questions ----------

export function KeyQuestions({ data, projectId, ideaId }: Ctx & { data: { questions: QA[] } }) {
  return <Panel icon={Lightbulb} title="Key questions" note="What the research says about the questions that decide whether to build this. Open one to see the evidence.">
    <QAList items={data.questions} projectId={projectId} ideaId={ideaId} />
  </Panel>;
}

// ---------- Competitors ----------

const GROUPS: { key: keyof Pick<CompetitorProfile, "pricing" | "company" | "product" | "positioning">; q: string }[] = [
  { key: "pricing", q: "How do they charge, and how much?" },
  { key: "company", q: "How big are they, and how did they grow?" },
  { key: "product", q: "What problem do they solve, and where do they fall short?" },
  { key: "positioning", q: "How do they position themselves?" },
];

function count(facts: Fact[]) {
  const known = facts.filter(f => f.status !== "unavailable").length;
  const verified = facts.filter(f => f.status === "verified").length;
  return `${known} of ${facts.length} found${verified ? ` · ${verified} verified` : ""}`;
}

function CompetitorCard({ c }: { c: CompetitorProfile }) {
  const [open, setOpen] = useState<string | null>("pricing");
  const site = c.website && safeHref(c.website);
  return <article className="panel comp-card">
    <header>
      <span className="stage-icon"><Building2 size={18} /></span>
      <div className="min-w-0"><h3>{c.name}</h3>{site && <a className="claim-src" href={site} target="_blank" rel="noopener noreferrer">{host(c.website!)}</a>}</div>
    </header>
    {c.summary && <p className="comp-summary"><Plain text={c.summary} /></p>}
    {!!c.features.length && <ul className="chip-list" aria-label="Main features">{c.features.map(f => <li key={f}>{f}</li>)}</ul>}
    <div className="qa-list compact">{GROUPS.map(g => {
      const facts = c[g.key]; const expanded = open === g.key;
      return <div key={g.key} className="qa-item" data-open={expanded}>
        <h4><button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : g.key)}>
          <span>{g.q}</span><small>{facts.length ? count(facts) : "Nothing found"}</small><ChevronDown size={17} /></button></h4>
        {expanded && <div className="qa-body">{facts.length ? <dl className="fact-list">{facts.map((f, i) => <FactRow key={i} f={f} />)}</dl>
          : <p className="empty-note">The sources we checked say nothing about this.</p>}</div>}
      </div>;
    })}</div>
    <Sources items={c.sources} label="Checked" />
  </article>;
}

export function Competitors({ data, projectId, ideaId }: Ctx & { data: CompetitorDive }) {
  if (!data.competitors.length) return <Panel icon={Building2} title="No direct competitors found">
    <p className="text-sm leading-relaxed text-slate-700">The searches did not turn up a product that clearly solves the same problem for the same customers. That is not proof none exist: search for how your customers solve this today, including spreadsheets, agencies and manual workarounds.</p>
  </Panel>;
  return <div className="grid gap-[18px]">
    <Panel icon={Target} title="Competitive opportunity" note={`What ${data.competitors.length} competitor${data.competitors.length === 1 ? "" : "s"} do well, miss, and where you could stand out.`}>
      <QAList items={data.questions} projectId={projectId} ideaId={ideaId} />
    </Panel>
    <div className="comp-grid">{data.competitors.map(c => <CompetitorCard key={c.name} c={c} />)}</div>
  </div>;
}

// ---------- Customers ----------

const CHANNEL_ICON: Record<string, typeof Globe> = { subreddit: Hash, forum: Users, community: Users, social: Users, keyword: Search, event: MapPin, offline: MapPin };

function ChannelChip({ c }: { c: Channel }) {
  const Icon = CHANNEL_ICON[c.type] ?? Globe;
  const href = c.url ? safeHref(c.url) : undefined;
  return <li className="channel" data-status={c.status}>
    <div className="channel-head"><Icon size={15} />{href ? <a href={href} target="_blank" rel="noopener noreferrer">{c.name}</a> : <strong>{c.name}</strong>}
      <span className={`tag ${c.status === "verified" ? "tag-ok" : "tag-hyp"}`} title={c.status === "verified" ? "Mentioned in a source we retrieved" : "Suggested by the AI, not seen in the sources"}>
        {c.status === "verified" ? "Seen in sources" : "Suggestion"}</span></div>
    <span className="channel-type">{c.type}</span>
    {c.detail && <p><Plain text={c.detail} /></p>}
    {c.status === "verified" && c.source_url && <SourceLink url={c.source_url} />}
  </li>;
}

export function Customers({ data, projectId, ideaId }: Ctx & { data: CustomerDive }) {
  return <div className="grid gap-[18px]">
    <Panel icon={Users} title="Who your customers are" note="Segments, early adopters, and the moments they need this.">
      {!!data.segments.length && <div className="segment-grid">{data.segments.map(s => <div key={s.name} className="segment"><strong>{s.name}</strong>{s.description && <p><Plain text={s.description} /></p>}</div>)}</div>}
      {data.early_adopters && <div className="callout"><Zap size={16} /><div><b>Who will probably buy first</b><p><Plain text={data.early_adopters} /></p></div></div>}
      <div className="two-lists">
        {!!data.triggers.length && <div><h3 className="eyebrow">When they need it</h3><ul className="dot-list">{data.triggers.map(t => <li key={t}>{t}</li>)}</ul></div>}
        {!!data.needs.length && <div><h3 className="eyebrow">What they want</h3><ul className="dot-list" style={{ ["--dot" as string]: "rgb(var(--indigo-500))" }}>{data.needs.map(t => <li key={t}>{t}</li>)}</ul></div>}
      </div>
    </Panel>
    <Panel icon={MapPin} title="Where to find them" note="Communities, platforms and searches. 'Seen in sources' means a page we retrieved mentions it.">
      <ul className="channel-list">{[...data.channels].sort((a, b) => Number(b.status === "verified") - Number(a.status === "verified")).map(c => <ChannelChip key={c.name} c={c} />)}</ul>
      {!!data.search_keywords.length && <div className="channel-group"><h3 className="eyebrow">What they search for</h3>
        <ul className="chip-list">{data.search_keywords.map(k => <li key={k}><Search size={12} />{k}</li>)}</ul></div>}
    </Panel>
    <Panel icon={Target} title="How to reach your first customers">
      <div className="two-lists">
        {!!data.first_10.length && <div><h3 className="eyebrow">First 10 customers</h3><ol className="step-list">{data.first_10.map(s => <li key={s}>{s}</li>)}</ol></div>}
        {!!data.first_100.length && <div><h3 className="eyebrow">Getting to 100</h3><ol className="step-list">{data.first_100.map(s => <li key={s}>{s}</li>)}</ol></div>}
      </div>
      {!!data.acquisition.length && <div className="mt-4"><h3 className="eyebrow mb-2">Ways to find customers to try</h3><dl className="fact-list">{data.acquisition.map((a, i) =>
        <div key={i} className="fact-row"><dt>{a.channel || "Channel"}</dt><dd><span className="fact-value">{a.tactic}</span>{a.why && <span className="text-xs text-slate-500">{a.why}</span>}</dd></div>)}</dl></div>}
    </Panel>
    <Panel icon={Lightbulb} title="Questions founders ask"><QAList items={data.questions} projectId={projectId} ideaId={ideaId} openFirst={false} /></Panel>
  </div>;
}

// ---------- Market size ----------

export function money(n: number, currency: string) {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }).format(n); }
  catch { return `${currency} ${Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n)}`; }
}
// Customer counts are whole people or businesses.
const compact = (n: number) => Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: n < 1000 ? 0 : 1 }).format(Math.round(n));
const range = (r: { low: number; high: number }, f: (n: number) => string) => r.low === r.high || f(r.low) === f(r.high) ? f(r.high) : `${f(r.low)}–${f(r.high)}`;
const LEVEL: Record<MarketLevel["key"], [string, string]> = {
  tam: ["Total", "Everyone who could ever buy this (TAM)"], sam: ["Reachable", "The part your product can actually serve (SAM)"],
  som: ["Winnable", "What you could realistically win (SOM)"],
};

/** Nested circles sized by the square root of each value, so areas compare honestly; very small inner circles get a minimum size. */
function Circles({ levels, currency }: { levels: MarketLevel[]; currency: string }) {
  const [tam, sam, som] = levels;
  const v = (l: MarketLevel) => l.value?.high ?? 0;
  const R = 120, base = 250;
  const rSam = tam.value && sam.value ? Math.max(44, Math.min(R - 14, R * Math.sqrt(v(sam) / v(tam)))) : R * 0.66;
  const rSom = sam.value && som.value ? Math.max(22, Math.min(rSam - 14, rSam * Math.sqrt(v(som) / v(sam)))) : rSam * 0.5;
  const scaled = !!(tam.value && sam.value && som.value) && R * Math.sqrt(v(som) / v(tam)) >= 22 && R * Math.sqrt(v(sam) / v(tam)) >= 44;
  const circle = (l: MarketLevel, r: number, cls: string) => <g className={cls} data-missing={!l.value}>
    <circle cx="150" cy={base - r} r={r} />
    {r > 40 && <text x="150" y={base - 2 * r + 24} textAnchor="middle" className="c-key">{LEVEL[l.key][0]}</text>}
    {r > 40 && <text x="150" y={base - 2 * r + 42} textAnchor="middle" className="c-val">{l.value ? money(l.value.high, currency) : "?"}</text>}
  </g>;
  return <figure className="market-circles">
    <svg viewBox="0 0 300 256" role="img" aria-label={levels.map(l => `${LEVEL[l.key][0]} ${l.value ? range(l.value, n => money(n, currency)) : "insufficient data"}`).join(", ")}>
      {circle(tam, R, "c-tam")}{circle(sam, rSam, "c-sam")}{circle(som, rSom, "c-som")}
    </svg>
    {!scaled && <figcaption>Inner circles are enlarged to stay readable; the figures show the real sizes.</figcaption>}
  </figure>;
}

function RangeLine({ label, r, fmt }: { label: string; r: Range | null | undefined; fmt: (n: number) => string }) {
  if (!r) return <div className="fact-row" data-status="unavailable"><dt>{label}</dt><dd><span className="fact-value">Not enough data</span></dd></div>;
  return <div className="fact-row" data-status={r.status ?? "estimate"}><dt>{label}</dt><dd>
    <span className="fact-value">{range(r, fmt)}</span>
    <span className="fact-meta"><span className={`tag ${r.status === "verified" ? "tag-ok" : "tag-warn"}`}>{r.status === "verified" ? "Checked ✓" : "Best guess"}</span><SourceLink url={r.source_url} /></span>
    {r.explanation && <span className="text-xs text-slate-600"><Plain text={r.explanation} /></span>}
    {r.quote && <q className="fact-quote">{r.quote}</q>}
  </dd></div>;
}

export function Market({ data, projectId, ideaId }: Ctx & { data: MarketDive }) {
  const ready = data.levels.some(l => l.value);
  return <div className="grid gap-[18px]">
    <Panel icon={Target} title="Market opportunity" note={`Worked out from real counts: number of ${data.customer_unit} × what each one pays per year. All figures are yearly, in ${data.currency}.`}
      action={<span className="conf-badge" data-level={data.confidence}>{{ high: "Fairly sure", medium: "Rough estimate", low: "Very rough guess" }[data.confidence]}</span>}>
      {!ready && <p className="callout warn"><span>There was not enough data to size this market. The inputs that are missing are marked below; treat any figure here as unknown rather than zero.</span></p>}
      <div className="market-layout">
        <Circles levels={data.levels} currency={data.currency} />
        <div className="market-levels">{data.levels.map(l => <div key={l.key} className="market-level" data-key={l.key}>
          <div className="ml-head"><b>{LEVEL[l.key][0]}</b><span>{LEVEL[l.key][1]}</span></div>
          <strong>{l.value ? range(l.value, n => money(n, data.currency)) : "Insufficient data"}</strong>
          <p>{l.customers ? `${range(l.customers, compact)} ${data.customer_unit}` : "Customer count unknown"}{l.scope && ` · ${l.scope}`}</p>
          {l.definition && <p className="ml-def"><Plain text={l.definition} /></p>}
          {l.key === "som" && l.capture_pct && <p className="ml-def"><b>{range(l.capture_pct, n => `${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}%`)}</b> of the reachable market within {l.timeframe_years} years{l.rationale && <>: <Plain text={l.rationale} /></>}</p>}
        </div>)}</div>
      </div>
      {!!data.notes.length && <ul className="market-notes">{data.notes.map(n => <li key={n}><Plain text={n} /></li>)}</ul>}
    </Panel>
    <Panel icon={Search} title="How we worked it out" note="Each number used, where it came from, and whether a web page backs it up.">
      <dl className="fact-list">
        <RangeLine label="What one customer pays per year" r={data.revenue_per_customer} fmt={n => money(n, data.currency)} />
        {data.levels.map(l => <RangeLine key={l.key} label={`${LEVEL[l.key][0]} market: number of ${data.customer_unit}`} r={l.customers} fmt={compact} />)}
        {data.levels[2]?.capture_pct && <RangeLine label="Share you could capture" r={data.levels[2].capture_pct} fmt={n => `${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}%`} />}
        {data.assumptions.map((a, i) => <FactRow key={i} f={a} />)}
      </dl>
      <Sources items={data.sources} label="Searched" />
    </Panel>
    <Panel icon={Lightbulb} title="Questions about the market"><QAList items={data.questions} projectId={projectId} ideaId={ideaId} openFirst={false} /></Panel>
  </div>;
}
