import { Loader2, AlertTriangle } from "lucide-react";
import { Plain } from "./Term";
import type { ReactNode, ButtonHTMLAttributes, ComponentType } from "react";

type Icon = ComponentType<{ className?: string }>;

export function Button({ variant = "primary", size = "md", loading, className = "", children, ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md" | "lg"; loading?: boolean }) {
  const v = {
    primary: "bg-indigo-600 text-white shadow-sm hover:bg-indigo-500 hover:shadow-glow focus-visible:ring-indigo-500/40",
    secondary: "border border-slate-300 bg-panel text-slate-800 shadow-sm hover:border-slate-400 hover:bg-slate-50 focus-visible:ring-slate-400/30",
    ghost: "text-slate-700 hover:bg-slate-100 focus-visible:ring-slate-400/30",
    danger: "bg-red-600 text-white shadow-sm hover:bg-red-500 focus-visible:ring-red-500/40",
  }[variant];
  const s = { sm: "px-3 py-1.5 text-xs", md: "px-4 py-2 text-sm", lg: "px-6 py-3 text-base" }[size];
  return <button {...p} disabled={p.disabled || loading}
    className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition focus:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none ${v} ${s} ${className}`}>
    {loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}</button>;
}

export const Card = ({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) =>
  <div id={id} className={`panel panel-roomy ${className}`}>{children}</div>;

type Tone = "slate" | "green" | "amber" | "red" | "indigo";
const TONES: Record<Tone, { bg: string; dot: string }> = {
  slate: { bg: "bg-slate-100 text-slate-700 ring-slate-200", dot: "bg-slate-400" },
  green: { bg: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  amber: { bg: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500" },
  red: { bg: "bg-red-50 text-red-700 ring-red-200", dot: "bg-red-500" },
  indigo: { bg: "bg-indigo-50 text-accent ring-indigo-200", dot: "bg-indigo-500" },
};
export function Badge({ children, tone = "slate", dot = false }: { children: ReactNode; tone?: Tone; dot?: boolean }) {
  const t = TONES[tone];
  return <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${t.bg}`}>
    {dot && <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} />}{children}</span>;
}

export const ErrorBox = ({ message }: { message: string | null }) => message ?
  <div role="alert" className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" /><span>{message}</span></div> : null;

export const Spinner = ({ label }: { label: string }) =>
  <div role="status" className="panel text-sm text-slate-600">
    <div className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin text-accent" />{label}</div>
    <div aria-hidden="true" className="skeleton mt-4 h-2 w-3/4" />
    <div aria-hidden="true" className="skeleton mt-2 h-2 w-1/2" />
  </div>;

export const List = ({ items, tone = "slate" }: { items: string[]; tone?: Tone }) => items.length ?
  <ul className="space-y-1.5 text-sm text-slate-700">{items.map((x, i) => (
    <li key={i} className="flex gap-2.5"><span className={`mt-[0.5rem] h-1.5 w-1.5 shrink-0 rounded-full ${TONES[tone].dot}`} /><span><Plain text={x} /></span></li>))}</ul>
  : <p className="empty-note">None listed</p>;

export const H = ({ children }: { children: ReactNode }) =>
  <h3 className="eyebrow mb-2.5">{children}</h3>;

export const SectionTitle = ({ icon: I, title, children, action }: { icon?: Icon; title: ReactNode; children?: ReactNode; action?: ReactNode }) => (
  <div className="panel-head mb-4 flex-wrap items-start">
    <div className="min-w-0">
      <h2 className="panel-title">{I && <I className="h-[19px] w-[19px]" />}{title}</h2>
      {children && <p className="panel-note">{children}</p>}
    </div>{action}
  </div>);

export const Stat = ({ label, value, hint, accent = false }: { label: string; value: ReactNode; hint?: ReactNode; accent?: boolean }) => (
  <div className="stat" data-accent={accent}>
    <div className="stat-label">{label}</div>
    <div className="stat-value">{value}</div>
    {hint && <div className="stat-hint">{hint}</div>}
  </div>);

export const PageHeader = ({ eyebrow, title, children, action, level = "h1" }: { eyebrow?: string; title: ReactNode; children?: ReactNode; action?: ReactNode; level?: "h1" | "h2" }) => {
  const Title = level;
  return (
  <div className="flex flex-wrap items-end justify-between gap-4">
    <div>{eyebrow && <div className="eyebrow mb-1.5 text-accent">{eyebrow}</div>}
      <Title className="font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-[40px] sm:leading-tight">{title}</Title>
      {children && <p className="mt-2 max-w-2xl text-slate-600">{children}</p>}</div>
    {action}
  </div>);
};

export function SectionNav<T extends string>({ items, active, select, label }: { items: readonly T[]; active: T; select: (item: T) => void; label: string }) {
  return <div className="segmented no-print" role="group" aria-label={label}>{items.map(item =>
    <button type="button" key={item} aria-pressed={active === item} onClick={() => select(item)}>{item}</button>)}</div>;
}

export function SourceLink({ url, children }: { url: string; children?: ReactNode }) {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  return <a href={parsed.href} target="_blank" rel="noopener noreferrer" className="link break-all text-sm">{children ?? parsed.hostname}</a>;
}
