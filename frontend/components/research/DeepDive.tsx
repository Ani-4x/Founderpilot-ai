"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2, RefreshCw, RotateCcw, type LucideIcon } from "lucide-react";
import { api } from "@/lib/api";
import { relativeTime } from "@/lib/format";
import type { DiveSection, DiveState, Dives } from "@/types";

/** Loads an idea's deep-dive sections and polls while any of them is running. */
export function useDives(projectId: number, ideaId: number) {
  const [dives, setDives] = useState<Dives | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = useRef(ideaId);
  current.current = ideaId;

  const load = useCallback(async () => {
    try {
      const d = await api.deepDives(projectId, ideaId);
      if (current.current === ideaId) { setDives(d); setError(null); }
    } catch (e) { if (current.current === ideaId) setError((e as Error).message); }
  }, [projectId, ideaId]);

  useEffect(() => { setDives(null); void load(); }, [load]);
  const running = !!dives && Object.values(dives).some(d => d.status === "running");
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [running, load]);

  const start = useCallback(async (section: DiveSection, force = false) => {
    setError(null);
    try {
      const d = await api.startDeepDive(projectId, ideaId, section, force);
      if (current.current === ideaId) setDives(d);
    } catch (e) { setError((e as Error).message); }
  }, [projectId, ideaId]);

  return { dives, error, start };
}

export type SectionMeta = { title: string; icon: LucideIcon; finds: string[]; time: string };

/** Idle → running (live progress) → ready | failed. A section starts researching the first time it is opened. */
export function DiveShell<T>({ meta, state, onStart, children }: { meta: SectionMeta; state: DiveState | undefined; onStart: (force?: boolean) => void; children: (data: T) => ReactNode }) {
  const started = useRef(false);
  useEffect(() => {
    if (state?.status === "idle" && !started.current) { started.current = true; onStart(); }
  }, [state?.status, onStart]);

  if (!state || state.status === "idle" || state.status === "running") {
    const waiting = state?.progress?.startsWith("Waiting") || state?.progress === "Queued";
    return <section className="panel panel-roomy dive-running" role="status" aria-live="polite">
      <h2 className="panel-title"><Loader2 size={19} className="animate-spin text-accent" />Researching {meta.title.toLowerCase()}</h2>
      <p className="dive-progress">{state?.progress && state.status === "running" ? state.progress : "Starting…"}</p>
      <p className="panel-note">{waiting ? "Sections run one at a time to stay within the AI's rate limits." : `Usually ${meta.time}. You can switch sections or leave this page; results are saved.`}</p>
      <ul className="dive-finds">{meta.finds.map(f => <li key={f}>{f}</li>)}</ul>
    </section>;
  }
  if (state.status === "failed") {
    const err = state.error ?? "";
    const rateLimited = /rate limit|429/i.test(err);
    const daily = /tokens per day|TPD/i.test(err);
    const wait = err.match(/try again in ((?:\d+h)?(?:\d+m)?[\d.]+s)/i)?.[1]?.replace(/\.\d+s$/, "s");
    return <section className="panel panel-roomy" role="alert">
      <h2 className="panel-title"><RotateCcw size={19} />{meta.title} research did not finish</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-700">{daily
        ? `The AI provider's free daily token limit has been reached${wait ? `. It frees up in about ${wait}` : ""}. Nothing is lost; run it again after that.`
        : rateLimited ? `The AI provider's free-tier rate limit was reached. Wait ${wait ? `about ${wait}` : "a minute"}, then run it again.`
        : "Something went wrong while researching this section. Running it again usually works."}</p>
      {state.error && <details className="mt-2 text-xs text-slate-500"><summary>Technical details</summary><p className="mt-1 break-words">{state.error}</p></details>}
      <button type="button" className="cta cta-small mt-4" onClick={() => onStart(true)}><RefreshCw size={14} />Run it again</button>
    </section>;
  }
  const data = state.data as (T & { sources?: unknown[]; duration_seconds?: number; generated_at?: string }) | null;
  return <div className="dive-ready stage-enter">
    {data && children(data)}
    <p className="dive-footer">
      Researched {data?.generated_at ? relativeTime(data.generated_at) : ""}{data?.sources ? ` · ${data.sources.length} source${data.sources.length === 1 ? "" : "s"} checked` : ""}
      <button type="button" className="link" onClick={() => onStart(true)}><RefreshCw size={12} />Research again</button>
    </p>
  </div>;
}
