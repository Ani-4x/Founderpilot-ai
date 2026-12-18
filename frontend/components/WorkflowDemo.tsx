"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Compass, Fingerprint, Layers3, Lightbulb, ScanSearch, ScrollText } from "lucide-react";

const workflow = [
  { title: "Define your idea", icon: Lightbulb, detail: "Describe the problem, who experiences it, and the constraints that matter." },
  { title: "Explore solutions", icon: Layers3, detail: "Compare AI-generated directions and choose up to three to research." },
  { title: "Research the market", icon: ScanSearch, detail: "Explore real competitors, source-supported claims, and gaps in the evidence." },
  { title: "Validate & decide", icon: Fingerprint, detail: "Review scores, challenge assumptions, and choose which direction to build." },
  { title: "Build your blueprint", icon: ScrollText, detail: "Turn your chosen solution into features, milestones, experiments, and a budget." },
];

export default function WorkflowDemo() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);      // tours the stages until the visitor picks one
  const [paused, setPaused] = useState(false); // ...and waits while the pointer is over it
  useEffect(() => {
    if (!auto || paused || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setActive(a => (a + 1) % workflow.length), 3200);
    return () => clearTimeout(t);
  }, [auto, paused, active]);
  const stage = workflow[active];
  const outputs = [
    ["Problem statement", "Target audience", "Working constraints"],
    ["Opportunity cards", "Shortlist", "Side-by-side comparison"],
    ["Competitor comparison", "Evidence and sources", "Search activity"],
    ["Criteria comparison", "Risks and assumptions", "Founder approval"],
    ["Feature priorities", "Delivery roadmap", "Budget scenarios"],
  ];
  return <section className="product-window" id="workflow" aria-label="Interactive product preview" data-auto={auto && !paused}
    onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
    <header><span><Compass size={17} /> FounderPilot</span><span>Interactive preview</span></header>
    <div className="preview-map" role="group" aria-label="Explore workflow stages">
      <div className="preview-core" aria-hidden="true"><stage.icon key={active} className="core-icon" size={29} strokeWidth={1.5} /></div>
      {workflow.map(({ title, icon: Icon }, i) => <button type="button" key={title} data-stage={i} aria-pressed={active === i} onClick={() => { setActive(i); setAuto(false); }}>
        <Icon size={16} /><span>{title}</span></button>)}
    </div>
    {auto && <div className="preview-timer" key={`t${active}`} aria-hidden="true"><i /></div>}
    <div className="preview-inspector" key={active}><div><h2>{stage.title}</h2><p>{stage.detail}</p></div>
      <ul>{outputs[active].map(item => <li key={item}><ArrowRight size={13} />{item}</li>)}</ul>
    </div>
  </section>;
}
