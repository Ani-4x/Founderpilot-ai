"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Briefcase, CalendarDays, Check, ChevronRight, Clock, Coins, Flag, Loader2, MapPin, RotateCcw, Sparkles, Users, type LucideIcon } from "lucide-react";
import { api } from "@/lib/api";
import { stageInfo } from "@/lib/stages";
import { money, parseTime, projectSubtitle, projectTitle } from "@/lib/format";
import type { Idea, Project, Research } from "@/types";
import { Badge, Button, ErrorBox, Spinner } from "@/components/ui";
import ValidationPanel from "@/components/ValidationPanel";
import BlueprintPanel from "@/components/BlueprintPanel";
import IdeaStage from "@/components/workspace/IdeaStage";
import ResearchReport from "@/components/workspace/ResearchReport";
import { AgentWorking, Panel, ReportHero, ShortlistChips, StageIntro } from "@/components/workspace/parts";
import Mascot from "@/components/Mascot";
import { BlueprintCelebration } from "@/components/Celebrate";
import { kitLevel, kitSay, kitWork } from "@/lib/kit";

type Tab = "overview" | "ideas" | "research" | "validation" | "blueprint";
const TABS: Tab[] = ["overview", "ideas", "research", "validation", "blueprint"];
const afterResearch = ["awaiting_mvp_direction", "planning", "planning_failed", "blueprint_ready"];
const running = ["running_ideation", "running_research", "planning"];

function defaultSection(s: string): Tab {
  if (s === "blueprint_ready" || s === "planning" || s === "planning_failed") return "blueprint";
  if (s === "awaiting_mvp_direction") return "validation";
  if (s === "running_research" || s === "research_failed") return "research";
  return s === "created" ? "overview" : "ideas";
}

/** Index of the step the founder is currently on (0 = Brief ... 5 = Blueprint, 6 = all done). */
function currentStep(s: string): number {
  if (s === "created" || s === "running_ideation") return 1;
  if (s === "awaiting_idea_selection") return 2;
  if (s === "running_research" || s === "research_failed") return 3;
  if (s === "awaiting_mvp_direction") return 4;
  if (s === "planning" || s === "planning_failed") return 5;
  return 6;
}


export default function ProjectPage() {
  const id = Number(useParams<{ id: string }>().id);
  return <ProjectWorkspace key={id} id={id} />;
}

function ProjectWorkspace({ id }: { id: number }) {
  const [p, setProject] = useState<Project | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [research, setResearch] = useState<Research[]>([]);
  const router = useRouter();
  const query = useSearchParams();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [notes, setNotes] = useState("");
  const [focus, setFocus] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [classifying, setClassifying] = useState(false);
  const classifyTried = useRef(false);
  const request = useRef(0);
  const pending = useRef(false);
  const stageContent = useRef<HTMLDivElement>(null);
  const previousSection = useRef<Tab>();

  const load = useCallback(async () => {
    const version = ++request.current;
    try {
      const project = await api.project(id);
      if (version !== request.current) return;
      setProject(project);
      const [solutions, findings] = await Promise.all([
        project.workflow_status === "created" ? [] : api.ideas(id),
        afterResearch.includes(project.workflow_status) ? api.research(id) : [],
      ]);
      if (version !== request.current) return;
      setIdeas(solutions); setResearch(findings); setLoadError(null);
    } catch (e) {
      if (version === request.current) setLoadError((e as Error).message);
    }
  }, [id]);

  useEffect(() => { void load(); return () => { request.current++; }; }, [load]);

  // Ideas generated before value classification existed get classified once, in the background.
  const unclassified = ideas.some(i => !i.value_type);
  useEffect(() => {
    if (!unclassified || classifyTried.current) return;
    classifyTried.current = true;
    setClassifying(true);
    api.classifyIdeas(id).then(list => { request.current++; setIdeas(list); })
      .catch(() => { /* The idea cards simply stay unclassified. */ })
      .finally(() => setClassifying(false));
  }, [unclassified, id]);

  async function refreshIdeas(guidance: string): Promise<boolean> {
    if (refreshing) return false;
    setRefreshing(true); setError(null);
    kitSay("think", 120_000);
    try {
      const list = await api.refreshIdeas(id, guidance);
      request.current++;
      setIdeas(list);
      const newest = Math.max(...list.map(i => i.batch ?? 1));
      setFocus(list.find(i => (i.batch ?? 1) === newest)?.id ?? null);
      setNotice("Fresh ideas generated");
      kitSay("happy");
      return true;
    } catch (e) { setError((e as Error).message); return false; }
    finally { setRefreshing(false); }
  }
  const status = p?.workflow_status;
  // Kit grows with this project's step and acts out whatever agent is running.
  const lastStatus = useRef<string>();
  useEffect(() => {
    if (!status) return;
    kitLevel(currentStep(status), id);
    kitWork(status === "running_ideation" ? "think" : status === "running_research" ? "search" : status === "planning" ? "plan" : null);
    const was = lastStatus.current;
    if (was === "running_research" && status === "research_failed") kitSay("oops", 6000);
    if (was === "planning" && status === "planning_failed") kitSay("oops", 6000);
    lastStatus.current = status;
  }, [status, id]);
  useEffect(() => () => kitWork(null), []);
  useEffect(() => { if (error) kitSay("oops", 5000); }, [error]);
  useEffect(() => {
    if (!busy && (!status || !running.includes(status))) return;
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [busy, status, load]);

  async function run(action: () => Promise<Project>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true); setError(null);
    try {
      const project = await action();
      request.current++;
      setProject(project);
      setNotice(stageInfo(project.workflow_status).label);
    } catch (e) { setError((e as Error).message); }
    finally {
      router.replace(`/projects/${id}`, { scroll: false });
      await load();
      pending.current = false;
      setBusy(false);
    }
  }

  const enabled: Record<Tab, boolean> = {
    overview: true, ideas: !!status && status !== "created",
    research: status === "running_research" || status === "research_failed" || afterResearch.includes(status ?? ""),
    validation: afterResearch.includes(status ?? ""), blueprint: ["planning", "planning_failed", "blueprint_ready"].includes(status ?? ""),
  };
  const requested = TABS.find(t => t === query.get("view"));
  const active: Tab | null = !busy && requested && enabled[requested] ? requested : status ? defaultSection(status) : null;
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(""), 3600);
    return () => clearTimeout(timeout);
  }, [notice]);
  useEffect(() => {
    if (!active) return;
    if (previousSection.current && previousSection.current !== active) {
      stageContent.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    previousSection.current = active;
  }, [active]);

  if (!p) return <div>{loadError ? <><ErrorBox message={loadError} /><Button className="mt-3" variant="secondary" onClick={load}>Retry loading project</Button></> : <Spinner label="Loading project" />}</div>;
  const s = p.workflow_status;
  const info = stageInfo(s);
  const step = currentStep(s);
  const title = projectTitle(p), subtitle = projectSubtitle(p);
  const shortlist = ideas.filter(i => i.selected);
  const openDecision = () => {
    if (active !== "validation") go("validation");
    // Wait for the validation view to render before scrolling to the decision card.
    const reveal = (tries: number) => {
      const card = document.getElementById("mvp-decision");
      if (card) { card.scrollIntoView({ behavior: "smooth", block: "start" }); card.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true }); }
      else if (tries > 0) setTimeout(() => reveal(tries - 1), 150);
    };
    reveal(20);
  };
  const editable = s === "awaiting_idea_selection";
  const shortlisted = editable ? selected.length : ideas.filter(i => i.selected).length;
  const go = (tab: Tab) => router.push(tab === defaultSection(s) ? `/projects/${id}` : `/projects/${id}?view=${tab}`, { scroll: false });
  const toggle = (ideaId: number) => {
    if (selected.includes(ideaId)) kitSay("think", 2600);
    else if (selected.length >= 3) kitSay("oops");
    else kitSay("happy", 2800);
    setSelected(ids => ids.includes(ideaId) ? ids.filter(x => x !== ideaId) : ids.length < 3 ? [...ids, ideaId] : ids);
  };

  const steps: { title: string; sub: string; tab: Tab }[] = [
    { title: "Brief", sub: "Problem & context", tab: "overview" },
    { title: "Ideation", sub: ideas.length ? `Generated ${ideas.length} ideas` : s === "running_ideation" ? "Generating…" : "Generate solutions", tab: "ideas" },
    { title: "Select Ideas", sub: shortlisted ? `${shortlisted} selected` : "Choose 1–3 ideas", tab: "ideas" },
    { title: "Research", sub: s === "running_research" ? "Researching…" : s === "research_failed" ? "Needs a retry" : "Analyze & compare", tab: "research" },
    { title: "Validate", sub: "Score & decide", tab: "validation" },
    { title: "Blueprint", sub: s === "planning" ? "Planning…" : "MVP plan", tab: "blueprint" },
  ];
  // Brief constraints as [icon, field name, value]; the header shows the values alone.
  const facts: [LucideIcon, string, string][] = [];
  if (p.industry && p.industry !== "Unspecified") facts.push([Briefcase, "Industry", p.industry]);
  if (p.geography && p.geography !== "Unspecified") facts.push([MapPin, "Region", p.geography]);
  if (p.currency && typeof p.budget === "number") facts.push([Coins, "Budget", money(p.budget, p.currency)]);
  if (p.timeline) facts.push([CalendarDays, "Timeline", p.timeline]);
  if (p.team_size) facts.push([Users, "Team", `${p.team_size} ${p.team_size === 1 ? "person" : "people"}`]);
  const meta = facts.map(([Icon, name, value]) => [Icon, name === "Team" ? `Team of ${p.team_size}` : value] as [LucideIcon, string]);
  const intro: Record<Tab, [string, string, string, string]> = {
    overview: ["Step 1 · Brief", "Start from the", "problem.", "Everything the agents do is built on this brief: the problem, who has it, and the constraints you are working within."],
    ideas: [`Steps 2–3 · ${editable ? "Ideation & selection" : "Ideation"}`, "Shortlist the ideas worth", "testing.",
      s === "running_ideation" ? "The ideation agent is sketching distinct ways to solve your problem."
        : editable ? "Read each idea's trade-offs, ask it questions, then tick up to three for in-depth research."
        : "The ideas generated for this brief. The ones you shortlisted for research are checked."],
    research: ["Step 4 · Research", "Follow the", "evidence.", "Competitors, customers and market for each shortlisted idea, with every claim tied back to the page it came from."],
    validation: ["Step 5 · Validate", "Weigh it up, then", "decide.", "Compare the shortlist on six criteria, then choose the one direction worth building first."],
    blueprint: ["Step 6 · Blueprint", "Turn a decision into a", "plan.", "Features, stack, roadmap, customer experiments and budget for your first release."],
  };
  const journey = ["Your problem, audience and constraints.", "The ideation agent proposes 5–10 distinct solutions.", "You shortlist up to three ideas to research.",
    "Competitors, customers and market, each claim tied to a source.", "Ideas scored on six criteria; you choose one direction.", "Features, stack, roadmap, experiments and budget."];

  return <div className="workspace">
    <nav className="ws-crumbs no-print" aria-label="Breadcrumb"><Link href="/projects">Projects</Link><ChevronRight size={14} /><span className="truncate">{title}</span></nav>

    <header className="ws-header">
      <div className="min-w-0 flex-1">
        <h1>{title}</h1>
        {subtitle && <p className="ws-sub">{subtitle}</p>}
        {!!meta.length && <div className="ws-meta">{meta.map(([Icon, label]) => <span key={label}><Icon size={17} strokeWidth={1.6} />{label}</span>)}</div>}
      </div>
      <div className="ws-header-side">
        <span className="ws-pill"><Clock size={15} />Updated {parseTime(p.updated_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</span>
        <Badge tone={info.tone} dot>{info.label}</Badge>
      </div>
    </header>

    <ol className="ws-stepper no-print" aria-label="Workflow progress">{steps.map((st, i) => {
      const state = i < step ? "done" : i === step ? "current" : "todo";
      const viewing = active === st.tab && (st.tab !== "ideas" || i === 2);
      return <li key={st.title} className="contents">
        <button type="button" className="ws-step" data-state={state} data-viewing={viewing} disabled={!enabled[st.tab]}
          aria-current={i === step ? "step" : undefined} onClick={() => go(st.tab)}>
          <span className="ws-step-dot">{state === "done" ? <Check size={15} strokeWidth={3} /> : i + 1}</span>
          <span className="ws-step-text"><strong>{st.title}</strong><small>{st.sub}</small></span>
          <span className="ws-line" aria-hidden="true" />
        </button>
      </li>; })}</ol>

    {notice && <div className="workspace-toast no-print" role="status">{notice}</div>}
    <ErrorBox message={error} />
    {loadError && <><ErrorBox message={loadError} /><Button variant="secondary" onClick={load}>Refresh project data</Button></>}

    <div ref={stageContent} tabIndex={-1} className="stage-enter grid gap-5 outline-none" key={active}>
      {active && <StageIntro kicker={intro[active][0]} title={intro[active][1]} accent={intro[active][2]} note={intro[active][3]} />}
      {active === "overview" && <div className="ws-grid two">
        <Panel title="Constraints" note="What the agents work within.">
          {facts.length ? <dl className="brief-facts">{facts.map(([Icon, name, value]) => <div key={name}><Icon size={17} strokeWidth={1.6} />
            <div><dt>{name}</dt><dd>{value}</dd></div></div>)}</dl>
            : <p className="empty-note">No constraints were given.</p>}
        </Panel>
        <div className="ws-col">
          <ReportHero kicker="Problem statement" title={title} description={subtitle ?? undefined} />
          <Panel icon={s === "created" ? Sparkles : undefined} title={s === "created" ? "Next: generate solution ideas" : "The journey"}
            note={s === "created" ? "The workflow pauses after each agent so you make the calls. Nothing has run yet."
              : step < 6 ? "Open any unlocked step, or pick up where you left off." : "Every step is done. Open any of them to look back."}>
            <ol className="brief-journey">{steps.map((st, i) => {
              const state = i < step ? "done" : i === step ? "current" : "todo";
              return <li key={st.title}><button type="button" className="ws-step" data-state={state} disabled={!enabled[st.tab]} onClick={() => go(st.tab)}>
                <span className="ws-step-dot">{state === "done" ? <Check size={15} strokeWidth={3} /> : i + 1}</span>
                <span className="ws-step-text"><strong>{st.title}{state === "current" && <em className="journey-now">You are here</em>}</strong><small>{journey[i]}</small></span>
                {enabled[st.tab] && i > 0 && <ArrowRight size={16} className="journey-go" aria-hidden="true" />}
              </button></li>; })}</ol>
          </Panel>
        </div>
      </div>}

      {active === "ideas" && (s === "running_ideation" ? <AgentWorking title="Generating solution ideas" ghosts={6} mascot="think"
          note="This usually takes under a minute. The page updates by itself when the ideas are ready."
          steps={["Read your problem, audience and constraints", "Propose 5–10 distinct solution directions", "List pros, cons and assumptions for each", "Pause so you can shortlist up to three"]} /> :
        ideas.length ? <IdeaStage projectId={id} ideas={ideas} editable={editable} selected={selected} focus={focus} setFocus={setFocus} toggle={toggle} notes={notes} setNotes={setNotes} busy={busy}
          refreshing={refreshing} onRefresh={refreshIdeas} classifying={classifying} /> :
        <Panel title="No ideas yet"><div className="oops-row"><Mascot pose="sleep" size={72} /><p className="text-sm text-slate-600">Generated ideas will appear here.</p></div></Panel>)}

      {active === "research" && (afterResearch.includes(s) ? <ResearchReport projectId={id} ideas={ideas} research={research} /> :
        s === "running_research" ? <AgentWorking title="Researching your shortlist" mascot="search"
          note="On the free Groq tier this can take several minutes per idea. You can leave this page and come back."
          steps={["Search the web for competitors and evidence", "Fetch pages and keep only quotes found verbatim", "Score each idea against six criteria", "Challenge the assumptions behind each idea"]}
          side={<Panel icon={Flag} title="Shortlist being researched"><ShortlistChips ideas={shortlist} /></Panel>} /> :
        <Panel icon={RotateCcw} title="Research did not finish" className="panel-roomy">
          <div className="oops-row"><Mascot pose="oops" size={76} /><p className="text-sm leading-relaxed text-slate-700">The research agent stopped before all ideas were checked, usually because of a rate limit or a site that could not be fetched. Nothing is lost: your shortlist and any finished work are saved, and a retry resumes from the step that failed.</p></div>
          <ShortlistChips ideas={shortlist} />
        </Panel>)}

      {active === "validation" && <ValidationPanel projectId={id} ideas={ideas} research={research} canDecide={s === "awaiting_mvp_direction"} busy={busy} onDecide={decision => { kitSay("celebrate", 8000); void run(() => api.approveMvp(id, decision)); }} />}

      {active === "blueprint" && <>{s === "planning" && <AgentWorking title="Planning your MVP" mascot="plan"
          note="The planner turns your chosen direction into a scoped build plan. This usually takes a minute or two."
          steps={["Scope must-have, should-have and future features", "Propose a tech stack and week-by-week roadmap", "Draft customer interviews and experiments", "Estimate the budget from your assumptions"]} />}
        {s === "planning_failed" && <Panel icon={RotateCcw} title="Planning did not finish" className="panel-roomy">
          <div className="oops-row"><Mascot pose="oops" size={76} /><p className="text-sm leading-relaxed text-slate-700">Your MVP decision is saved. Retry planning to generate the blueprint again from that decision.</p></div></Panel>}
        {s === "blueprint_ready" && <><BlueprintCelebration projectId={id} /><BlueprintPanel projectId={id} /></>}</>}
    </div>

    <ActionBar s={s} active={active} busy={busy || refreshing} selected={selected.length} onOpenIdeas={() => go("ideas")} onOpenDecision={openDecision}
      onClear={() => { setSelected([]); kitSay("think"); }}
      onApprove={() => { kitSay("celebrate", 8000); void run(() => api.approveIdeas(id, selected, notes)); }}
      onStart={() => { kitSay("think", 8000); void run(() => api.start(id)); }}
      onRetryResearch={() => { kitSay("wave"); void run(() => api.retryResearch(id)); }}
      onRetryPlanning={() => { kitSay("wave"); void run(() => api.retryPlanning(id)); }} />
  </div>;
}

function ActionBar({ s, active, busy, selected, onClear, onApprove, onStart, onRetryResearch, onRetryPlanning, onOpenIdeas, onOpenDecision }:
  { s: string; active: Tab | null; busy: boolean; selected: number; onClear: () => void; onApprove: () => void; onStart: () => void; onRetryResearch: () => void; onRetryPlanning: () => void; onOpenIdeas: () => void; onOpenDecision: () => void }) {
  const working = busy || running.includes(s);
  let icon: ReactNode = <Check size={20} strokeWidth={2.5} />, title = "", sub = "", buttons: ReactNode = null, tone = "default";
  if (working) {
    icon = <Loader2 size={20} className="animate-spin" />;
    title = s === "running_ideation" || s === "created" ? "Generating ideas…" : s === "running_research" || s === "awaiting_idea_selection" || s === "research_failed" ? "Researching your shortlist…"
      : s === "planning" || s === "awaiting_mvp_direction" || s === "planning_failed" ? "Planning your MVP…" : "Working…";
    sub = "This can take a few minutes on the free tier. Keep this tab open.";
  } else if (s === "created") {
    icon = <Sparkles size={20} />; title = "Ready to generate ideas"; sub = "The workflow pauses after ideation so you can choose.";
    buttons = <button type="button" className="btn-lg primary" onClick={onStart}>Generate Ideas <ArrowRight size={18} /></button>;
  } else if (s === "awaiting_idea_selection" && active === "ideas") {
    title = selected ? `${selected} idea${selected === 1 ? "" : "s"} selected` : "No ideas selected";
    sub = selected ? `${selected === 1 ? "This idea" : "These ideas"} will be researched in depth.` : "Tick 1–3 ideas to research.";
    buttons = <><button type="button" className="btn-lg ghost" disabled={!selected} onClick={onClear}>Change Selection</button>
      <button type="button" className="btn-lg primary" disabled={!selected} onClick={onApprove}>Approve Selected Ideas <ArrowRight size={18} /></button></>;
  } else if (s === "awaiting_idea_selection") {
    icon = <Flag size={20} />; tone = "attention"; title = "Your turn: shortlist ideas"; sub = "Pick 1–3 generated ideas for in-depth research.";
    buttons = <button type="button" className="btn-lg primary" onClick={onOpenIdeas}>Review Ideas <ArrowRight size={18} /></button>;
  } else if (s === "awaiting_mvp_direction") {
    icon = <Flag size={20} />; tone = "attention"; title = "Your turn: choose the MVP direction";
    sub = "Compare the research and scores, then pick one idea to plan.";
    buttons = <button type="button" className="btn-lg primary" onClick={onOpenDecision}>Choose Direction <ArrowRight size={18} /></button>;
  } else if (s === "research_failed") {
    icon = <RotateCcw size={20} />; tone = "failed"; title = "Ready to retry research"; sub = "Resumes from the failed step and keeps finished work.";
    buttons = <button type="button" className="btn-lg primary" onClick={onRetryResearch}>Retry Research <RotateCcw size={17} /></button>;
  } else if (s === "planning_failed") {
    icon = <RotateCcw size={20} />; tone = "failed"; title = "Ready to retry planning"; sub = "Generates the blueprint again from your saved decision.";
    buttons = <button type="button" className="btn-lg primary" onClick={onRetryPlanning}>Retry Planning <RotateCcw size={17} /></button>;
  } else return null;
  return <div className="action-bar no-print" role="region" aria-label="Next action" data-tone={tone}>
    <div className="count"><span>{icon}</span><div><strong>{title}</strong><small>{sub}</small></div></div>
    {buttons && <div className="btns">{buttons}</div>}
  </div>;
}
