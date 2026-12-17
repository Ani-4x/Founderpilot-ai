import type { Project, Idea, Research, ValidationView, BlueprintData, BudgetAssumptions, Check, ChatView, Dives, DiveSection } from "@/types";

export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function explain(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((e: { loc?: (string | number)[]; msg?: string }) => `${(e.loc ?? []).slice(1).join(".")}: ${e.msg}`).join("; ");
  if (detail && typeof detail === "object") {
    const d = detail as { detail?: string; error?: string; message?: string };
    if (d.message) return d.message;
    return d.detail ? `${d.error ?? "error"}: ${d.detail}` : d.error ?? JSON.stringify(detail);
  }
  return "Unknown error";
}

// ---------- Access password (hosted deployments) ----------
const KEY = "founder-access-key";
export const ACCESS_EVENT = "founder-access-required";
export function getAccessKey(): string {
  try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; }
}
export function setAccessKey(value: string | null) {
  try { if (value) localStorage.setItem(KEY, value); else localStorage.removeItem(KEY); } catch { /* private mode: asked again next visit */ }
}

// ---------- Account session (email + password login) ----------
const SESSION = "founder-session";
export const LOGIN_EVENT = "founder-login-required";
export type Account = { id: number; email: string };
export function getSessionToken(): string {
  try { return localStorage.getItem(SESSION) ?? ""; } catch { return ""; }
}
export function setSessionToken(value: string | null) {
  try { if (value) localStorage.setItem(SESSION, value); else localStorage.removeItem(SESSION); } catch { /* private mode: log in again next visit */ }
}

const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(API);

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  const key = typeof window === "undefined" ? "" : getAccessKey();
  const session = typeof window === "undefined" ? "" : getSessionToken();
  try {
    res = await fetch(API + path, { ...init, cache: "no-store", headers: { "Content-Type": "application/json",
      ...(key ? { "X-Access-Key": key } : {}), ...(session ? { Authorization: `Bearer ${session}` } : {}) } });
  } catch {
    throw new ApiError(0, local
      ? `Cannot reach the backend at ${API}. Is uvicorn running?`
      : "Cannot reach the server. On free hosting it sleeps when idle and takes about a minute to wake up; please try again shortly.");
  }
  if (res.status === 401) {
    let error = "";
    try { error = (await res.json())?.detail?.error ?? ""; } catch { /* no body */ }
    if (error === "login_required") {
      if (typeof window !== "undefined") window.dispatchEvent(new Event(LOGIN_EVENT));
      throw new ApiError(401, "Please log in to continue.");
    }
    if (typeof window !== "undefined") window.dispatchEvent(new Event(ACCESS_EVENT));
    throw new ApiError(401, "This workspace is password protected. Enter the access password to continue.");
  }
  if (!res.ok) {
    let body: { detail?: unknown } = {};
    try { body = await res.json(); } catch { /* non-JSON error */ }
    throw new ApiError(res.status, explain(body.detail ?? `HTTP ${res.status}`));
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
const post = <T,>(path: string, body?: unknown) => req<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  auth: () => req<{ ok: boolean; protected: boolean }>("/api/auth"),
  signup: (email: string, password: string) => post<{ token: string; user: Account }>("/api/auth/signup", { email, password }),
  login: (email: string, password: string) => post<{ token: string; user: Account }>("/api/auth/login", { email, password }),
  me: () => req<Account>("/api/auth/me"),
  logout: () => post<void>("/api/auth/logout"),
  checkLlm: () => req<Check>("/api/llm/check"),
  checkSearch: () => req<Check>("/api/tools/check"),
  projects: () => req<Project[]>("/api/projects"),
  project: (id: number) => req<Project>(`/api/projects/${id}`),
  create: (b: unknown) => post<Project>("/api/projects", b),
  deleteProject: (id: number) => req<void>(`/api/projects/${id}`, { method: "DELETE" }),
  start: (id: number) => post<Project>(`/api/projects/${id}/start`),
  ideas: (id: number) => req<Idea[]>(`/api/projects/${id}/ideas`),
  refreshIdeas: (id: number, guidance: string) => post<Idea[]>(`/api/projects/${id}/ideas/refresh`, { guidance }),
  classifyIdeas: (id: number) => post<Idea[]>(`/api/projects/${id}/ideas/classify`),
  chat: (id: number, ideaId: number) => req<ChatView>(`/api/projects/${id}/ideas/${ideaId}/chat`),
  ask: (id: number, ideaId: number, question: string) => post<ChatView>(`/api/projects/${id}/ideas/${ideaId}/chat`, { question }),
  deepDives: (id: number, ideaId: number) => req<Dives>(`/api/projects/${id}/ideas/${ideaId}/deep-dives`),
  startDeepDive: (id: number, ideaId: number, section: DiveSection, force = false) =>
    post<Dives>(`/api/projects/${id}/ideas/${ideaId}/deep-dives/${section}${force ? "?force=true" : ""}`),
  clearChat: (id: number, ideaId: number) => req<ChatView>(`/api/projects/${id}/ideas/${ideaId}/chat`, { method: "DELETE" }),
  approveIdeas: (id: number, selected_ids: number[], notes: string) => post<Project>(`/api/projects/${id}/approve-ideas`, { selected_ids, notes }),
  retryResearch: (id: number) => post<Project>(`/api/projects/${id}/retry-research`),
  research: (id: number) => req<Research[]>(`/api/projects/${id}/research`),
  validation: (id: number) => req<ValidationView>(`/api/projects/${id}/validation`),
  rescore: (id: number, weights: Record<string, number>) => post<ValidationView>(`/api/projects/${id}/validation/score`, { weights }),
  approveMvp: (id: number, b: { idea_id: number; reasoning: string; constraints: string; modified_description: string }) => post<Project>(`/api/projects/${id}/approve-mvp`, b),
  retryPlanning: (id: number) => post<Project>(`/api/projects/${id}/retry-planning`),
  blueprint: (id: number) => req<BlueprintData>(`/api/projects/${id}/blueprint`),
  setBudget: (id: number, a: BudgetAssumptions) => post<BlueprintData>(`/api/projects/${id}/budget`, a),
};
