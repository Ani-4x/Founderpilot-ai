"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { deleteProject } from "@/lib/projectActions";
import { showToast } from "@/lib/toast";
import { kitSay } from "@/lib/kit";
import { projectTitle } from "@/lib/format";
import type { Project } from "@/types";

export const HOLD_MS = 1500;

/** A bin button that deletes only after being held down: red fills the bin from the bottom while held,
 *  and drains if let go early. Mouse, touch (slide off to cancel) and keyboard (hold Enter or Space) all work. */
export default function HoldDelete({ project, className, size = 16, disabled, disabledReason, onDeleted }: {
  project: Project; className: string; size?: number; disabled?: boolean; disabledReason?: string; onDeleted?: () => void;
}) {
  const [holding, setHolding] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const title = projectTitle(project);

  useEffect(() => () => { if (timer.current !== undefined) window.clearTimeout(timer.current); }, []);

  async function run() {
    setBusy(true);
    try {
      await deleteProject(project);
      showToast(`Deleted "${title}"`);
      kitSay("sad");
      onDeleted?.();
    } catch (e) {
      showToast(`Could not delete it. ${(e as Error).message}`, "error");
      setBusy(false);
    }
  }
  const start = () => {
    if (disabled || busy || timer.current !== undefined) return;
    setHolding(true);
    timer.current = window.setTimeout(() => { timer.current = undefined; setHolding(false); run(); }, HOLD_MS);
  };
  const stop = () => {
    if (timer.current !== undefined) { window.clearTimeout(timer.current); timer.current = undefined; }
    setHolding(false);
  };
  const isKey = (k: string) => k === "Enter" || k === " ";

  return <button type="button" className={`hold-delete ${className}`} data-holding={holding || undefined} data-busy={busy || undefined}
    disabled={disabled || busy} style={{ "--hold-ms": `${HOLD_MS}ms` } as CSSProperties}
    title={disabled ? disabledReason : "Press and hold to delete"}
    aria-label={`Delete project: ${title}. Press and hold to delete.`}
    onPointerDown={e => { if (e.button === 0) start(); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
    onKeyDown={e => { if (isKey(e.key)) { e.preventDefault(); if (!e.repeat) start(); } }}
    onKeyUp={e => { if (isKey(e.key)) stop(); }} onBlur={stop} onContextMenu={e => e.preventDefault()}>
    {busy ? <Loader2 size={size} className="animate-spin" /> : <>
      <Trash2 size={size} />
      <span className="hold-delete-fill" aria-hidden="true"><Trash2 size={size} /></span>
    </>}
  </button>;
}
