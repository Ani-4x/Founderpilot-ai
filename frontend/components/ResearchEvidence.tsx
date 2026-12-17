"use client";

import type { Research } from "@/types";
import { Badge, List, SourceLink } from "./ui";
import { parseTime } from "@/lib/format";

export function CompetitorMatrix({ items }: { items: Research[] }) {
  const rows = items.flatMap(item => item.competitors.map((competitor, i) => ({ item, competitor, i })));
  if (!rows.length) return <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">No competitors could be verified in the reviewed sources.</p>;
  return <div className="overflow-x-auto rounded-xl border border-slate-200" role="region" aria-label="Competitor comparison" tabIndex={0}>
    <table className="w-full min-w-[600px] text-left text-sm">
      <thead className="bg-slate-50 text-slate-500"><tr>{["Competitor", "Verified pricing", "Features", "Strengths and weaknesses"].map(label => <th key={label} scope="col" className="p-3 font-medium">{label}</th>)}</tr></thead>
      <tbody>{rows.map(({ item, competitor: c, i }) => <tr key={`${item.idea_id}-${i}`} className="border-t border-slate-200 align-top">
        <th scope="row" className="p-3 text-left font-semibold">{c.name}{items.length > 1 && <span className="block text-xs font-normal text-slate-500">{item.idea_title}</span>}<SourceLink url={c.source_url} /></th>
        <td className="p-3">{c.pricing ?? "Unavailable"}</td><td className="p-3"><List items={c.features} /></td>
        <td className="p-3"><details><summary className="text-accent">Analysis & evidence</summary><div className="mt-2 space-y-2"><List items={c.strengths} tone="green" /><List items={c.weaknesses} tone="red" />{c.evidence_quote && <blockquote className="border-l border-indigo-200 pl-2 text-slate-500">“{c.evidence_quote}”</blockquote>}</div></details></td>
      </tr>)}</tbody>
    </table>
  </div>;
}

export function EvidenceCards({ items }: { items: Research[] }) {
  const claims = items.flatMap(item => item.claims.map((claim, i) => ({ claim, item, i })));
  if (!claims.length) return <p className="text-sm text-slate-500">No claims were recorded.</p>;
  return <ul className="space-y-3">{claims.map(({ claim, item, i }) => {
    const verified = claim.status === "source_supported";
    return <li key={`${item.idea_id}-${i}`} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <Badge tone={verified ? "green" : "amber"} dot>{verified ? "Checked ✓" : "Not confirmed"}</Badge>
      <p className="mt-2 text-sm">{claim.claim}</p>
      {verified && claim.quote && <blockquote className="mt-2 border-l border-indigo-200 pl-3 text-sm text-slate-600">“{claim.quote}”</blockquote>}
      <div className="mt-2"><SourceLink url={claim.source_url} /></div>
    </li>;
  })}</ul>;
}

export function Sources({ items }: { items: Research[] }) {
  const sources = items.flatMap(item => item.sources.map((source, i) => ({ source, item, i })));
  if (!sources.length) return <p className="text-sm text-slate-500">No sources were recorded.</p>;
  return <div className="space-y-3">{sources.map(({ source: s, item, i }) => <details key={`${item.idea_id}-${i}`} className="rounded-xl border border-slate-200 p-3">
    <summary className="text-sm"><span className="mr-2 break-all">{s.title || s.url}</span><Badge tone={s.verification_status === "fetched_verified" ? "green" : s.verification_status === "failed" ? "red" : "slate"}>{s.verification_status.replace(/_/g, " ")}</Badge></summary>
    <div className="mt-3 space-y-2 text-sm text-slate-600"><SourceLink url={s.url} /><p>Retrieved {parseTime(s.retrieved_at).toLocaleString()}</p>
      {s.extracted_evidence && <p>{s.extracted_evidence}</p>}{s.error && <p>{s.error}</p>}</div>
  </details>)}</div>;
}
