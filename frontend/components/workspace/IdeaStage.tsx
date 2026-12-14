"use client";
import { useState } from "react";
import { CheckCircle2, CircleAlert, FlaskConical, Gauge, ListChecks, RefreshCw, ThumbsDown, ThumbsUp, Users, Check, X } from "lucide-react";
import type { Idea } from "@/types";
import { IdeaList, Panel, ReportHero } from "./parts";
import { ValuePanel, VALUE_TYPES } from "./ValueType";
import IdeaChat from "./IdeaChat";

type Props = {
  projectId: number; ideas: Idea[]; editable: boolean; selected: number[]; focus: number | null; setFocus: (id: number) => void;
  toggle: (id: number) => void; notes: string; setNotes: (v: string) => void; busy: boolean;
  refreshing: boolean; onRefresh: (guidance: string) => Promise<boolean>; classifying: boolean;
};

/** Idea selection (Checkpoint 1): idea list on the left, the focused idea in the middle, shortlist + notes alongside. */
export default function IdeaStage({ projectId, ideas, editable, selected, focus, setFocus, toggle, notes, setNotes, busy, refreshing, onRefresh, classifying }: Props) {
  const batches = [...new Set(ideas.map(i => i.batch ?? 1))].sort((a, b) => b - a);
  const latest = batches[0] ?? 1;
  const [view, setView] = useState<number | "all">("all");
  const [steering, setSteering] = useState(false);
  const [guidance, setGuidance] = useState("");
  // Follow the newest set after a refresh; "all" stays "all".
  const shownBatch = view === "all" || batches.includes(view) ? view : latest;
  const listed = (shownBatch === "all" ? [...ideas].sort((a, b) => (b.batch ?? 1) - (a.batch ?? 1)) : ideas.filter(i => (i.batch ?? 1) === shownBatch));

  const isSelected = (i: Idea) => editable ? selected.includes(i.id) : i.selected;
  const idea = ideas.find(i => i.id === focus) ?? listed[0] ?? ideas[0];
  const shortlist = ideas.filter(isSelected);
  if (!idea) return null;

  async function refresh() {
    if (await onRefresh(guidance)) { setView(batches.length ? Math.max(...batches) + 1 : 2); setSteering(false); setGuidance(""); }
  }

  const toolbar = <div className="idea-toolbar">
    {batches.length > 1 && <div className="batch-tabs" role="group" aria-label="Idea sets">
      {batches.map(b => <button key={b} type="button" aria-pressed={shownBatch === b} onClick={() => setView(b)}>
        Set {b}{b === latest && <span> · new</span>}</button>)}
      <button type="button" aria-pressed={shownBatch === "all"} onClick={() => setView("all")}>All ({ideas.length})</button>
    </div>}
    {editable && !steering && <button type="button" className="refresh-button" disabled={refreshing || busy} onClick={() => setSteering(true)}>
      <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />{refreshing ? "Generating a fresh set…" : "Refresh ideas"}</button>}
    {editable && steering && <form className="refresh-form" onSubmit={e => { e.preventDefault(); void refresh(); }}>
      <label htmlFor="refresh-guidance">What should the new set explore? <span>(optional)</span></label>
      <input id="refresh-guidance" className="field" maxLength={500} value={guidance} disabled={refreshing} autoFocus
        placeholder="e.g. consumer apps, lower budget, subscription models" onChange={e => setGuidance(e.target.value)} />
      <p>Uses your original brief. Earlier ideas and your shortlist are kept.</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="cta cta-small" disabled={refreshing}><RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />{refreshing ? "Generating…" : "Generate new set"}</button>
        <button type="button" className="cta cta-small cta-secondary" disabled={refreshing} onClick={() => setSteering(false)}><X size={14} />Cancel</button>
      </div>
    </form>}
  </div>;

  const ghosts = refreshing ? <div className="grid gap-2.5" role="status" aria-label="Generating new ideas">{[0, 1, 2].map(i =>
    <div key={i} className="ghost-card"><div className="skeleton h-2.5 w-2/3" /><div className="skeleton h-2 w-full" /><div className="skeleton h-2 w-1/3" /></div>)}</div> : null;

  return <div className="ws-grid">
    <div className="ws-col">
      <IdeaList title={`Generated Ideas (${ideas.length})`} note={editable ? "Select 1–3 ideas to research in depth, from any set." : "Ideas you shortlisted for research are checked."}
        ideas={listed} focus={idea.id} onFocus={setFocus} isSelected={isSelected} toolbar={toolbar} before={ghosts} classifying={classifying}
        onToggle={editable ? toggle : undefined} canToggle={i => !busy && !refreshing && (selected.includes(i.id) || selected.length < 3)} />
    </div>

    <div className="ws-col">
      <ReportHero kicker={`Idea brief${idea.value_type ? ` · ${VALUE_TYPES[idea.value_type].label}` : ""}`} title={idea.title} description={idea.description}
        badge={isSelected(idea) ? (editable ? "Selected" : "Shortlisted") : undefined} />
      <div className="metric-row">
        <div className="metric"><Gauge size={20} strokeWidth={1.6} /><div><b className="cap">{idea.complexity || "—"}</b><span>Implementation complexity</span></div></div>
        <div className="metric"><ThumbsUp size={20} strokeWidth={1.6} /><div><b>{idea.pros.length}</b><span>Advantages identified</span></div></div>
        <div className="metric"><ThumbsDown size={20} strokeWidth={1.6} /><div><b>{idea.cons.length}</b><span>Challenges identified</span></div></div>
        <div className="metric"><FlaskConical size={20} strokeWidth={1.6} /><div><b>{idea.assumptions.length}</b><span>Assumptions to validate</span></div></div>
      </div>
      <IdeaChat key={idea.id} projectId={projectId} idea={idea} hasResearch={false} />
      <div className="split">
        <Panel icon={CheckCircle2} title="Advantages">
          {idea.pros.length ? <ul className="check-list">{idea.pros.map((x, i) => <li key={i}><Check size={16} />{x}</li>)}</ul> : <p className="empty-note">None listed</p>}
        </Panel>
        <Panel icon={CircleAlert} title="Challenges">
          {idea.cons.length ? <ul className="dot-list" style={{ ["--dot" as string]: "rgb(var(--red-700))" }}>{idea.cons.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="empty-note">None listed</p>}
        </Panel>
      </div>
      <Panel icon={FlaskConical} title="Assumptions to Validate" note="Research will look for evidence for or against these.">
        {idea.assumptions.length ? <ul className="dot-list">{idea.assumptions.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="empty-note">None listed</p>}
      </Panel>
    </div>

    <div className="ws-col">
      <ValuePanel idea={idea} pending={classifying} />
      <Panel icon={Users} title="Target Audience">
        <p className="text-sm leading-relaxed text-slate-700">{idea.target_audience || "Not specified"}</p>
      </Panel>
      <Panel icon={ListChecks} title={editable ? "Your Shortlist" : "Shortlisted Ideas"} note={editable ? `${shortlist.length} of 3 spots used` : undefined}>
        {shortlist.length ? <ol className="check-list">{shortlist.map((s, i) => <li key={s.id}>
          <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-indigo-50 text-xs font-semibold text-accent">{i + 1}</span>
          <button type="button" className="text-left hover:underline" onClick={() => setFocus(s.id)}>{s.title}
            {batches.length > 1 && <span className="ml-1.5 text-xs text-slate-500">Set {s.batch ?? 1}</span>}</button></li>)}</ol> :
          <p className="empty-note">Tick the box on an idea to add it.</p>}
        {editable && <label className="mt-4 block text-sm font-medium text-slate-800">Notes for the researcher <span className="font-normal text-slate-500">(optional)</span>
          <textarea className="field notes-field" rows={3} maxLength={4000} value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. focus on competitors in India" /></label>}
      </Panel>
    </div>
  </div>;
}
