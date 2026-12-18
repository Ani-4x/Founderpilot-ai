"use client";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import Mascot from "./Mascot";

const COLORS = ["var(--hl)", "#3ba6f1", "#f07c8a", "var(--ink)"];

/** A one-off confetti burst. Pieces get their direction and spin from CSS variables; it removes itself when done. */
export function Confetti({ pieces = 36 }: { pieces?: number }) {
  const [on, setOn] = useState(true);
  useEffect(() => { const t = setTimeout(() => setOn(false), 2600); return () => clearTimeout(t); }, []);
  if (!on) return null;
  return <div className="confetti" aria-hidden="true">{Array.from({ length: pieces }, (_, i) => {
    const angle = (i / pieces) * Math.PI * 2 + (i % 3) * 0.3;
    const dist = 120 + ((i * 47) % 140);
    return <i key={i} style={{
      ["--x" as string]: `${Math.cos(angle) * dist}px`, ["--y" as string]: `${Math.sin(angle) * dist * 0.7 - 60}px`,
      ["--r" as string]: `${(i * 97) % 720 - 360}deg`, ["--d" as string]: `${(i % 6) * 40}ms`,
      background: COLORS[i % COLORS.length], borderRadius: i % 4 === 0 ? "50%" : "2px",
    }} />;
  })}</div>;
}

/** Shown above a finished blueprint the first time the founder opens it: Kit cheers and the confetti flies once. */
export function BlueprintCelebration({ projectId }: { projectId: number }) {
  const key = `fp-celebrated-${projectId}`;
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { if (!localStorage.getItem(key)) { setShow(true); localStorage.setItem(key, "1"); } } catch { /* storage blocked: skip the party */ }
  }, [key]);
  if (!show) return null;
  return <div className="celebrate-banner no-print" role="status">
    <Confetti />
    <Mascot pose="celebrate" size={84} />
    <div className="min-w-0"><strong>Your MVP blueprint is ready.</strong><p>From a problem to a plan you can build, backed by evidence. Nice work.</p></div>
    <button type="button" className="icon-button" aria-label="Dismiss" onClick={() => setShow(false)}><X size={17} /></button>
  </div>;
}
