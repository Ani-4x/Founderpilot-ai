"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ClipboardList, Lightbulb, SlidersHorizontal, Users } from "lucide-react";
import { useForm, type FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api } from "@/lib/api";
import { Button, ErrorBox } from "@/components/ui";
import { kitSay } from "@/lib/kit";

function composeContext(audience: string, context: string) {
  return [audience && `Target audience: ${audience}`, context].filter(Boolean).join("\n\n");
}

const schema = z.object({
  problem_statement: z.string().trim().min(10, "Describe the problem in at least 10 characters.").max(4000),
  audience: z.string().trim().max(1200),
  extra_context: z.string().trim().max(4000),
  industry: z.string().trim().min(2, "Enter an industry or use the default.").max(200),
  geography: z.string().trim().min(2, "Enter a geography or use the default.").max(200),
  budget: z.number({ invalid_type_error: "Enter a number." }).min(0),
  currency: z.string().trim().length(3, "Use a three-letter currency code."),
  timeline: z.string().trim().min(1, "Enter an indicative timeline.").max(100),
  team_size: z.number({ invalid_type_error: "Enter a team size." }).int().min(1).max(1000),
  technical_expertise: z.string().trim().min(2, "Describe technical expertise or use the default.").max(200),
}).refine(values => composeContext(values.audience, values.extra_context).length <= 4000, {
  path: ["extra_context"], message: "Keep the audience and additional context under 4,000 characters combined.",
});
type Values = z.infer<typeof schema>;
const defaults: Values = {
  problem_statement: "", audience: "", extra_context: "", industry: "Unspecified", geography: "Unspecified",
  budget: 0, currency: "USD", timeline: "4 weeks", team_size: 1, technical_expertise: "Unspecified",
};
const steps = [
  { label: "Problem", icon: Lightbulb, title: "What problem are you trying to solve?", detail: "Describe what people struggle with today and why it matters." },
  { label: "Audience", icon: Users, title: "Who experiences this problem?", detail: "Describe the people or teams you would like to help." },
  { label: "Constraints", icon: SlidersHorizontal, title: "What are you working with?", detail: "Adjust the defaults if you know your scope, market, or resources." },
  { label: "Review", icon: ClipboardList, title: "Review your project brief.", detail: "You can edit any answer before creating the project." },
];
const fields: FieldPath<Values>[][] = [["problem_statement"], ["audience", "extra_context"], ["industry", "geography", "budget", "currency", "timeline", "team_size", "technical_expertise"]];
const labels: Record<keyof Values,string> = { problem_statement: "Problem statement", audience: "Target audience", extra_context: "Additional context", industry: "Industry", geography: "Geographic focus", budget: "Budget", currency: "Currency", timeline: "Timeline", team_size: "Team size", technical_expertise: "Technical expertise" };
const examples = [
  { label: "Food waste", problem: "Independent cafés struggle to predict daily pastry demand, so they waste stock or sell out early.", audience: "Independent café owners and shop managers" },
  { label: "Freelancer admin", problem: "Independent designers lose billable hours chasing overdue invoices across email and spreadsheets.", audience: "Freelance designers working with multiple clients" },
  { label: "Clinic scheduling", problem: "Small clinics lose appointment capacity when patients cancel and staff cannot fill the slots quickly.", audience: "Practice managers at independent clinics" },
];
const key = "founder-brief-v1";

export default function NewProject() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [createdId, setCreatedId] = useState<number | null>(null);
  const { register, reset, watch, trigger, setValue, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults });
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const draft = JSON.parse(raw) as Partial<Values>;
        const clean = Object.fromEntries(Object.entries(defaults).map(([name, fallback]) => {
          const value = draft[name as keyof Values];
          return [name, typeof value === typeof fallback ? value : fallback];
        }));
        reset({ ...defaults, ...clean });
        setSaved(true);
      }
    } catch { /* A draft is optional. */ }
    let last = 0;
    const subscription = watch((values, { type }) => {
      // Kit listens while you type (it peeks out of its den), at most every 700 ms.
      if (type === "change" && Date.now() - last > 700) { last = Date.now(); kitSay("think", 1500); }
      try { localStorage.setItem(key, JSON.stringify(values)); setSaved(true); } catch { setSaved(false); }
    });
    return () => subscription.unsubscribe();
  }, [watch, reset]);
  const values = watch();
  const current = steps[step];

  async function continueStep() {
    if (await trigger(fields[step], { shouldFocus: true })) { setStep(step + 1); kitSay("happy"); }
    else kitSay("oops");
  }
  async function submit({ audience, extra_context, ...brief }: Values, launch: boolean) {
    setErr(null);
    kitSay("celebrate", 10_000);
    try {
      const project = await api.create({ ...brief, currency: brief.currency.toUpperCase(), extra_context: composeContext(audience, extra_context) });
      setCreatedId(project.id);
      try { localStorage.removeItem(key); } catch { /* Project is already persisted. */ }
      if (launch) await api.start(project.id);
      router.push(`/projects/${project.id}`);
    } catch (error) { setErr((error as Error).message); kitSay("oops"); }
  }
  function input(name: keyof Values, options: { rows?: number; placeholder?: string; maxLength?: number; numeric?: boolean; hint?: string } = {}) {
    const props = { className: "field", placeholder: options.placeholder, maxLength: options.maxLength, "aria-invalid": !!errors[name],
      "aria-describedby": errors[name] || options.hint ? `${name}-hint` : undefined, ...register(name, { valueAsNumber: options.numeric }) };
    return <label className="block text-sm font-medium">{labels[name]}
      {options.rows ? <textarea rows={options.rows} {...props} /> : <input type={options.numeric ? "number" : "text"} step="any" {...props} />}
      {(errors[name] || options.hint) && <span id={`${name}-hint`} className={`mt-1 block text-xs ${errors[name] ? "text-red-700" : "text-slate-500"}`}>{errors[name]?.message ?? options.hint}</span>}
    </label>;
  }
  return <div className="wizard">
    <header className="brief-header"><h1>Project brief</h1>
      <ol aria-label="Brief steps">{steps.map(({ label, icon: Icon }, i) => <li key={label}>
        <button type="button" disabled={i >= step || isSubmitting} aria-current={i === step ? "step" : undefined} onClick={() => setStep(i)}>
          <span className="stage-icon">{i < step ? <Check size={16} /> : <Icon size={16} />}</span>{label}
        </button>
      </li>)}</ol>
    </header>
    <form noValidate className="wizard-form" onSubmit={event => { event.preventDefault();
      if (createdId !== null) return;
      const submitter = (event.nativeEvent as SubmitEvent).submitter;
      const launch = submitter?.getAttribute("value") === "launch";
      if (step < 3) void continueStep(); else void handleSubmit(values => submit(values, launch), invalid => {
      const first = fields.findIndex(group => group.some(name => invalid[name]));
      if (first >= 0) setStep(first);
    })(); }}>
      <div className="wizard-progress" role="progressbar" aria-label="Project brief progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={step + 1}>{steps.map(({ label }, i) => <span key={label} data-filled={i <= step} />)}</div>
      <div className="stage-enter space-y-5" key={step}>
        <div><span className="text-xs font-semibold text-accent">Step {step + 1} of {steps.length}</span><h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{current.title}</h2><p className="mt-2 text-sm text-slate-600">{current.detail}</p></div>
        {step === 0 && <>{input("problem_statement", { rows: 6, maxLength: 4000, placeholder: "Independent cafés struggle to predict daily pastry demand…" })}
</>}
        {step === 1 && <>{input("audience", { rows: 4, maxLength: 1200, hint: "Optional. Describe a role, situation, or customer segment." })}{input("extra_context", { rows: 3, maxLength: 4000, hint: "Optional. Add useful background or approaches you have already tried." })}</>}
        {step === 2 && <div className="grid gap-4 sm:grid-cols-2">{input("industry")}{input("geography")}{input("budget", { numeric: true, hint: "Leave at zero if you have no budget to enter." })}{input("currency", { maxLength: 3 })}{input("timeline")}{input("team_size", { numeric: true })}{input("technical_expertise", { hint: "For example, comfortable with Python and React." })}</div>}
        {step === 3 && <div className="space-y-3">{fields.map((group, i) => <section className="rounded-xl border border-slate-200 bg-slate-50 p-4" key={steps[i].label}>
          <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">{steps[i].label}</h3><Button type="button" variant="ghost" size="sm" disabled={isSubmitting} onClick={() => setStep(i)}>Edit {steps[i].label.toLowerCase()}</Button></div>
          <dl className="grid gap-3 sm:grid-cols-2">{group.map(name => <div key={name}><dt className="text-xs text-slate-500">{labels[name]}</dt><dd className="text-sm">{values[name] === "" ? "Unspecified" : String(values[name])}</dd></div>)}</dl></section>)}</div>}
      </div>
      <ErrorBox message={err} />
      {err && createdId !== null && <Link className="link" href={`/projects/${createdId}`}>Open the saved project and retry ideation</Link>}
      <div className="wizard-actions"><div className="flex items-center gap-3">{step > 0 && <Button type="button" variant="ghost" disabled={isSubmitting} onClick={() => setStep(step - 1)}><ArrowLeft size={16} /> Back</Button>}{saved && <span className="text-xs text-slate-500">Draft saved on this device</span>}</div>
        <div className="flex flex-wrap gap-2">
          {step === 3 && <Button type="submit" value="launch" disabled={isSubmitting || createdId !== null} variant="secondary">Create &amp; generate ideas</Button>}
          <Button type="submit" size="lg" disabled={createdId !== null} loading={isSubmitting}>{step === 3 ? "Create project" : "Continue"}<ArrowRight size={16} /></Button>
        </div></div>
    </form>
    <aside className="brief-context">
      <div className="brief-paper">
        <ClipboardList size={20} className="text-accent" /><h2>Brief preview</h2>
        <dl>{(["problem_statement", "audience", "timeline", "budget"] as const).map(name => <div key={name}>
          <dt>{labels[name]}</dt><dd>{name === "budget" ? (Number.isFinite(values.budget) && values.budget > 0 ? `${values.currency} ${values.budget.toLocaleString()}` : "Budget to be determined") : values[name] || "Awaiting input"}</dd>
        </div>)}</dl>
      </div>
      {step === 0 && <div className="brief-examples"><h2>Start with an example</h2>
        {examples.map(example => <button type="button" key={example.label} aria-pressed={values.problem_statement === example.problem}
          onClick={() => { setValue("problem_statement", example.problem, { shouldValidate: true }); setValue("audience", example.audience); kitSay("happy"); }}>
          <Lightbulb size={16} /><span><strong>{example.label}</strong><small>{example.audience}</small></span><ArrowRight size={15} />
        </button>)}
      </div>}
      {step === 1 && <p>Describe the customer who feels the problem most often. You can leave this open if you’re still exploring the audience.</p>}
      {step === 2 && <div className="brief-examples"><h2>Set an indicative timeline</h2>{["2 weeks", "4 weeks", "8 weeks"].map(timeline => <button type="button" key={timeline} aria-pressed={values.timeline === timeline} onClick={() => setValue("timeline", timeline, { shouldValidate: true })}><SlidersHorizontal size={16} />{timeline}</button>)}</div>}
      {step === 3 && <p>Create the brief on its own or start ideation now. You’ll approve which solutions go into research.</p>}
    </aside>
  </div>;
}

