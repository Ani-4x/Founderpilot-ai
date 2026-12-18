"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Flag, SlidersHorizontal, Swords, Trophy } from "lucide-react";
import { api } from "@/lib/api";
import { kitSay } from "@/lib/kit";
import type { Idea, Research, ValidationView } from "@/types";
import { Badge, Button, Card, ErrorBox, H, List, SectionNav, SectionTitle, SourceLink, Spinner } from "./ui";
import CriteriaChart from "./CriteriaChart";
import { CompetitorMatrix, EvidenceCards, Sources } from "./ResearchEvidence";

export interface Decision { idea_id: number; reasoning: string; constraints: string; modified_description: string }
const tabs = ["Overview", "Competitors", "Evaluation", "Risks", "Sources"] as const;

function ScoreCard({ score, label }: { score: number; label: string }) {
  return <div className="flex items-center gap-3">
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={5} aria-valuenow={score} className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
      <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-indigo-600 transition-all duration-500" style={{ width: `${score * 20}%` }} />
    </div><span className="whitespace-nowrap text-sm font-semibold tabular-nums">{score} / 5</span>
  </div>;
}

export default function ValidationPanel({ projectId, ideas, research, canDecide, busy, onDecide }: { projectId: number; ideas: Idea[]; research: Research[]; canDecide: boolean; busy: boolean; onDecide: (d: Decision) => void }) {
  const [original, setOriginal] = useState<ValidationView | null>(null);
  const [custom, setCustom] = useState<ValidationView | null>(null);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [err, setErr] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [scoring, setScoring] = useState(false);
  const [tab, select] = useState<typeof tabs[number]>("Overview");
  const [pick, setPick] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [constraints, setConstraints] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    let current = true;
    api.validation(projectId).then(view => { if (current) { setOriginal(view); setWeights(view.weights); } }).catch((e: Error) => { if (current) setErr(e.message); });
    return () => { current = false; };
  }, [projectId, attempt]);

  async function rescore() {
    setErr(null); setScoring(true);
    try { setCustom(await api.rescore(projectId, weights)); kitSay("happy"); } catch (e) { setErr((e as Error).message); } finally { setScoring(false); }
  }

  if (!original) return err ? <><ErrorBox message={err} /><Button variant="secondary" onClick={() => { setErr(null); setAttempt(attempt + 1); }}>Retry loading validation</Button></> : <Spinner label="Loading validation" />;
  const hasWeight = Object.values(weights).some(weight => weight > 0);
  const dirty = Object.keys(weights).some(key => weights[key] !== (custom ?? original).weights[key]);
  const notes = new Set(original.assessments.map(a => a.note).filter(Boolean));
  const sharedNote = original.assessments.length > 1 && notes.size === 1 ? [...notes][0] : null;
  const rankOf = (id: number) => original.ranking.findIndex(r => r.idea_id === id);
  return <div className="space-y-5">
    <SectionNav items={tabs} active={tab} select={select} label="Validation sections" />
    <div className="stage-enter space-y-4" key={tab}>
      {tab === "Overview" && <>
        <CriteriaChart view={original} />
        <div className={`grid gap-4 ${custom ? "xl:grid-cols-2" : ""}`}>
          <Card><SectionTitle icon={Trophy} title="Which idea comes out on top">Each idea's six scores, combined into one overall score.</SectionTitle>
            <ol className="space-y-4">{original.ranking.map(r => <li key={r.idea_id}><p className="font-medium">{r.title}</p><ScoreCard label={r.title} score={r.weighted_score} /><p className="text-xs text-slate-500">{r.evidence_backed_criteria}/{r.total_criteria} scores backed by a source</p></li>)}</ol>
          </Card>
          {custom && <Card><SectionTitle icon={SlidersHorizontal} title="Your ranking">The same scores, using what matters most to you.</SectionTitle>
            <ol className="space-y-4">{custom.ranking.map(r => <li key={r.idea_id}><p className="font-medium">{r.title}</p><ScoreCard label={r.title} score={r.weighted_score} /></li>)}</ol></Card>}
        </div>
        <section className="grid gap-3">
          <div><h2 className="panel-title">Opportunity overview</h2>
            {sharedNote && <p className="panel-note">{sharedNote}</p>}</div>
          <div className="opportunity-cards">{original.ranking.map((row, rank) => {
            const a = original.assessments.find(x => x.idea_id === row.idea_id);
            const idea = ideas.find(i => i.id === row.idea_id);
            return <article key={row.idea_id} className="panel opportunity-card">
              <span className="rank-pill" data-top={rank === 0}>#{rank + 1} · {row.weighted_score} / 5</span>
              <h3>{row.title}</h3>
              {idea?.description && <p>{idea.description}</p>}
              {idea?.target_audience && <p className="text-xs text-slate-500"><b className="font-semibold text-slate-700">Audience</b> · {idea.target_audience}</p>}
              {!!idea?.pros.length && <div><H>Potential advantages</H><List items={idea.pros} tone="green" /></div>}
              {a?.note && !sharedNote && <p className="text-xs text-slate-500">{a.note}</p>}
              <p className="text-xs text-slate-500">{row.evidence_backed_criteria} of {row.total_criteria} scores backed by a source</p>
            </article>;
          })}</div>
        </section></>}
      {tab === "Competitors" && <Card><SectionTitle title="Competitors side by side">Prices we could check, and the evidence behind each row.</SectionTitle><CompetitorMatrix items={research} /></Card>}
      {tab === "Evaluation" && <>
        <Card><SectionTitle icon={SlidersHorizontal} title="What matters most to you?">Move the sliders to change how much each score counts.</SectionTitle><ErrorBox message={err} />
          <div className="grid gap-4 md:grid-cols-2">{Object.entries(original.criteria_labels).map(([k, label]) => <label key={k} className="text-sm"><span className="flex justify-between gap-2">{label}<b className="text-accent">{weights[k]}</b></span>
            <input type="range" min={0} max={5} step={0.5} value={weights[k]} disabled={scoring} onChange={e => { setWeights({ ...weights, [k]: Number(e.target.value) }); kitSay("think", 2200); }} className="mt-2 w-full" /></label>)}</div>
          <div className="mt-4 flex flex-wrap gap-3"><Button disabled={!dirty || !hasWeight} loading={scoring} onClick={rescore}>Apply weights</Button><Button variant="secondary" disabled={scoring} onClick={() => { setWeights(original.weights); setCustom(null); setErr(null); }}>Reset to defaults</Button></div>
          {!hasWeight && <p className="mt-3 text-sm text-slate-500">Give at least one criterion a weight above zero.</p>}
          {custom && <div className="mt-4 space-y-2" role="status"><H>Your adjusted ranking</H>{custom.ranking.map(row => <div key={row.idea_id}><p className="text-sm">{row.title}</p><ScoreCard score={row.weighted_score} label={row.title} /></div>)}</div>}
        </Card>
        <Card><SectionTitle title="Score by score">Open any score to see why it got that number.</SectionTitle>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Criteria scores by solution"><table className="w-full min-w-[470px] text-left text-sm">
            <thead><tr><th scope="col" className="p-3">Criterion</th>{original.assessments.map(a => <th scope="col" className="p-3" key={a.idea_id}>{a.title}</th>)}</tr></thead>
            <tbody>{Object.entries(original.criteria_labels).map(([key, label]) => <tr key={key} className="border-t border-slate-200 align-top"><th scope="row" className="p-3 font-medium">{label}</th>
              {original.assessments.map(a => { const criterion = a.criteria[key]; return <td className="p-3" key={a.idea_id}>{criterion ? <details className="score-detail"><summary><ScoreCard score={criterion.score} label={`${a.title}, ${label}`} /></summary>
                <div className="mt-2 space-y-2"><Badge tone={criterion.evidence_backed ? "green" : "amber"}>{criterion.evidence_backed ? "Backed by a source" : "AI's judgement"}</Badge><p>{criterion.explanation}</p>
                  {criterion.source_urls.map(url => <div key={url}><SourceLink url={url} /></div>)}</div></details> : "Unavailable"}</td>; })}
            </tr>)}</tbody>
          </table></div>
        </Card>
      </>}
      {tab === "Risks" && original.assessments.map(a => <Card key={a.idea_id}><SectionTitle icon={AlertTriangle} title={a.title} />
        <div className="grid gap-4 md:grid-cols-2">{([["What could go wrong", a.risks], ["What could make it hard to build", a.feasibility_concerns], ["Weak spots in how it makes money", a.business_model_weaknesses], ["Questions still open", a.unanswered_questions], ["Quick tests to try", a.experiments]] as const).map(([label, values]) =>
          <div className="rounded-lg bg-slate-50 p-3" key={label}><H>{label}</H><List items={values} tone="amber" /></div>)}</div>
        <details className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3"><summary className="font-medium text-red-700"><Swords size={16} className="mr-2 inline" />Challenge My Idea</summary>
          <div className="mt-4 grid gap-4 md:grid-cols-3"><div><H>Arguments against it</H><List items={a.challenge.counterarguments} /></div>
            <div><H>Things that must be true</H><List items={a.challenge.critical_assumptions} /></div><div><H>Tests that could prove it wrong</H><List items={a.challenge.invalidating_experiments} /></div></div>
        </details></Card>)}
      {tab === "Sources" && <><Card><SectionTitle title="What we checked, and what is unconfirmed" /><EvidenceCards items={research} /></Card><Card><SectionTitle title="Web pages we read" /><Sources items={research} /></Card></>}
    </div>
    {canDecide && <Card className="decision-card scroll-mt-6" id="mvp-decision">
      <SectionTitle icon={Flag} title="Checkpoint 2 · Choose your MVP direction">Pick the one solution you want to build. The planner will turn it into a blueprint using your reasoning and constraints.</SectionTitle>
      <fieldset disabled={busy}><legend className="sr-only">Select one researched solution</legend><div className="decision-options">{[...original.assessments].sort((x, y) => rankOf(x.idea_id) - rankOf(y.idea_id)).map(a => {
        const row = original.ranking.find(r => r.idea_id === a.idea_id);
        return <label key={a.idea_id} className="decision-option"><input type="radio" name="mvp" checked={pick === a.idea_id} onChange={() => setPick(a.idea_id)} />
          <strong>{a.title}</strong>
          {row && <small>Ranked #{rankOf(a.idea_id) + 1} · {row.weighted_score} / 5 · {row.evidence_backed_criteria}/{row.total_criteria} backed by a source</small>}
        </label>;
      })}</div>
      <div className="mt-4 grid gap-3 md:grid-cols-2"><label className="text-sm md:col-span-2">Your reasoning (required)<textarea className="field" rows={2} maxLength={4000} value={reason} onChange={e => setReason(e.target.value)} /></label>
        <label className="text-sm">Business constraints (optional)<textarea className="field" rows={2} maxLength={4000} value={constraints} onChange={e => setConstraints(e.target.value)} /></label>
        <label className="text-sm">Modify the idea (optional)<textarea className="field" rows={2} maxLength={4000} value={description} onChange={e => setDescription(e.target.value)} /></label></div></fieldset>
      <div className="mt-4 flex flex-wrap items-center justify-end gap-3">{pick === null ? <span className="text-xs text-slate-500">Select a solution to continue.</span> : reason.trim().length < 3 ? <span className="text-xs text-slate-500">Add a short reason for your choice.</span> : null}<Button size="lg" loading={busy} disabled={pick === null || reason.trim().length < 3} onClick={() => pick !== null && onDecide({ idea_id: pick, reasoning: reason.trim(), constraints, modified_description: description })}>Approve MVP Planning</Button></div>
    </Card>}
  </div>;
}
