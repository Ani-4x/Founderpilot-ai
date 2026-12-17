"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FolderOpen, Hand, Loader2, Plus, Layers } from "lucide-react";
import { api } from "@/lib/api";
import type { Project } from "@/types";
import { Badge, Button, ErrorBox, PageHeader, SectionNav } from "@/components/ui";
import { stageInfo, stepIndex, STEPS } from "@/lib/stages";
import { projectTitle, relativeTime } from "@/lib/format";
import { PROJECTS_CHANGED } from "@/lib/projectActions";
import HoldDelete from "@/components/HoldDelete";

const RUNNING = ["running_ideation", "running_research", "planning"];
const FAILED = ["research_failed", "planning_failed"];
const WAITING = ["created", "awaiting_idea_selection", "awaiting_mvp_direction", ...FAILED];
const NEXT: Record<string, string> = {
  created: "Generate ideas", running_ideation: "View progress", awaiting_idea_selection: "Pick ideas", running_research: "View progress",
  research_failed: "Retry research", awaiting_mvp_direction: "Choose MVP", planning: "View progress", planning_failed: "Retry planning", blueprint_ready: "Open blueprint",
};
const FILTERS = ["All", "Needs you", "Running", "Complete"] as const;
type Filter = typeof FILTERS[number];
const matches = (p: Project, f: Filter) => f === "All" || (f === "Needs you" ? WAITING.includes(p.workflow_status)
  : f === "Running" ? RUNNING.includes(p.workflow_status) : p.workflow_status === "blueprint_ready");

export default function Projects() {
  const [list, setList] = useState<Project[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<Filter>("All");
  useEffect(() => { api.projects().then(setList).catch((e: Error) => setErr(e.message)); }, [attempt]);
  // Keep running projects' status fresh without a manual reload.
  const anyRunning = !!list?.some(p => RUNNING.includes(p.workflow_status));
  useEffect(() => {
    if (!anyRunning) return;
    const timer = setInterval(() => api.projects().then(setList).catch(() => undefined), 5000);
    return () => clearInterval(timer);
  }, [anyRunning]);
  // Deleted from the sidebar: reload so the list and counts stay right.
  useEffect(() => {
    const changed = () => api.projects().then(setList).catch(() => undefined);
    window.addEventListener(PROJECTS_CHANGED, changed);
    return () => window.removeEventListener(PROJECTS_CHANGED, changed);
  }, []);
  const removed = (p: Project) => setList(l => l?.filter(x => x.id !== p.id) ?? l);

  const count = (f: Filter) => list?.filter(p => matches(p, f)).length ?? 0;
  const shown = list?.filter(p => matches(p, filter)) ?? [];
  const stats: { label: string; value: number; tone: string; icon: typeof Layers }[] = [
    { label: "Projects", value: list?.length ?? 0, tone: "slate", icon: Layers },
    { label: "Waiting on you", value: count("Needs you"), tone: "amber", icon: Hand },
    { label: "Agents running", value: count("Running"), tone: "indigo", icon: Loader2 },
    { label: "Blueprints ready", value: count("Complete"), tone: "green", icon: CheckCircle2 },
  ];

  return <div className="projects-page">
    <PageHeader eyebrow="Workspace" title="Projects" action={list && list.length > 0 ?
      <Link href="/new" className="cta cta-small"><Plus size={16} />New project</Link> : undefined}>
      Every idea you have explored, and where each one stands.</PageHeader>

    <ErrorBox message={err} />
    {err && <div><Button variant="secondary" onClick={() => { setErr(null); setAttempt(attempt + 1); }}>Retry loading projects</Button></div>}

    {!list && !err && <div className="project-list" role="status" aria-label="Loading projects">{[0, 1, 2].map(i =>
      <div key={i} className="project-card"><div className="grid gap-3"><div className="skeleton h-3 w-2/3" /><div className="skeleton h-2 w-1/3" /></div></div>)}</div>}

    {list?.length === 0 && <div className="empty-state">
      <span className="stage-icon h-12 w-12"><FolderOpen size={24} /></span>
      <h2>No projects yet</h2>
      <p>Describe a problem worth solving. FounderPilot will propose solutions, research the market, and help you plan an MVP, pausing for your decisions along the way.</p>
      <Link href="/new" className="cta mt-3"><Plus size={16} />Start your first project</Link>
    </div>}

    {!!list?.length && <>
      <div className="project-stats">{stats.map(({ label, value, tone, icon: Icon }) =>
        <div key={label} className="project-stat" data-tone={tone}><span><Icon size={18} /></span><span><b>{value}</b><span>{label}</span></span></div>)}</div>

      <div className="grid gap-3">
        <div className="project-filters"><SectionNav items={FILTERS} active={filter} select={setFilter} label="Filter projects" />
          <span className="text-sm text-slate-600">{shown.length} of {list.length} shown</span></div>
        <div className="project-list">
          {shown.map(p => {
            const s = stageInfo(p.workflow_status), done = Math.min(stepIndex(p.workflow_status), STEPS.length);
            const attention = FAILED.includes(p.workflow_status) ? "failed" : WAITING.includes(p.workflow_status) && p.workflow_status !== "created";
            return <div key={p.id} className="project-card-row"><Link href={`/projects/${p.id}`} className="project-card" data-attention={attention}>
              <div className="min-w-0">
                <h2>{projectTitle(p)}</h2>
                <div className="project-meta">
                  <Badge tone={s.tone} dot>{s.label}</Badge>
                  <span className="mini-steps" data-done={!!s.done} role="img" aria-label={`Step ${Math.min(done + 1, STEPS.length)} of ${STEPS.length}`}>
                    {STEPS.map((step, i) => <i key={step} data-on={i < done} />)}</span>
                  <span>Updated {relativeTime(p.updated_at)}</span>
                </div>
              </div>
              <span className="project-next">{NEXT[p.workflow_status] ?? "Open"}<ArrowRight size={16} /></span>
            </Link>
            <HoldDelete project={p} className="project-delete" size={17} onDeleted={() => removed(p)}
              disabled={RUNNING.includes(p.workflow_status)} disabledReason="Wait for the AI step to finish before deleting" /></div>;
          })}
          {!shown.length && <p className="empty-note">No projects match this filter.</p>}
        </div>
      </div>
    </>}
  </div>;
}
