"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Site-wide motion that needs a little JavaScript. It never adds or removes elements (React owns the DOM);
 *  it only sets classes and CSS variables:
 *  - page entrance on every navigation,
 *  - scroll reveal for panels and sections below the fold (content already on screen is never hidden),
 *  - count-up for headline numbers when they first come into view,
 *  - a sliding highlight behind the active tab of every tab group.
 *  With reduced motion it does nothing. */
// Landing-page sections are revealed by the plane in ScrollFlight instead.
const REVEAL = ".workspace .panel, .workspace .metric-row, .workspace .research-tabs, .projects-page .project-card, .journey-band";
const COUNT = ".metric b, .project-stat b, .stat-value, .studio-summary strong, .market-level strong";
const TABS = ".research-tabs, .segmented, .batch-tabs, .login-tabs";
const ACTIVE = '[aria-current="page"], [aria-pressed="true"], [aria-selected="true"]';

export default function MotionLayer() {
  const path = usePathname();

  // Replay the page entrance on navigation.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const main = document.getElementById("main");
    if (!main) return;
    main.classList.remove("page-enter"); void main.offsetWidth; main.classList.add("page-enter");
  }, [path]);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    root.classList.add("motion-ok");

    // ---- Scroll reveal ----
    const seen = new WeakSet<Element>();
    const reveal = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.remove("pre-reveal"); e.target.classList.add("in-view");
      reveal.unobserve(e.target);
    }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    const watchReveal = (el: Element) => {
      if (seen.has(el)) return; seen.add(el);
      if (el.getBoundingClientRect().top < innerHeight * 0.95) return;   // already visible: leave it alone
      el.classList.add("pre-reveal"); reveal.observe(el);
    };

    // ---- Count-up: animates each number in place, and stops if React changes the text meanwhile ----
    const counted = new WeakSet<Element>();
    const count = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      count.unobserve(e.target);
      const walker = document.createTreeWalker(e.target, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      while (walker.nextNode()) nodes.push(walker.currentNode as Text);
      nodes.forEach(node => {
        const original = node.nodeValue ?? "";
        const m = original.match(/^(\D*?)(\d[\d,]*(?:\.\d+)?)([\s\S]*)$/);
        if (!m) return;
        const target = Number(m[2].replace(/,/g, "")), decimals = (m[2].split(".")[1] ?? "").length, commas = m[2].includes(",");
        if (!Number.isFinite(target) || target === 0) return;
        const fmt = (n: number) => commas ? n.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : n.toFixed(decimals);
        const start = performance.now(), ms = Math.min(1100, 500 + target * 25);
        let written = m[1] + fmt(0) + m[3];
        node.nodeValue = written;
        const step = (t: number) => {
          if (node.nodeValue !== written) return;   // React re-rendered: its value wins
          const p = Math.min(1, (t - start) / ms), eased = 1 - Math.pow(1 - p, 3);
          written = p < 1 ? m[1] + fmt(decimals ? target * eased : Math.round(target * eased)) + m[3] : original;
          node.nodeValue = written;
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }), { threshold: 0.4 });
    const watchCount = (el: Element) => { if (counted.has(el)) return; counted.add(el); count.observe(el); };

    // ---- Sliding tab highlight: the group's ::before is moved under the active tab ----
    const groups = new Set<HTMLElement>();
    const place = (g: HTMLElement) => {
      const a = g.querySelector<HTMLElement>(ACTIVE);
      if (!a || !a.offsetWidth) { g.style.setProperty("--ind-o", "0"); return; }
      g.style.setProperty("--ind-x", `${a.offsetLeft}px`); g.style.setProperty("--ind-y", `${a.offsetTop}px`);
      g.style.setProperty("--ind-w", `${a.offsetWidth}px`); g.style.setProperty("--ind-h", `${a.offsetHeight}px`);
      g.style.setProperty("--ind-o", "1");
      requestAnimationFrame(() => g.classList.add("ind-ready"));   // no slide-in from 0 on first paint
    };
    const resize = new ResizeObserver(entries => entries.forEach(e => place(e.target as HTMLElement)));
    const watchTabs = (g: HTMLElement) => { if (groups.has(g)) return; groups.add(g); g.classList.add("has-ind"); place(g); resize.observe(g); };

    const scan = () => {
      document.querySelectorAll(REVEAL).forEach(watchReveal);
      document.querySelectorAll(COUNT).forEach(watchCount);
      document.querySelectorAll<HTMLElement>(TABS).forEach(watchTabs);
      groups.forEach(g => { if (!g.isConnected) { groups.delete(g); resize.unobserve(g); } else place(g); });
    };
    let queued = 0;
    const mutations = new MutationObserver(() => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; scan(); }); });
    mutations.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-current", "aria-pressed", "aria-selected"] });
    scan();
    return () => { mutations.disconnect(); reveal.disconnect(); count.disconnect(); resize.disconnect(); cancelAnimationFrame(queued); root.classList.remove("motion-ok"); };
  }, []);

  return null;
}
