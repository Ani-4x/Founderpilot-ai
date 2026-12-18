"use client";
import { useState } from "react";
import type { ReactNode } from "react";
import { Check, ChevronDown, ChevronUp, Loader2, type LucideIcon } from "lucide-react";
import type { Idea } from "@/types";
import { ValueTag } from "./ValueType";
import Mascot, { type MascotPose } from "@/components/Mascot";

/** Decorative flowing ribbon for the dark report header. It runs edge to edge of the card
 *  (stretched to fit, strokes stay hairline) and fades under the text on the left. */
export function Waves() {
  const n = 22;
  return <svg className="waves" viewBox="0 0 400 200" preserveAspectRatio="none" fill="none" aria-hidden="true">
    {Array.from({ length: n }, (_, i) => {
      const u = i / (n - 1) - 0.5;   // -0.5 … 0.5 across the ribbon
      return <path key={i} strokeOpacity={0.22 + Math.abs(u) * 0.4} strokeWidth="1" vectorEffect="non-scaling-stroke"
        d={`M-10 ${140 + u * 90} C 80 ${185 + u * 40}, 150 ${70 - u * 70}, 230 ${100 + u * 30} S 340 ${160 - u * 110}, 410 ${70 + u * 80}`} />;
    })}
  </svg>;
}

export function ReportHero({ kicker, title, description, badge }: { kicker: string; title: string; description?: string; badge?: ReactNode }) {
  return <section className="report-hero">
    <Waves />
    {badge && <span className="hero-badge"><Check size={14} />{badge}</span>}
    <div className="kicker">{kicker}</div>
    <h2>{title}</h2>
    {description && <p>{description}</p>}
  </section>;
}

/** Landing-style heading at the top of each workflow step: highlighter kicker, a headline whose last words are set in the italic accent face. */
export function StageIntro({ kicker, title, accent, note }: { kicker: string; title: string; accent: string; note?: ReactNode }) {
  return <header className="stage-intro">
    <p className="launch-kicker"><span />{kicker}</p>
    <h2>{title} <span className="accent-word">{accent}</span></h2>
    {note && <p className="stage-note">{note}</p>}
  </header>;
}

export function Panel({ icon: Icon, title, note, action, children, className = "" }:
  { icon?: LucideIcon; title: string; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}>
    <div className="panel-head"><div><h2 className="panel-title">{Icon && <Icon size={19} strokeWidth={1.7} />}{title}</h2>{note && <p className="panel-note">{note}</p>}</div>{action}</div>
    {children}
  </section>;
}

/** Left-column list of ideas: click a card to focus it; the checkbox selects it (when selection is allowed). */
export function IdeaList({ title, note, ideas, focus, onFocus, isSelected, onToggle, canToggle, initial = 4, toolbar, before, classifying = false }:
  { title: string; note: string; ideas: Idea[]; focus: number | null; onFocus: (id: number) => void; isSelected: (idea: Idea) => boolean;
    onToggle?: (id: number) => void; canToggle?: (idea: Idea) => boolean; initial?: number; toolbar?: ReactNode; before?: ReactNode; classifying?: boolean }) {
  const [all, setAll] = useState(false);
  const focused = ideas.findIndex(i => i.id === focus);
  const shown = all || focused >= initial ? ideas : ideas.slice(0, initial);
  return <section className="panel">
    <h2 className="panel-title">{title}</h2>
    <p className="panel-note">{note}</p>
    {toolbar}
    <div className="idea-list">
      {before}
      {shown.map(idea => {
        const on = isSelected(idea);
        return <div key={idea.id} role="button" tabIndex={0} className="idea-item" data-selected={on} data-focus={idea.id === focus}
          onClick={() => onFocus(idea.id)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onFocus(idea.id); } }}>
          {onToggle ?
            <button type="button" role="checkbox" aria-checked={on} aria-label={`${on ? "Deselect" : "Select"} ${idea.title}`} className="idea-check"
              disabled={canToggle ? !canToggle(idea) : false} onClick={e => { e.stopPropagation(); onToggle(idea.id); }}>{on && <Check size={13} strokeWidth={3} />}</button> :
            on && <span className="idea-check" aria-hidden="true" style={{ background: "var(--ink)", borderColor: "var(--ink)", color: "var(--on-ink)" }}><Check size={13} strokeWidth={3} /></span>}
          <div className="min-w-0">
            <strong>{idea.title}</strong>
            <p>{idea.description}</p>
            <div className="idea-tags">
              <ValueTag type={idea.value_type} pending={classifying} />
              {idea.complexity && <span className="level" data-level={idea.complexity.toLowerCase()}>{idea.complexity}</span>}
            </div>
          </div>
        </div>;
      })}
      {ideas.length > initial && focused < initial && <button type="button" className="more-link" onClick={() => setAll(!all)}>
        {all ? <>Show fewer ideas <ChevronUp size={15} /></> : <>View {ideas.length - initial} more idea{ideas.length - initial === 1 ? "" : "s"} <ChevronDown size={15} /></>}</button>}
    </div>
  </section>;
}

export const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
export const safeHref = (url: string) => { try { const u = new URL(url); return u.protocol === "http:" || u.protocol === "https:" ? u.href : undefined; } catch { return undefined; } };

/** Shown while an agent runs. The backend reports no sub-step progress, so this explains the work rather than faking a bar. */
export function AgentWorking({ title, note, steps, side, ghosts = 0, mascot }: { title: string; note: string; steps: string[]; side?: ReactNode; ghosts?: number; mascot?: MascotPose }) {
  return <div className="grid gap-[18px]" role="status" aria-live="polite">
    <div className="agent-working">
      <section className="panel panel-roomy">
        <div className="agent-hero">
          {mascot && <Mascot pose={mascot} size={92} />}
          <div className="min-w-0">
            <h2 className="panel-title"><Loader2 size={19} className="animate-spin text-accent" />{title}</h2>
            <p className="panel-note">{note}</p>
          </div>
        </div>
        <ol className="agent-steps mt-4">{steps.map((step, i) => <li key={step}><span>{i + 1}</span>{step}</li>)}</ol>
      </section>
      {side}
    </div>
    {ghosts > 0 && <div className="ghost-cards" aria-hidden="true">{Array.from({ length: ghosts }, (_, i) =>
      <div key={i} className="ghost-card"><div className="skeleton w-2/3" /><div className="skeleton w-full" /><div className="skeleton w-5/6" /><div className="skeleton w-1/4" /></div>)}</div>}
  </div>;
}

export function ShortlistChips({ ideas }: { ideas: Idea[] }) {
  return ideas.length ? <ol className="shortlist-chips">{ideas.map((idea, i) => <li key={idea.id}><span>{i + 1}</span>{idea.title}</li>)}</ol>
    : <p className="empty-note mt-3">No shortlisted ideas were found.</p>;
}
