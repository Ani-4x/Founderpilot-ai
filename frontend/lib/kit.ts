/** Kit's shared state: how grown it is (follows the project's workflow step) and how it feels right now.
 *  Anything in the app can make Kit react with kitSay(mood); every <Mascot> on screen reads the same level.
 *  Kit has no lines of its own yet: reactions are poses only. */
import { useSyncExternalStore } from "react";
import type { MascotPose } from "@/components/Mascot";

export type Mood = MascotPose;
export type KitState = { level: number; mood: Mood; work: Mood | null; levelUp: number; tick: number };

/** One name per growth stage. Level = workflow step: 0 brief draft (in the den) … 6 blueprint ready. */
export const LEVELS = ["Den", "Cub", "Explorer", "Scout", "Analyst", "Pilot", "Captain"] as const;

let state: KitState = { level: 2, mood: "wave", work: null, levelUp: 0, tick: 0 };
const listeners = new Set<() => void>();
let clearTimer: ReturnType<typeof setTimeout> | undefined;

function set(patch: Partial<KitState>) { state = { ...state, ...patch, tick: state.tick + 1 }; listeners.forEach(l => l()); }
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* Kit just forgets */ } };

/** The level of the furthest project seen on this device (used outside a project). */
export function kitMaxLevel() { const max = Number(read("fp-kit-max") ?? 2); return Number.isFinite(max) ? max : 2; }

/** A short reaction: Kit takes a pose for a moment, then goes back to what it was doing. */
export function kitSay(mood: Mood, ms = 2600) {
  clearTimeout(clearTimer);
  set({ mood });
  clearTimer = setTimeout(() => set({ mood: state.work ?? "wave" }), ms);
}

/** What Kit does while an agent runs (think, search, plan), or null when nothing is running. */
export function kitWork(work: Mood | null) {
  if (work === state.work) return;
  set({ work, mood: work ?? "wave" });
}

/** True while an agent is working, so Kit stays awake for it. */
export const kitBusy = () => state.work !== null;

/** Set Kit's growth. With a project id, growing past the level last seen for that project celebrates once. */
export function kitLevel(level: number, projectId?: number) {
  if (projectId === undefined) { if (level !== state.level) set({ level }); return; }
  const key = `fp-kit-lv-${projectId}`, seen = read(key);
  const grew = seen !== null ? level > Number(seen) : level === 1;   // a brand-new project celebrates; old ones are adopted quietly
  write(key, String(level));
  if (level > kitMaxLevel()) write("fp-kit-max", String(level));
  if (grew) { set({ level, levelUp: state.levelUp + 1 }); kitSay("celebrate", 3600); }
  else if (level !== state.level) set({ level });
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const server: KitState = { ...state };
export function useKit(): KitState { return useSyncExternalStore(subscribe, () => state, () => server); }
