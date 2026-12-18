"use client";

import { useState } from "react";
import { BarChart3 } from "lucide-react";
import type { ValidationView } from "@/types";
import { Badge, Card, SectionTitle, SourceLink } from "./ui";

const palette = ["#2f95dd", "#e8606f", "#c98a16"];

export default function CriteriaChart({ view }: { view: ValidationView }) {
  const [filter, setFilter] = useState("all");
  const [evidenceOnly, setEvidenceOnly] = useState(false);
  const [picked, setPicked] = useState<{ id: number; key: string } | null>(null);
  const [hover, setHover] = useState<typeof picked>(null);
  const assessments = view.assessments.filter(item => filter === "all" || String(item.idea_id) === filter);
  const criteria = Object.entries(view.criteria_labels).filter(([key]) => assessments.some(item => item.criteria[key] && (!evidenceOnly || item.criteria[key].evidence_backed)));
  const current = hover ?? picked;
  const assessment = current ? assessments.find(item => item.idea_id === current.id) : undefined;
  const result = current && assessment?.criteria[current.key];
  return <section className="criteria-dashboard">
    <Card>
      <SectionTitle icon={BarChart3} title="How the ideas score">Each idea is scored from 1 (weak) to 5 (strong) on the same six questions.</SectionTitle>
      <div className="chart-controls">
        <label>Solution<select className="field" value={filter} onChange={event => { setFilter(event.target.value); setPicked(null); setHover(null); }}>
          <option value="all">All solutions</option>{view.assessments.map(item => <option key={item.idea_id} value={item.idea_id}>{item.title}</option>)}
        </select></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={evidenceOnly} onChange={event => { setEvidenceOnly(event.target.checked); setPicked(null); setHover(null); }} /> Only scores backed by a source</label>
      </div>
      <ul className="chart-legend">{assessments.map(item => <li key={item.idea_id}><i style={{ background: palette[view.assessments.indexOf(item) % palette.length] }} />{item.title}</li>)}</ul>
      {!!criteria.length ? <div className="criteria-chart" role="group" aria-label="Original comparison scores">
        <div className="chart-axis" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map(value => <span key={value}>{value}</span>)}</div>
        {criteria.map(([key, label]) => <div key={key} className="chart-row">
          <strong>{label}</strong>
          <div>{assessments.map(item => {
            const score = item.criteria[key];
            if (!score || (evidenceOnly && !score.evidence_backed)) return null;
            const target = { id: item.idea_id, key };
            const selected = picked?.id === item.idea_id && picked.key === key;
            return <button key={item.idea_id} type="button" aria-label={`${item.title}, ${label}: ${score.score} out of 5`} aria-pressed={selected}
              onPointerEnter={() => setHover(target)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(target)} onBlur={() => setHover(null)} onClick={() => setPicked(selected ? null : target)}>
              <i style={{ width: `${score.score * 20}%`, background: palette[view.assessments.indexOf(item) % palette.length] }} /><span>{score.score}</span>
            </button>;
          })}</div>
        </div>)}
      </div> : <p className="text-sm text-slate-600">No evidence-backed criteria match this view.</p>}
    </Card>
    <Card className="criteria-inspector">
      <SectionTitle title="Score details" />
      {current && assessment && result ? <div className="stage-enter space-y-2" key={`${current.id}-${current.key}`}>
        <h3 className="font-semibold">{assessment.title}</h3><p className="text-sm text-slate-600">{view.criteria_labels[current.key]}</p>
        <strong className="block text-3xl">{result.score}<span className="text-base text-slate-500"> / 5</span></strong>
        <Badge tone={result.evidence_backed ? "green" : "amber"}>{result.evidence_backed ? "Backed by a source" : "AI's judgement"}</Badge>
        <p className="text-sm">{result.explanation}</p>
        {result.source_urls.map(url => <div key={url}><SourceLink url={url} /></div>)}
      </div> : <p className="text-sm text-slate-600">Hover or focus a bar to inspect the score. Select a bar to keep its explanation open.</p>}
    </Card>
  </section>;
}
