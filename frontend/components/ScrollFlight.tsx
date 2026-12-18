"use client";
import { useEffect, useRef } from "react";

/** The landing page's scroll story: the logo's paper plane glides down the page as you scroll, leaving a
 *  contrail. Each section marked data-flight is revealed as the plane reaches it, and at the bottom it
 *  touches down on the runway (data-flight-land), revealing the developer's contact card.
 *  The route runs down the page margins and crosses over in the gaps between sections. */
const LIGHT = 22;   // spacing of the runway edge lights
const AHEAD = 140, BEHIND = 46;   // how far ahead of / behind the plane the runway lights are on

export default function ScrollFlight() {
  const plane = useRef<HTMLDivElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = plane.current, line = trail.current, box = svg.current;
    const root = el?.closest<HTMLElement>(".marketing");
    if (!el || !line || !box || !root || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    root.classList.add("flight-on");
    const gates = () => [...root.querySelectorAll<HTMLElement>("[data-flight]")];
    const landing = () => root.querySelector<HTMLElement>("[data-flight-land]");
    gates().forEach(g => g.classList.add("fl-wait"));
    landing()?.classList.add("fl-wait");

    // Route samples: y only ever increases along the route, so the plane is placed by height.
    let samples: { len: number; x: number; y: number }[] = [];
    let total = 0, touchdown = 0, rollout = 0, approach = 0, gateTops: number[] = [];
    let runway: HTMLElement | null = null;
    let current = -1, target = 0, heading = 0, turn = 0, frame = 0, dir = 1, wasLanded = true;
    let lamps: { el: HTMLElement; x: number; on: boolean }[] = [], runwayY = 0, rollDir = 1;

    const build = () => {
      const rr = root.getBoundingClientRect(), W = root.clientWidth;
      const top = (n: Element) => n.getBoundingClientRect().top - rr.top;
      const wrap = root.querySelector<HTMLElement>(".landing-wrap")?.clientWidth ?? W;
      const margin = Math.max(18, (W - wrap) / 4);
      const L = margin, R = W - margin;
      // Long sweeping S-curves: from the hero, swing across to the opposite margin above each section in turn.
      const hero = root.querySelector(".launch-hero");
      const sections = gates();
      gateTops = sections.map(top);
      let side = R, y = hero ? top(hero) + hero.getBoundingClientRect().height - 70 : 120;
      let d = `M${side} ${y}`;
      gateTops.forEach((gy, i) => {
        const to = i % 2 ? R : L, toY = gy - 26, dy = toY - y;
        d += ` C${side} ${y + dy * 0.55} ${to} ${toY - dy * 0.55} ${to} ${toY}`;
        side = to; y = toY;
      });
      const strip = landing()?.querySelector<HTMLElement>(".runway-strip");
      line.setAttribute("d", d);
      approach = line.getTotalLength();   // where the final approach begins
      if (strip) {
        // A long, shallow approach that flattens out onto the near end of the runway, then a roll to the far end.
        const sr = strip.getBoundingClientRect(), ry = sr.top - rr.top + sr.height / 2;
        const left = side === L, sl = sr.left - rr.left, sR = sr.right - rr.left;
        const x0 = left ? sl + 40 : sR - 40, x1 = left ? sR - 44 : sl + 44;
        d += ` C${side} ${y + (ry - y) * 0.55} ${side} ${ry} ${x0} ${ry} L${x1} ${ry}`;   // curve down the margin and level out onto the runway
        rollout = Math.abs(x1 - x0);
        strip.dataset.from = left ? "left" : "right";
        runway = strip;
        // Edge lights: one element per light, so each can glow on its own as the plane nears it.
        const rows = strip.querySelector<HTMLElement>(".runway-lights");
        if (rows) {
          const n = Math.max(1, Math.floor((sr.width - 28) / LIGHT));
          rows.replaceChildren();
          lamps = [];
          for (const edge of ["top", "bottom"]) for (let i = 0; i < n; i++) {
            const lamp = document.createElement("i");
            const at = 14 + LIGHT / 2 + i * LIGHT;
            lamp.style.left = `${at}px`; lamp.className = edge;
            rows.appendChild(lamp);
            lamps.push({ el: lamp, x: sl + at, on: false });
          }
        }
        runwayY = ry; rollDir = left ? 1 : -1;
      }
      box.setAttribute("viewBox", `0 0 ${W} ${root.scrollHeight}`);
      box.style.height = `${root.scrollHeight}px`;
      line.setAttribute("d", d);
      total = line.getTotalLength();
      samples = Array.from({ length: 601 }, (_, i) => { const len = total * i / 600, p = line.getPointAtLength(len); return { len, x: p.x, y: p.y }; });
      touchdown = total - rollout;
      line.style.strokeDasharray = `${total}`;
      aim();
      if (current < 0) { current = target; heading = pointAt(current).angle; wasLanded = current >= touchdown - 2; }
      draw();
      if (!frame && Math.abs(turn) > 0.3) frame = requestAnimationFrame(tick);
    };

    // Where the plane should be: two-thirds down the screen while cruising. Over the last part of the page
    // the target blends smoothly into the landing (approach, touchdown, roll-out), reaching the far end of
    // the runway exactly when the page can scroll no further.
    const aim = () => {
      const rr = root.getBoundingClientRect(), max = document.documentElement.scrollHeight - innerHeight;
      const q = Math.min(1, Math.max(0, 1 - (max - scrollY) / (innerHeight * 0.8)));
      const want = -rr.top + innerHeight * (0.66 + 0.3 * q);
      let lo = 0, hi = samples.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (samples[mid].y < want) lo = mid + 1; else hi = mid; }
      const cruise = Math.min(samples[lo]?.len ?? 0, approach);
      const f = Math.min(1, Math.max(0, 1 - (max - scrollY) / (innerHeight * 0.55)));
      const blend = f * f * (3 - 2 * f);
      target = max <= 0 ? total : cruise + (total - cruise) * blend;
    };

    const pointAt = (len: number) => {
      const i = Math.min(samples.length - 2, Math.floor(len / total * 600)), a = samples[i], b = samples[i + 1];
      const t = Math.min(1, Math.max(0, (len - a.len) / (b.len - a.len || 1)));
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI };
    };

    const draw = () => {
      if (!samples.length) return;
      const p = pointAt(current), landed = current >= touchdown - 2;
      // Heading follows the direction of travel. Parked at the far end of the runway, the plane turns
      // around to face back the way it came, so scrolling up again reads as a take-off.
      if (target > current + 1) dir = 1; else if (target < current - 1) dir = -1;
      else if (current >= total - 1) dir = -1;
      const want = p.angle + (dir < 0 ? 180 : 0);
      turn = (((want - heading) % 360) + 540) % 360 - 180;
      heading += turn * (landed ? 0.08 : 0.2);
      // Descending on approach the plane shrinks a little, as if dropping toward the ground.
      const down = Math.min(1, Math.max(0, (current - approach) / Math.max(1, touchdown - approach)));
      el.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${heading}deg) scale(${1 - 0.18 * down})`;
      el.classList.toggle("landed", landed);
      if (landed && !wasLanded && dir > 0 && samples.length) puff(p.x, p.y);
      wasLanded = landed;
      line.style.strokeDashoffset = `${total - current}`;
      gates().forEach((g, i) => { if (p.y >= gateTops[i] - 30) g.classList.add("fl-in", "in-view"); });
      if (landed) landing()?.classList.add("fl-in");
      // Runway lights glow only around the plane: a short way behind it and further ahead, in its direction
      // of travel, once it is low over the runway.
      const near = Math.abs(p.y - runwayY) < 120, way = rollDir * (dir < 0 ? -1 : 1);
      for (const lamp of lamps) {
        const ahead = (lamp.x - p.x) * way;
        const on = near && ahead > -BEHIND && ahead < AHEAD;
        if (on !== lamp.on) { lamp.on = on; lamp.el.classList.toggle("on", on); }
      }
    };

    // Touchdown: a puff of runway dust and a few sparks where the wheels meet the ground.
    const puff = (x: number, y: number) => {
      const fx = document.createElement("div");
      fx.className = "touchdown-fx";
      fx.style.transform = `translate(${x}px, ${y}px)`;
      const back = -rollDir;   // dust is kicked out behind the plane
      for (let i = 0; i < 7; i++) {
        const d = document.createElement("i");
        d.className = "dust";
        d.style.setProperty("--dx", `${back * (18 + i * 9)}px`);
        d.style.setProperty("--dy", `${-6 - (i % 3) * 7}px`);
        d.style.setProperty("--s", `${0.7 + (i % 4) * 0.25}`);
        d.style.animationDelay = `${i * 25}ms`;
        fx.appendChild(d);
      }
      for (let i = 0; i < 6; i++) {
        const k = document.createElement("b");
        k.className = "spark";
        const a = (-150 + i * 24) * Math.PI / 180, r = 26 + (i % 3) * 10;
        k.style.setProperty("--dx", `${Math.cos(a) * r * back * -1}px`);
        k.style.setProperty("--dy", `${Math.sin(a) * r}px`);
        k.style.animationDelay = `${40 + i * 30}ms`;
        fx.appendChild(k);
      }
      el.parentElement?.appendChild(fx);
      setTimeout(() => fx.remove(), 1400);
    };

    const tick = () => {
      current += (target - current) * 0.1;
      if (Math.abs(target - current) < 0.5) current = target;
      draw();
      frame = current === target && Math.abs(turn) < 0.3 ? 0 : requestAnimationFrame(tick);
    };
    const onScroll = () => { aim(); if (!frame) frame = requestAnimationFrame(tick); };

    build();
    const ro = new ResizeObserver(() => build());
    ro.observe(root);
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", build);
    return () => {
      cancelAnimationFrame(frame); ro.disconnect();
      removeEventListener("scroll", onScroll); removeEventListener("resize", build);
      root.classList.remove("flight-on");
    };
  }, []);

  return <div className="flight-layer" aria-hidden="true">
    <svg ref={svg} className="flight-route" preserveAspectRatio="none">
      <path ref={trail} className="route-trail" />
    </svg>
    <div ref={plane} className="flight-plane">
      <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="#1c1917" strokeWidth=".9" strokeLinejoin="round">
        <path d="M22 2 2 10.2l8.3 3.5z" fill="#f4f5fb" /><path d="M22 2 10.3 13.7 13.8 22z" fill="#e4f222" />
        <path d="m10.3 13.7 1.4 3.4 2.1-2.4z" fill="#9aa50c" />
      </svg>
    </div>
  </div>;
}
