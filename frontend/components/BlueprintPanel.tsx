"use client";
import { useEffect, useState } from "react";
import { Layers, Cpu, Calculator, Map as MapIcon, Users, TrendingUp, Printer, Info } from "lucide-react";
import BudgetScenario from "./BudgetScenario";
import { api } from "@/lib/api";
import type { Blueprint, BlueprintData, BudgetAssumptions } from "@/types";
import { cleanList } from "@/lib/format";
import { Badge, Button, Card, ErrorBox, H, List, SectionTitle, SectionNav, Spinner, Stat } from "./ui";

const FIELDS: [keyof BudgetAssumptions, string][] = [["hours_per_person_per_week", "Hours / person / week"], ["hourly_rate", "Hourly rate"], ["one_time_tools", "One-time tools"],
  ["monthly_hosting", "Monthly hosting"], ["monthly_database", "Monthly database"], ["monthly_ai_inference", "Monthly AI inference"], ["monthly_marketing", "Monthly marketing"],
  ["contingency_pct", "Contingency %"], ["months_of_runway", "Months of runway"]];

const tabs = ["Product overview", "Core features", "Tech stack", "Roadmap", "Budget", "Experiments", "Risks & assumptions"] as const;

const experimentFields = ["Hypothesis", "Audience", "Effort", "Next steps"] as const;
type PlanningNotes = { features: string[]; experiments: Record<string, string>; experimentDetails?: Record<string, Partial<Record<typeof experimentFields[number], string>>> };
const blankNotes: PlanningNotes = { features: [], experiments: {} };

const LIST_FIELDS = ["must_have", "should_have", "future", "excluded", "tech_stack", "components", "integrations", "dependencies", "interview_questions",
  "customer_segments", "key_assumptions", "monetization", "acquisition_channels", "business_risks"] as const satisfies readonly (keyof Blueprint)[];

/** Tidy model output for display: drop blank entries and split lists that came back as one comma-joined string. */
function tidy(data: BlueprintData): BlueprintData {
  const b = { ...data.blueprint };
  for (const key of LIST_FIELDS) b[key] = cleanList(b[key]);
  b.roadmap = (b.roadmap ?? []).map(w => ({ ...w, tasks: cleanList(w.tasks), deliverables: cleanList(w.deliverables), dependencies: cleanList(w.dependencies) }));
  b.experiments = (b.experiments ?? []).filter(e => e.name?.trim() || e.method?.trim());
  return { ...data, blueprint: b };
}

function FeatureSelector({ title, items, selected, toggle }: { title: string; items: string[]; selected?: string[]; toggle?: (value: string) => void }) {
  return <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
    <div className="flex justify-between gap-2"><H>{title}</H><Badge>{items.length}</Badge></div>
    {toggle && items.length ? <div className="space-y-2">{items.map((item, i) => <label key={i} className="flex items-start gap-2 rounded-lg border border-slate-200 p-2 text-sm">
      <input className="mt-1 shrink-0" type="checkbox" checked={selected?.includes(item) ?? false} onChange={() => toggle(item)} />{item}
    </label>)}</div> : <List items={items} />}
  </div>;
}

export default function BlueprintPanel({ projectId }: { projectId: number }) {
  const [d, setD] = useState<BlueprintData | null>(null);
  const [a, setA] = useState<BudgetAssumptions | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tab, select] = useState<typeof tabs[number]>("Product overview");
  const [notes, setNotes] = useState<PlanningNotes>(blankNotes);
  const [saved, setSaved] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [budgetSaved, setBudgetSaved] = useState(false);
  const storageKey = `founder-blueprint-v1-${projectId}`;
  useEffect(() => {
    let current = true;
    api.blueprint(projectId).then(data => { if (current) { setD(tidy(data)); setA(data.budget_assumptions); } }).catch((e: Error) => { if (current) setErr(e.message); });
    return () => { current = false; };
  }, [projectId, attempt]);
  useEffect(() => {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) ?? "null");
      if (value && Array.isArray(value.features) && value.experiments && typeof value.experiments === "object") setNotes(value);
    } catch { /* Local planning notes are optional. */ }
  }, [storageKey]);
  // Printing (the "Save as PDF" button or Ctrl+P): print on light paper with every roadmap week expanded, then put things back.
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    let theme: string | undefined;
    const before = () => {
      opened = [...document.querySelectorAll<HTMLDetailsElement>(".blueprint-studio details.roadmap-week:not([open])")];
      opened.forEach(el => { el.open = true; });
      theme = document.documentElement.dataset.theme;
      if (theme) delete document.documentElement.dataset.theme;
    };
    const after = () => {
      opened.forEach(el => { el.open = false; }); opened = [];
      if (theme) document.documentElement.dataset.theme = theme;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => { window.removeEventListener("beforeprint", before); window.removeEventListener("afterprint", after); };
  }, []);
  function updateNotes(value: PlanningNotes) {
    setNotes(value);
    try { localStorage.setItem(storageKey, JSON.stringify(value)); setSaved(true); } catch { setSaved(false); }
  }
  if (err && !d) return <><ErrorBox message={err} /><Button variant="secondary" onClick={() => { setErr(null); setAttempt(attempt + 1); }}>Retry loading blueprint</Button></>;
  if (!d || !a) return <Spinner label="Loading blueprint" />;
  const { blueprint: b, budget: bud } = d;
  const money = (n: number) => `${bud.currency} ${n.toLocaleString()}`;
  const budgetDirty = FIELDS.some(([key]) => a[key] !== d.budget_assumptions[key]);
  async function save() {
    if (!a) return;
    setSaving(true); setErr(null); setBudgetSaved(false);
    try { setD(tidy(await api.setBudget(projectId, a))); setBudgetSaved(true); } catch (e) { setErr((e as Error).message); } finally { setSaving(false); }
  }
  return (<div className="blueprint-studio">
    <aside className="studio-index no-print">
      <H>Build plan</H><SectionNav items={tabs} active={tab} select={select} label="Blueprint sections" />
      <Button variant="secondary" size="sm" onClick={() => window.print()}><Printer className="h-4 w-4" />Save as PDF</Button>
    </aside>
    <div className="studio-content min-w-0">
    <div className="print-section stage-enter" hidden={tab !== "Product overview"}>
    <div className="studio-overview rounded-2xl border border-slate-200 bg-panel p-5 sm:p-7">
      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">MVP blueprint · Problem and solution</div>
      <p className="mt-3 max-w-3xl font-display text-2xl leading-snug">{b.value_proposition}</p>
      <div className="mt-6 grid gap-4 text-sm md:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-4"><div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Problem</div><p className="mt-1 leading-relaxed">{b.problem}</p></div>
        <div className="rounded-xl bg-slate-50 p-4"><div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Target customer</div><p className="mt-1 leading-relaxed">{b.target_audience}</p></div>
      </div>
      {b.customer_segments.length > 0 && <div className="mt-4 flex flex-wrap gap-2"><span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Segments</span>
        {b.customer_segments.map((s) => <span key={s} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700 ring-1 ring-inset ring-slate-200">{s}</span>)}</div>}
    </div>

    <div className="studio-summaries no-print">{([
      ["Core features", `${b.must_have.length}`, "must-have features"], ["Roadmap", `${b.roadmap.length} week${b.roadmap.length === 1 ? "" : "s"}`, "to a first release"],
      ["Budget", money(bud.total), bud.within_budget ? "within your budget" : "over your budget"], ["Experiments", `${b.experiments.length}`, "customer tests planned"],
    ] as const).map(([label, value, hint]) => <button className="studio-summary" key={label} type="button" onClick={() => select(label)}>
      <span>{label}</span><strong>{value}</strong><em>{hint} →</em></button>)}</div>
    </div>
    <div className="print-section stage-enter" hidden={tab !== "Core features"}><Card><SectionTitle icon={Layers} title="Feature priorities">Choose optional features for your local scope checklist. The server budget uses roadmap length, team size, and the assumptions you enter.</SectionTitle>
      <div className="feature-board">
        <FeatureSelector title="Must have" items={b.must_have} />
        <FeatureSelector title="Should have" items={b.should_have} selected={notes.features} toggle={item => updateNotes({ ...notes, features: notes.features.includes(item) ? notes.features.filter(value => value !== item) : [...notes.features, item] })} />
        <FeatureSelector title="Future" items={b.future} /><FeatureSelector title="Excluded from MVP" items={b.excluded} />
      </div>{saved && <p className="mt-3 text-xs text-slate-500" role="status">Planning notes saved on this device</p>}</Card></div>

    <div className="print-section stage-enter" hidden={tab !== "Tech stack"}>
    <Card><SectionTitle icon={Cpu} title="Technical architecture" />
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <div><H>Stack</H>{b.tech_stack.length ? <div className="flex flex-wrap gap-1.5">{b.tech_stack.map((t) => <span key={t} className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs text-slate-800 ring-1 ring-inset ring-slate-200">{t}</span>)}</div> : <List items={[]} />}</div>
        <div><H>Components</H><List items={b.components} /></div><div><H>Integrations</H><List items={b.integrations} /></div><div><H>Dependencies</H><List items={b.dependencies} /></div></div></Card>

    </div>
    <div className="print-section stage-enter" hidden={tab !== "Budget"}><Card><SectionTitle icon={Calculator} title="Budget calculator">Explore development effort, recurring costs, and contingency using your own assumptions.</SectionTitle>
      {bud.all_prices_zero && <p className="mb-5 flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-inset ring-amber-200"><Info className="mt-0.5 h-4 w-4 shrink-0" />Enter your rate and costs to calculate an estimate.</p>}
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Development effort" value={`${bud.dev_hours} h`} />
        <Stat label="One-time" value={money(bud.one_time_total)} />
        <Stat label="Monthly operating" value={money(bud.monthly_operating)} />
        <Stat label="Total" value={money(bud.total)} hint={`incl. ${bud.runway_months} months + contingency ${bud.contingency}`} accent />
      </div>
      <div className={`mt-4 flex flex-wrap items-center gap-2 rounded-xl p-3 text-sm ${bud.within_budget ? "bg-emerald-50 ring-1 ring-inset ring-emerald-200" : "bg-red-50 ring-1 ring-inset ring-red-200"}`}>
        Your budget: <b>{money(bud.project_budget)}</b><Badge tone={bud.within_budget ? "green" : "red"} dot>{bud.within_budget ? "within budget" : "over budget"}</Badge></div>
      <form className="no-print mt-6" onSubmit={event => { event.preventDefault(); void save(); }}>
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">{FIELDS.map(([key, label]) => <label key={key} className="text-sm text-slate-700">{label}
          <input required type="number" min={key === "months_of_runway" ? 1 : 0}
            max={key === "months_of_runway" ? 36 : key === "contingency_pct" ? 100 : key === "hours_per_person_per_week" ? 80 : undefined}
            step={key === "months_of_runway" ? 1 : "any"} disabled={saving} value={Number.isFinite(a[key]) ? a[key] : ""}
            onChange={event => { setBudgetSaved(false); setA({ ...a, [key]: event.target.valueAsNumber }); }} className="field" /></label>)}</div>
        <div className="mt-4"><ErrorBox message={err} /></div>
        <div className="mt-4 flex flex-wrap items-center gap-3"><Button type="submit" loading={saving} disabled={!budgetDirty}>Recalculate & save</Button>
          <p className="text-xs text-slate-500" role="status">{budgetSaved ? "Budget assumptions saved." : budgetDirty ? "Showing the last saved estimate." : ""}</p></div>
      </form>
      <p className="mt-4 text-xs text-slate-500">{bud.basis}</p>
      <BudgetScenario budget={bud} hourlyRate={d.budget_assumptions.hourly_rate} contingencyPct={d.budget_assumptions.contingency_pct} selected={b.should_have.filter(feature => notes.features.includes(feature))} />
    </Card>
    </div>
    <div className="print-section stage-enter" hidden={tab !== "Roadmap"}><Card><SectionTitle icon={MapIcon} title="Development roadmap">{b.roadmap.length} week{b.roadmap.length === 1 ? "" : "s"}</SectionTitle>
      <ol className="relative space-y-4 border-l-2 border-slate-200 pl-6">{b.roadmap.map((w) => (<li key={w.week} className="relative">
        <span className="absolute -left-[37px] top-3 grid h-6 w-6 place-items-center rounded-full bg-[var(--ink)] text-[11px] font-semibold text-[var(--on-ink)] ring-4 ring-panel">{w.week}</span>
        <details className="roadmap-week rounded-xl border border-slate-200 p-4 transition hover:border-slate-300 hover:shadow-card">
          <summary className="flex items-center gap-3"><b className="min-w-0 flex-1 text-sm text-slate-900"><span className="text-slate-500">Week {w.week}:</span> {w.goal}</b>
            <Badge tone={w.complexity === "low" ? "green" : w.complexity === "high" ? "red" : "amber"}>{w.complexity}</Badge></summary>
          <div className="mt-3"><List items={w.tasks} tone="indigo" /></div>
          {(w.deliverables.length > 0 || w.dependencies.length > 0) && <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
            {w.deliverables.length > 0 && <p><b className="font-medium text-slate-700">Deliverables:</b> {w.deliverables.join("; ")}</p>}
            {w.dependencies.length > 0 && <p><b className="font-medium text-slate-700">Depends on:</b> {w.dependencies.join("; ")}</p>}</div>}
        </details></li>))}</ol></Card>

    </div>
    <div className="print-section stage-enter" hidden={tab !== "Experiments"}><Card><SectionTitle icon={Users} title="Customer validation">Test these before investing further.</SectionTitle>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6"><div><H>Interview questions</H><ol className="space-y-2 text-sm text-slate-700">{b.interview_questions.map((q, i) => <li key={i} className="flex gap-3"><span className="font-semibold tabular-nums text-slate-400">{String(i + 1).padStart(2, "0")}</span>{q}</li>)}</ol></div>
          <div><H>Assumptions to test before investing further</H><List items={b.key_assumptions} tone="amber" /></div></div>
        <div><H>Experiments</H>{!b.experiments.length && <List items={[]} />}<ul className="space-y-3">{b.experiments.map((e, i) => <li key={i} className="rounded-xl border border-slate-200 p-4 text-sm">
          <b className="text-slate-900">{e.name}</b><p className="mt-1 text-slate-600">{e.method}</p>
          <p className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800"><b className="font-medium">Success:</b> {e.success_criteria}</p>
          <details className="no-print mt-3 rounded-lg border border-slate-200 p-2">
            <summary className="text-sm font-medium text-accent">Add experiment details</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">{experimentFields.map(field => <label key={field} className="text-xs">{field}<input className="field" maxLength={500}
              value={notes.experimentDetails?.[i]?.[field] ?? ""}
              onChange={event => updateNotes({ ...notes, experimentDetails: { ...notes.experimentDetails, [i]: { ...notes.experimentDetails?.[i], [field]: event.target.value } } })} />
            </label>)}</div>
          </details>
          <label className="no-print mt-3 block text-xs text-slate-600">Status on this device
            <select className="field" value={notes.experiments[i] ?? "Planned"} onChange={event => updateNotes({ ...notes, experiments: { ...notes.experiments, [i]: event.target.value } })}>
              <option>Planned</option><option>In progress</option><option>Completed</option>
            </select></label></li>)}</ul></div>
      </div></Card>

    </div>
    <div className="print-section stage-enter" hidden={tab !== "Risks & assumptions"}><Card><SectionTitle icon={TrendingUp} title="Business model">Review business assumptions and identify what to test.</SectionTitle>
      <div className="mb-4"><H>Assumptions to test</H><List items={b.key_assumptions} tone="amber" /></div><div className="grid gap-4 md:grid-cols-3"><div className="rounded-xl bg-slate-50/70 p-4 ring-1 ring-inset ring-slate-200/70"><H>Monetization options</H><List items={b.monetization} tone="green" /></div>
        <div className="rounded-xl bg-slate-50/70 p-4 ring-1 ring-inset ring-slate-200/70"><H>Acquisition channels</H><List items={b.acquisition_channels} tone="indigo" /></div>
        <div className="rounded-xl bg-slate-50/70 p-4 ring-1 ring-inset ring-slate-200/70"><H>Business risks</H><List items={b.business_risks} tone="red" /></div></div></Card>

    </div>
    </div>
  </div>);
}
