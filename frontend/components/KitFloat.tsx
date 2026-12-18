"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Mascot from "./Mascot";
import { kitBusy, kitLevel, kitMaxLevel, kitSay, kitWork, useKit } from "@/lib/kit";

const IDLE_MS = 90_000;
const TYPING_MS = 1500;
const DODGE_PX = 120;

/** Kit hovers in the corner and watches what you do: its eyes follow the pointer, the text you type,
 *  where you click and which way you scroll. It floats out of the way when the pointer comes close,
 *  never takes clicks, and rises above the sticky action bar so it never covers a button. */
export default function KitFloat() {
  const kit = useKit();
  const path = usePathname();
  const anchor = useRef<HTMLDivElement>(null);
  const hover = useRef<HTMLDivElement>(null);
  const [burst, setBurst] = useState(0);

  // Outside a project, Kit is as grown as your furthest project; on the brief page it is back in its den.
  useEffect(() => {
    if (path === "/new") { kitWork(null); kitLevel(0); }
    else if (!path.startsWith("/projects/")) { kitWork(null); kitLevel(kitMaxLevel()); }
  }, [path]);

  useEffect(() => { if (kit.levelUp) setBurst(b => b + 1); }, [kit.levelUp]);

  // Nod off when nothing happens for a while; wake up on the next move.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>, asleep = false;
    const doze = () => { if (kitBusy()) { timer = setTimeout(doze, IDLE_MS); return; } asleep = true; kitSay("sleep", 24 * 3600_000); };
    const wake = () => {
      clearTimeout(timer);
      if (asleep) { asleep = false; kitSay("oops", 900); }   // a startled blink
      timer = setTimeout(doze, IDLE_MS);
    };
    const events = ["pointerdown", "keydown", "scroll", "pointermove"] as const;
    events.forEach(e => window.addEventListener(e, wake, { passive: true }));
    wake();
    return () => { clearTimeout(timer); events.forEach(e => window.removeEventListener(e, wake)); };
  }, []);

  // Where Kit looks. Priority: the caret while you type, then a recent scroll, then the pointer.
  useEffect(() => {
    const home = anchor.current, el = hover.current;
    if (!home || !el) return;
    let pointer: { x: number; y: number } | null = null, glance: { x: number; y: number } | null = null;
    let field: HTMLInputElement | HTMLTextAreaElement | null = null;
    let typedAt = 0, glanceUntil = 0, frame = 0, nodTimer: ReturnType<typeof setTimeout> | undefined;

    const centre = () => { const r = home.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.45 }; };
    /** A rough caret position: good enough for eyes, no layout measuring of text. */
    const caret = (f: HTMLInputElement | HTMLTextAreaElement) => {
      const r = f.getBoundingClientRect();
      let before = f.value;
      try { before = f.value.slice(0, f.selectionStart ?? f.value.length); } catch { /* number inputs have no selection */ }
      const lines = before.split("\n"), col = lines[lines.length - 1].length;
      const perLine = Math.max(10, Math.floor((r.width - 24) / 7.4));
      const row = f instanceof HTMLTextAreaElement ? lines.length - 1 + Math.floor(col / perLine) : 0;
      return { x: r.left + 12 + Math.min(r.width - 24, (col % perLine) * 7.4), y: Math.min(r.bottom - 10, r.top + 16 + row * 21 - (f.scrollTop || 0)) };
    };
    const look = () => {
      frame = 0;
      const now = Date.now();
      const target = field && document.activeElement === field && now - typedAt < TYPING_MS ? caret(field)
        : glance && now < glanceUntil ? glance : pointer;
      const c = centre();
      if (target) {
        const dx = target.x - c.x, dy = target.y - c.y, d = Math.hypot(dx, dy) || 1, reach = Math.min(1, d / 140);
        el.style.setProperty("--look-x", `${((dx / d) * 3.4 * reach).toFixed(2)}px`);
        el.style.setProperty("--look-y", `${((dy / d) * 2.8 * reach).toFixed(2)}px`);
        el.style.setProperty("--tilt", `${Math.max(-9, Math.min(9, dx / 70)).toFixed(1)}deg`);
      } else {
        el.style.setProperty("--look-x", "0px"); el.style.setProperty("--look-y", "0px"); el.style.setProperty("--tilt", "0deg");
      }
      el.dataset.dodge = String(!!pointer && Math.hypot(pointer.x - c.x, pointer.y - c.y) < DODGE_PX);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(look); };

    const onMove = (e: PointerEvent) => { pointer = { x: e.clientX, y: e.clientY }; schedule(); };
    const onLeave = () => { pointer = null; schedule(); };
    const onDown = (e: PointerEvent) => { glance = { x: e.clientX, y: e.clientY }; glanceUntil = Date.now() + 700; schedule(); };
    const onInput = (e: Event) => {
      const t = e.target;
      if (!(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) || t.type === "range" || t.type === "checkbox" || t.type === "radio") return;
      field = t; typedAt = Date.now(); schedule();
      el.dataset.typing = "true"; clearTimeout(nodTimer); nodTimer = setTimeout(() => { delete el.dataset.typing; schedule(); }, 260);
      setTimeout(schedule, TYPING_MS + 20);   // look back at the pointer once typing pauses
    };
    let lastY = window.scrollY;
    const onScroll = () => {
      const c = centre(), down = window.scrollY > lastY; lastY = window.scrollY;
      glance = { x: c.x - 60, y: down ? c.y + 400 : c.y - 400 }; glanceUntil = Date.now() + 500; schedule();
      setTimeout(schedule, 520);
    };
    // Rise above the sticky action bar (and anything else pinned to the bottom) when it is on screen.
    const lift = () => {
      const bar = document.querySelector<HTMLElement>(".action-bar");
      const r = bar?.getBoundingClientRect();
      // Only when the bar actually reaches into Kit's corner (it is sticky at the bottom, not just somewhere on the page).
      const corner = window.innerHeight - 18 - 72;
      const over = r && r.height > 0 && r.bottom > corner && r.top < window.innerHeight && r.right > window.innerWidth - 100
        ? Math.max(0, window.innerHeight - r.top + 10 - 18) : 0;
      home.style.setProperty("--kit-lift", `${Math.round(over)}px`);
    };
    const lifter = setInterval(lift, 400); lift();

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    document.addEventListener("input", onInput, true);
    document.addEventListener("selectionchange", schedule);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame); clearInterval(lifter); clearTimeout(nodTimer);
      window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("input", onInput, true); document.removeEventListener("selectionchange", schedule);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return <div className="kit-float no-print" ref={anchor} aria-hidden="true">
    <div className="kit-hover" ref={hover}>
      {burst > 0 && <span className="kit-burst" key={burst}>{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ ["--a" as string]: `${i * 36}deg` }} />)}</span>}
      <Mascot pose={kit.mood} size={72} key={`${kit.mood}-${kit.level}`} />
    </div>
  </div>;
}
