import { kitSay } from "./kit";

export const TOAST_EVENT = "founder-toast";
export type Toast = { message: string; tone: "success" | "error" };

/** Show a short notice in the corner of the site (see components/Toaster). Kit winces at errors. */
export function showToast(message: string, tone: Toast["tone"] = "success") {
  if (tone === "error") kitSay("oops");
  window.dispatchEvent(new CustomEvent<Toast>(TOAST_EVENT, { detail: { message, tone } }));
}
