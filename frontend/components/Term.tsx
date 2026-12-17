"use client";
import { Fragment, type ReactNode } from "react";
import { GLOSSARY_RE, lookup, type GlossaryEntry } from "@/lib/glossary";

/** A jargon word with its plain-English meaning on hover, keyboard focus or tap. */
export function Term({ entry, children }: { entry: GlossaryEntry; children: ReactNode }) {
  return <span className="term" tabIndex={0}>{children}<span role="tooltip" className="term-tip"><b>{entry.term}</b>{entry.meaning}</span></span>;
}

/** Underline the first appearance of each glossary term in `text`. `seen` is shared across one block of text. */
export function glossed(text: string, seen: Set<string>): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(GLOSSARY_RE)) {
    const entry = lookup(m);
    if (!entry || seen.has(entry.term) || m.index === undefined) continue;
    seen.add(entry.term);
    if (m.index > last) out.push(<Fragment key={out.length}>{text.slice(last, m.index)}</Fragment>);
    out.push(<Term key={out.length} entry={entry}>{m[0]}</Term>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(<Fragment key={out.length}>{text.slice(last)}</Fragment>);
  return out;
}

/** Short AI-written text with **bold** and glossary terms. */
export function Plain({ text, seen }: { text: string; seen?: Set<string> }) {
  const s = seen ?? new Set<string>();
  return <>{text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i}>{glossed(part.slice(2, -2), s)}</strong>
      : <Fragment key={i}>{glossed(part, s)}</Fragment>)}</>;
}
