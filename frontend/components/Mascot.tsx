"use client";
/** Kit, FounderPilot's research fox: line art in ink, fox orange, highlighter cheeks.
 *  Kit grows with the project (see lib/kit LEVELS): peeking from its den → cub → explorer (neckerchief)
 *  → scout (reading glasses) → analyst (satchel) → pilot (flight cap and goggles) → captain (gold star).
 *  Each pose is one mood or task. The eyes follow the --look-x / --look-y CSS variables (set by KitFloat).
 *  Decorative unless a label is given; motion stops for reduced-motion users. */
import { useKit, type Mood } from "@/lib/kit";

export type MascotPose = "wave" | "think" | "search" | "plan" | "celebrate" | "sleep" | "oops" | "happy" | "sad";

const FUR = "#ee8a3a", BROWN = "#b0703c";
const ink = { stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
const fur = { ...ink, fill: FUR };
const white = { ...ink, fill: "var(--mascot-fill)" };

export default function Mascot({ pose = "wave", size = 96, level, label, className = "" }:
  { pose?: MascotPose | Mood; size?: number; level?: number; label?: string; className?: string }) {
  const shared = useKit();
  const lv = Math.max(0, Math.min(6, level ?? shared.level));
  const grow = 0.74 + lv * 0.045;   // a little bigger at every step
  const closed = pose === "sleep", happy = pose === "happy" || pose === "celebrate";
  return <svg className={`mascot ${className}`} data-pose={pose} data-level={lv} width={size} height={size} viewBox="0 0 120 120"
    role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
    <ellipse className="m-shadow" cx="60" cy="112" rx={26 * grow} ry="3.5" fill="currentColor" opacity=".08" />
    <g className="m-grow" style={{ transform: `scale(${grow})` }}>
      <g className="m-body">
        {lv >= 1 && <>
          {/* tail on the left, behind everything, so the right paw stays clear for waving */}
          <g className="m-tail">
            <path d="M42 104c-18 2-30-10-28-28 1-8 6-14 12-17-3 9-1 20 6 27 4 4 8 7 12 8z" {...fur} />
            <path d="M26 59c-6 3-11 9-12 17 0 3 0 6 1 8 2-6 6-11 11-14-1-4-1-8 0-11z" {...white} strokeWidth={2} />
          </g>
          <Arms pose={pose} />
          {/* sitting body with a white bib and paws */}
          <path d="M60 70c14 0 24 12 24 24 0 10-8 14-24 14s-24-4-24-14c0-12 10-24 24-24z" {...fur} />
          <path d="M60 78c6 0 9 7 9 14s-4 13-9 13-9-6-9-13 3-14 9-14z" fill="var(--mascot-fill)" />
          <ellipse cx="50" cy="107" rx="7" ry="3.6" {...white} />
          <ellipse cx="70" cy="107" rx="7" ry="3.6" {...white} />
        </>}
        {/* ears */}
        <g className="m-ear-l"><path d="M36 40l-5-25 22 13z" {...fur} /><path d="M37 33l-3-12 11 7z" fill="currentColor" opacity=".75" /></g>
        <g className="m-ear-r"><path d="M84 40l5-25-22 13z" {...fur} /><path d="M83 33l3-12-11 7z" fill="currentColor" opacity=".75" /></g>
        {/* head with a white lower face */}
        <path d="M30 44c3-12 15-18 30-18s27 6 30 18c2 8-2 15-10 20l-20 11-20-11c-8-5-12-12-10-20z" {...fur} />
        <path d="M60 74l-18-10c-6-4-9-9-8-14 7 1 12 5 16 10 3 3 6 5 10 5s7-2 10-5c4-5 9-9 16-10 1 5-2 10-8 14z" fill="var(--mascot-fill)" />
        <g className="m-face">
          <g className="m-gaze">{closed ? <><path d="M45 49q5 4 10 0" {...ink} /><path d="M65 49q5 4 10 0" {...ink} /></> :
            happy ? <><path d="M45 51q5-6 10 0" {...ink} /><path d="M65 51q5-6 10 0" {...ink} /></> :
            <g className="m-eyes">
              <ellipse cx="50" cy="49" rx={pose === "oops" ? 4.2 : 3.4} ry={pose === "oops" ? 5.2 : 4.3} fill="currentColor" />
              <ellipse cx="70" cy="49" rx={pose === "oops" ? 4.2 : 3.4} ry={pose === "oops" ? 5.2 : 4.3} fill="currentColor" />
              <circle cx="51.2" cy="47.4" r="1.2" fill="var(--mascot-fill)" />
              <circle cx="71.2" cy="47.4" r="1.2" fill="var(--mascot-fill)" />
            </g>}</g>
          {pose === "sad" && <><path d="M44 41l9 3" {...ink} strokeWidth={2} /><path d="M76 41l-9 3" {...ink} strokeWidth={2} /></>}
          <ellipse cx="42" cy="58" rx="4.5" ry="2.6" fill="var(--hl)" />
          <ellipse cx="78" cy="58" rx="4.5" ry="2.6" fill="var(--hl)" />
          <ellipse cx="60" cy="63" rx="3.6" ry="2.5" fill="currentColor" />
          {happy ? <path d="M55 67q5 7 10 0z" {...ink} fill="currentColor" /> :
            pose === "oops" ? <ellipse cx="60" cy="69.5" rx="2.4" ry="2.8" {...ink} strokeWidth={2} /> :
            pose === "sad" ? <path d="M56 70q4-3 8 0" {...ink} strokeWidth={2} /> :
            <path d="M56 67q4 3 4 0q0 3 4 0" {...ink} strokeWidth={2} />}
        </g>
        <Gear level={lv} />
      </g>
      {/* Den: the mound stays put while the head peeks out of it */}
      {lv === 0 && <g className="m-den">
        <path d="M6 111c4-24 24-39 54-39s50 15 54 39z" {...ink} fill={BROWN} />
        <path d="M22 88l2-6 2 6M92 84l2-6 2 6M98 90l2-5 2 5" {...ink} strokeWidth={1.8} />
        <circle cx="40" cy="98" r="2.2" fill="currentColor" opacity=".25" /><circle cx="80" cy="102" r="1.8" fill="currentColor" opacity=".25" />
      </g>}
    </g>
    <Props pose={pose} />
  </svg>;
}

/** What Kit has earned so far. */
function Gear({ level }: { level: number }) {
  return <>
    {/* Explorer: a highlighter-yellow neckerchief */}
    {level >= 2 && <path className="m-kerchief" d="M43 71q17 9 34 0l-17 16z" {...ink} strokeWidth={2} fill="var(--hl)" />}
    {/* Scout: round reading glasses */}
    {level >= 3 && <g className="m-glasses">
      <circle cx="50" cy="49" r="7.5" {...ink} strokeWidth={2} fill="rgb(59 166 241 / .14)" />
      <circle cx="70" cy="49" r="7.5" {...ink} strokeWidth={2} fill="rgb(59 166 241 / .14)" />
      <path d="M57.5 48q2.5-2 5 0" {...ink} strokeWidth={2} />
    </g>}
    {/* Analyst: a satchel for the evidence */}
    {level >= 4 && <g className="m-satchel">
      <path d="M45 80l29 21" stroke="#7a4a24" strokeWidth="3" strokeLinecap="round" />
      <rect x="68" y="94" width="15" height="11" rx="3" {...ink} strokeWidth={2} fill={BROWN} />
      <path d="M68 98h15" {...ink} strokeWidth={1.6} />
    </g>}
    {/* Pilot: leather flight cap with goggles pushed up */}
    {level >= 5 && <g className="m-cap">
      <path d="M32 42q2-17 28-17t28 17q-28-7-56 0z" {...ink} strokeWidth={2.2} fill={BROWN} />
      <path d="M35 36q25-7 50 0" {...ink} strokeWidth={2} />
      <circle cx="49" cy="34" r="5.5" {...ink} strokeWidth={2} fill="rgb(59 166 241 / .5)" />
      <circle cx="71" cy="34" r="5.5" {...ink} strokeWidth={2} fill="rgb(59 166 241 / .5)" />
    </g>}
    {/* Captain: a gold star on the cap */}
    {level >= 6 && <path className="m-star" d="M60 20l2.2 4.5 5 .7-3.6 3.5.8 5-4.4-2.4-4.4 2.4.8-5-3.6-3.5 5-.7z" {...ink} strokeWidth={1.5} fill="var(--hl)" />}
  </>;
}

function Arms({ pose }: { pose: MascotPose | Mood }) {
  const left = <path d="M40 84q-6 8-4 16" {...ink} />;
  const right = <path d="M80 84q6 8 4 16" {...ink} />;
  const paw = (x: number, y: number) => <circle cx={x} cy={y} r="3.6" {...white} strokeWidth={2} />;
  switch (pose) {
    case "think": return <>{left}<path d="M80 86q-4-8-12-11" {...ink} />{paw(67, 74)}</>;
    case "search": return <>{left}<g className="m-sweep">
      <path d="M80 86q10-2 14-10" {...ink} />
      <path d="M94 75l5-6" {...ink} strokeWidth={3.5} />
      <circle cx="106" cy="62" r="8" {...ink} fill="rgb(59 166 241 / .22)" />
      <path d="M102.5 58.5q2-2 5-1" {...ink} strokeWidth={1.6} opacity=".7" />
    </g></>;
    case "plan": return <>{left}<path d="M80 82q10-8 11-20" {...ink} />{paw(91, 61)}</>;
    case "celebrate": case "happy": return <g className="m-cheer"><path d="M40 82q-12-6-13-20" {...ink} />{paw(27, 61)}<path d="M80 82q12-6 13-20" {...ink} />{paw(93, 61)}</g>;
    case "oops": return <><path d="M40 82q-8-8-6-18" {...ink} />{paw(34, 63)}<path d="M80 82q8-8 6-18" {...ink} />{paw(86, 63)}</>;
    case "sad": return <><path d="M40 88q-3 7-1 13" {...ink} /><path d="M80 88q3 7 1 13" {...ink} /></>;
    default: return <>{left}{right}</>;
  }
}

function Props({ pose }: { pose: MascotPose | Mood }) {
  switch (pose) {
    case "think": return <g className="m-thought">
      <circle cx="92" cy="40" r="2.2" {...white} strokeWidth={1.8} />
      <circle cx="99" cy="31" r="3.4" {...white} strokeWidth={1.8} />
      <circle cx="108" cy="16" r="10" {...white} strokeWidth={2} />
      <g className="m-dots" fill="currentColor"><circle cx="103.5" cy="16" r="1.6" /><circle cx="108" cy="16" r="1.6" /><circle cx="112.5" cy="16" r="1.6" /></g>
    </g>;
    case "plan": return <g className="m-plane">
      <path d="M116 36 96 44l8 3.4z" {...ink} strokeWidth={1.8} fill="var(--mascot-fill)" />
      <path d="M116 36 104.3 47.4 107.6 56z" {...ink} strokeWidth={1.8} fill="var(--hl)" />
    </g>;
    case "sleep": return <g className="m-zzz" fill="currentColor" fontFamily="var(--font-display), system-ui, sans-serif" fontWeight="600">
      <text x="96" y="44" fontSize="11">z</text><text x="103" y="32" fontSize="14">z</text><text x="108" y="17" fontSize="17">Z</text>
    </g>;
    case "oops": return <path className="m-sweat" d="M94 40q4 6 0 9q-4-3 0-9z" fill="#3ba6f1" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />;
    case "sad": return <path className="m-tear" d="M47 55q3 5 0 7q-3-2 0-7z" fill="#3ba6f1" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />;
    case "happy": return <g className="m-confetti">
      <path d="M12 30l3-6 3 6-3 6z" fill="var(--hl)" stroke="currentColor" strokeWidth="1.3" />
      <path d="M104 22l3-6 3 6-3 6z" fill="#3ba6f1" stroke="currentColor" strokeWidth="1.3" />
    </g>;
    case "celebrate": return <g className="m-confetti">
      <rect x="12" y="22" width="5" height="9" rx="1.5" fill="var(--hl)" stroke="currentColor" strokeWidth="1.4" />
      <rect x="104" y="14" width="5" height="9" rx="1.5" fill="#3ba6f1" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="24" cy="8" r="3" fill="#f07c8a" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="96" cy="5" r="2.6" fill="var(--hl)" stroke="currentColor" strokeWidth="1.4" />
      <path d="M4 46l4-3 3 4" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M110 44l4-4 3 4" stroke="#3ba6f1" strokeWidth="2" fill="none" strokeLinecap="round" />
    </g>;
    default: return null;
  }
}
