import type { Project } from "@/types";

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Project names are the brief cut at 60 characters; end them on a whole word and capitalise. */
export function projectTitle(p: Pick<Project, "name" | "problem_statement">): string {
  const { name, problem_statement: full } = p;
  if (full && full.length <= 110) return capitalize(full.trim().replace(/[.]$/, ""));
  // Names are cut at 60 characters; without the full brief, assume a name that long was cut mid-word.
  if (!full) return name.length >= 58 ? capitalize(name.replace(/\s+\S*$/, "")) + "…" : capitalize(name);
  if (full.length <= name.length || !full.startsWith(name)) return capitalize(name);
  return capitalize(name.replace(/\s+\S*$/, "")) + "…";
}

/** The full brief, only when the title does not already show all of it. */
export function projectSubtitle(p: Pick<Project, "name" | "problem_statement">): string | null {
  const full = p.problem_statement?.trim();
  return full && full.length > 110 ? full : null;
}

export function money(amount: number, currency: string) {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(amount); }
  catch { return `${currency} ${amount.toLocaleString()}`; }
}

/** "3 hours ago", "2 days ago"; falls back to a date after a month. */
/** Parse a server timestamp. The server sends UTC; a time with no timezone is treated as UTC, not local time. */
export function parseTime(iso: string): Date {
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(iso.trim());
  return new Date(hasZone ? iso : `${iso.trim().replace(" ", "T")}Z`);
}

export function relativeTime(iso: string): string {
  const then = parseTime(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const seconds = Math.round((then - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [["day", 86400], ["hour", 3600], ["minute", 60]];
  if (Math.abs(seconds) > 30 * 86400) return parseTime(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
  for (const [unit, size] of units) if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  return "just now";
}

/** Split on commas that are not inside brackets. */
function topLevelParts(text: string): string[] {
  const parts: string[] = []; let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(" || c === "[") depth++;
    else if ((c === ")" || c === "]") && depth > 0) depth--;
    else if (c === "," && depth === 0) { parts.push(text.slice(start, i)); start = i + 1; }
  }
  parts.push(text.slice(start));
  return parts.map(s => s.trim()).filter(Boolean);
}

/**
 * Models sometimes return a list as one comma-joined string, or pad it with empty strings.
 * Drop blanks, and split an item that is clearly several short entries joined by commas.
 */
export function cleanList(items: string[] | undefined | null): string[] {
  const out: string[] = [];
  for (const raw of items ?? []) {
    const item = typeof raw === "string" ? raw.trim() : "";
    if (!item) continue;
    const parts = topLevelParts(item);
    const looksJoined = parts.length >= 3 && parts.every(part => part.length <= 90 && !/[.;:]$/.test(part));
    out.push(...(looksJoined ? parts : [item]));
  }
  return [...new Set(out)];
}
