/** Theme switch as a take-off: the toggle button turns into a runway, the logo's paper plane taxis down it,
 *  lifts off and glides across the screen, and the new theme spreads out from the runway in its wake. */

const TAXI = 600, FLIGHT = 1250;
const FLIGHT_EASING = "cubic-bezier(.35, .45, .45, 1)";   // leaves the runway at speed, eases off-screen
const NOSE_X = 152, NOSE_Y = 28;   // where the plane's nose sits inside the .theme-plane box (see globals.css)
const ON_GROUND = 0.42, CRUISE = 1;   // plane scale while taxiing / by the end of the climb
const SAMPLES = 18;

type Doc = Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } };
type Point = { offset: number; x: number; y: number; angle: number; scale: number };
let flying = false;
export const themeFlightBusy = () => flying;

function makePlane() {
  const el = document.createElement("div");
  el.className = "theme-plane taxiing";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<i></i><svg viewBox="0 0 24 24" width="46" height="46" fill="none" stroke="#1c1917" stroke-width=".9" stroke-linejoin="round">
    <path d="M22 2 2 10.2l8.3 3.5z" fill="#f4f5fb"/><path d="M22 2 10.3 13.7 13.8 22z" fill="#e4f222"/>
    <path d="m10.3 13.7 1.4 3.4 2.1-2.4z" fill="#9aa50c"/></svg>`;
  return el;
}

const frame = (p: Omit<Point, "offset"> & { offset?: number }) => ({
  ...(p.offset !== undefined && { offset: p.offset }),
  transform: `translate(${p.x - NOSE_X}px, ${p.y - NOSE_Y}px) rotate(${p.angle}deg) scale(${p.scale})`,
});

/** From the end of the runway: a shallow climb at first, then up and off the top-right of the screen. */
function flightPath(from: { x: number; y: number }): Point[] {
  const W = innerWidth, H = innerHeight;
  const p1 = { x: from.x + (W - from.x) * 0.45, y: from.y - 20 }, p2 = { x: W + 90, y: H * 0.12 };
  const at = (t: number) => ({
    x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * p1.x + t * t * p2.x,
    y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * p1.y + t * t * p2.y,
  });
  return Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const t = i / SAMPLES, p = at(t), q = at(Math.min(1, t + 0.01)), b = at(Math.max(0, t - 0.01));
    const climb = Math.atan2(q.y - b.y, q.x - b.x) * 180 / Math.PI;
    return { offset: t, x: p.x, y: p.y, angle: climb * Math.min(1, t * 4),   // nose comes up just after lift-off
      scale: ON_GROUND + (CRUISE - ON_GROUND) * Math.min(1, t * 1.6) };
  });
}

export function flyThemeSwitch(button: HTMLElement, apply: () => void) {
  if (flying) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { apply(); return; }
  flying = true;
  const r = button.getBoundingClientRect(), y = r.top + r.height / 2;
  const start = { x: r.left + 16, y, angle: 0, scale: ON_GROUND };
  const liftOff = { x: r.right + 4, y, angle: 0, scale: ON_GROUND };
  const plane = makePlane();
  document.body.appendChild(plane);
  button.classList.add("runway");
  const land = () => { plane.remove(); button.classList.remove("runway"); flying = false; };

  // Taxi: the plane rolls down the button, speeding up.
  const taxi = plane.animate([frame(start), frame(liftOff)], { duration: TAXI, easing: "cubic-bezier(.55, 0, .9, .6)", fill: "forwards" });
  taxi.finished.then(() => takeOff(plane, taxi, liftOff, { x: r.left + r.width / 2, y }, apply, land), () => { apply(); land(); });
}

function takeOff(plane: HTMLElement, taxi: Animation, from: { x: number; y: number }, origin: { x: number; y: number },
  apply: () => void, land: () => void) {
  const path = flightPath(from);
  const doc = document as Doc;
  plane.classList.remove("taxiing");   // the contrail appears once airborne

  if (!doc.startViewTransition) {
    // No view transitions: the plane still flies, and the theme flips as it crosses mid-screen.
    plane.animate(path.map(frame), { duration: FLIGHT, easing: FLIGHT_EASING, fill: "forwards" }).finished.then(land, land);
    setTimeout(apply, FLIGHT * 0.4);
    return;
  }

  const t = doc.startViewTransition(() => {
    apply();
    // Snapshots are rasterised at the element's own scale, so the new one is taken full size (the group's
    // animation scales it back down) or it would blur as the plane grows during the climb. The live element
    // is parked off-screen: the group animation places the snapshot, and when the transition ends the real
    // element must not flash beside the button before it is removed.
    taxi.cancel();
    plane.style.transform = "translate(-2000px, -2000px) scale(1)";
  });
  t.ready.then(() => {
    const root = document.documentElement, W = innerWidth, H = innerHeight;
    const timing = { duration: FLIGHT, easing: FLIGHT_EASING };
    root.animate(path.map(frame), { ...timing, pseudoElement: "::view-transition-group(theme-plane)" });
    // The new theme spreads out from the runway, its edge just behind the plane's tail.
    const cover = Math.hypot(Math.max(origin.x, W - origin.x), Math.max(origin.y, H - origin.y));
    root.animate(path.map((p, i) => {
      const reach = Math.max(0, Math.hypot(p.x - origin.x, p.y - origin.y) - 34 * p.scale);
      return { offset: p.offset, clipPath: `circle(${i === path.length - 1 ? Math.max(reach, cover) : reach}px at ${origin.x}px ${origin.y}px)` };
    }), { ...timing, pseudoElement: "::view-transition-new(root)" });
  }).catch(() => undefined);
  t.finished.then(land, land);
}
