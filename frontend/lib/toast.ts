export const TOAST_EVENT = "founder-toast";
export type Toast = { message: string; tone: "success" | "error" };

/** Show a short notice in the corner of the site (see components/Toaster). */
export function showToast(message: string, tone: Toast["tone"] = "success") {
  window.dispatchEvent(new CustomEvent<Toast>(TOAST_EVENT, { detail: { message, tone } }));
}
