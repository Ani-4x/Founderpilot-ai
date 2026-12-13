"use client";
import { CheckCircle2, CircleAlert, FlaskConical, Gauge, ListChecks, ThumbsDown, ThumbsUp, Users, Check } from "lucide-react";
import type { Idea } from "@/types";
import { IdeaList, Panel, ReportHero } from "./parts";

/** Idea selection (Checkpoint 1): idea list on the left, the focused idea in the middle, shortlist + notes on the right. */
export default function IdeaStage({ ideas, editable, selected, focus, setFocus, toggle, notes, setNotes, busy }:
  { ideas: Idea[]; editable: boolean; selected: number[]; focus: number | null; setFocus: (id: number) => void;
    toggle: (id: number) => void; notes: string; setNotes: (v: string) => void; busy: boolean }) {
  const isSelected = (i: Idea) => editable ? selected.includes(i.id) : i.selected;
  const idea = ideas.find(i => i.id === focus) ?? ideas[0];
  const shortlist = ideas.filter(isSelected);
  if (!idea) return null;
  return <div className="ws-grid">
    <div className="ws-col">
      <IdeaList title={`Generated Ideas (${ideas.length})`} note={editable ? "Select 1–3 ideas to research in depth." : "Ideas you shortlisted for research are checked."}
        ideas={ideas} focus={idea.id} onFocus={setFocus} isSelected={isSelected}
        onToggle={editable ? toggle : undefined} canToggle={i => !busy && (selected.includes(i.id) || selected.length < 3)} />
    </div>

    <div className="ws-col">
      <ReportHero kicker="Idea brief" title={idea.title} description={idea.description} badge={isSelected(idea) ? (editable ? "Selected" : "Shortlisted") : undefined} />
      <div className="metric-row">
        <div className="metric"><Gauge size={20} strokeWidth={1.6} /><div><b className="cap">{idea.complexity || "—"}</b><span>Implementation complexity</span></div></div>
        <div className="metric"><ThumbsUp size={20} strokeWidth={1.6} /><div><b>{idea.pros.length}</b><span>Advantages identified</span></div></div>
        <div className="metric"><ThumbsDown size={20} strokeWidth={1.6} /><div><b>{idea.cons.length}</b><span>Challenges identified</span></div></div>
        <div className="metric"><FlaskConical size={20} strokeWidth={1.6} /><div><b>{idea.assumptions.length}</b><span>Assumptions to validate</span></div></div>
      </div>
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
      <Panel icon={Users} title="Target Audience">
        <p className="text-sm leading-relaxed text-slate-700">{idea.target_audience || "Not specified"}</p>
      </Panel>
      <Panel icon={ListChecks} title={editable ? "Your Shortlist" : "Shortlisted Ideas"} note={editable ? `${shortlist.length} of 3 spots used` : undefined}>
        {shortlist.length ? <ol className="check-list">{shortlist.map((s, i) => <li key={s.id}>
          <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-indigo-50 text-xs font-semibold text-accent">{i + 1}</span>
          <button type="button" className="text-left hover:underline" onClick={() => setFocus(s.id)}>{s.title}</button></li>)}</ol> :
          <p className="empty-note">Tick the box on an idea to add it.</p>}
        {editable && <label className="mt-4 block text-sm font-medium text-slate-800">Notes for the researcher <span className="font-normal text-slate-500">(optional)</span>
          <textarea className="field notes-field" rows={3} maxLength={4000} value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. focus on competitors in India" /></label>}
      </Panel>
    </div>
  </div>;
}
