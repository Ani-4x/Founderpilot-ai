"use client";
import { Compass } from "lucide-react";
import type { Idea, ValueType } from "@/types";
import { Panel } from "./parts";

export const VALUE_TYPES: Record<ValueType, { label: string; short: string; blurb: string }> = {
  painkiller: { label: "Painkiller", short: "Pain-driven", blurb: "Fixes a real problem people already have: it saves time or money, or removes a headache." },
  desire: { label: "Desire-driven", short: "Desire-driven", blurb: "Something people want rather than need: it is fun, convenient, or makes them look or feel good." },
  hybrid: { label: "Hybrid", short: "Hybrid", blurb: "Both: it fixes a real problem and is also something people enjoy or want." },
};

const NECESSITY: Record<string, string> = { essential: "Essential", important: "Important, not urgent", discretionary: "Nice to have" };

export function ValueTag({ type, pending = false }: { type?: ValueType | null; pending?: boolean }) {
  if (!type) return pending ? <span className="value-tag" data-type="pending">Classifying…</span> : null;
  return <span className="value-tag" data-type={type} title={VALUE_TYPES[type].blurb}>{VALUE_TYPES[type].label}</span>;
}

/** "Why customers would want this": the idea's value classification and what drives willingness to pay. */
export function ValuePanel({ idea, pending }: { idea: Idea; pending: boolean }) {
  const type = idea.value_type, profile = idea.value_profile;
  return <Panel icon={Compass} title="Why customers would want this" note="AI interpretation of the idea, not research findings.">
    {!type || !profile ? <p className="empty-note">{pending ? "Classifying this idea…" : "This idea has not been classified yet."}</p> : <div className="value-panel">
      <div className="value-head"><ValueTag type={type} /><p>{VALUE_TYPES[type].blurb}</p></div>
      <p className="value-why">{profile.why}</p>
      <dl className="value-facts">
        <div><dt>What motivates customers</dt><dd>{profile.motivation}</dd></div>
        <div><dt>How essential it is</dt><dd><b>{NECESSITY[profile.necessity] ?? profile.necessity}</b>{profile.necessity_note && <> · {profile.necessity_note}</>}</dd></div>
        <div><dt>How often the need comes up</dt><dd>{profile.frequency}</dd></div>
        {profile.willingness_to_pay.length > 0 && <div><dt>What affects willingness to pay</dt>
          <dd><ul className="dot-list">{profile.willingness_to_pay.map((f, i) => <li key={i}>{f}</li>)}</ul></dd></div>}
      </dl>
    </div>}
  </Panel>;
}
