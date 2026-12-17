import { api } from "@/lib/api";
import type { Project } from "@/types";

/** Fired after a project is deleted so every list on screen (sidebar, Projects page) can drop it. */
export const PROJECTS_CHANGED = "founder-projects-changed";

/** Delete the project and tell the rest of the app. Throws with the server's reason if it could not be deleted. */
export async function deleteProject(p: Project): Promise<void> {
  await api.deleteProject(p.id);
  window.dispatchEvent(new CustomEvent(PROJECTS_CHANGED, { detail: { deleted: p.id } }));
}
