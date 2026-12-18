"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Layers, Lock, LogOut, Moon, Plus, Sun, UserRound } from "lucide-react";
import { api, getAccessKey, getSessionToken, setAccessKey, setSessionToken, type Account } from "@/lib/api";
import { stageInfo } from "@/lib/stages";
import { projectTitle } from "@/lib/format";
import { PROJECTS_CHANGED } from "@/lib/projectActions";
import HoldDelete from "@/components/HoldDelete";
import BrandMark from "@/components/BrandMark";
import { kitSay } from "@/lib/kit";
import { flyThemeSwitch, themeFlightBusy } from "@/lib/themeFlight";
import type { Project } from "@/types";

export default function AppSidebar() {
  const path = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(false);
  const [recent, setRecent] = useState<Project[]>([]);
  const [hasKey, setHasKey] = useState(false);
  const [reload, setReload] = useState(0);
  const [account, setAccount] = useState<Account | null>(null);
  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark"); setHasKey(!!getAccessKey());
    if (getSessionToken()) api.me().then(setAccount).catch(() => setAccount(null));
  }, []);
  async function logOut() {
    try { await api.logout(); } catch { /* the token is forgotten below either way */ }
    setSessionToken(null);
    window.location.href = "/";   // start over at the login screen
  }
  // Refresh on navigation so new projects and status changes show up; a failure just hides the list.
  useEffect(() => {
    let current = true;
    api.projects().then(list => { if (current) setRecent(list); }).catch(() => { if (current) setRecent([]); });
    return () => { current = false; };
  }, [path, reload]);
  // A project deleted elsewhere (e.g. on the Projects page) disappears here too.
  useEffect(() => {
    const changed = () => setReload(n => n + 1);
    window.addEventListener(PROJECTS_CHANGED, changed);
    return () => window.removeEventListener(PROJECTS_CHANGED, changed);
  }, []);
  function removed(p: Project) {
    setRecent(list => list.filter(x => x.id !== p.id));
    if (path === `/projects/${p.id}` || path.startsWith(`/projects/${p.id}/`)) router.push("/projects");
  }
  function toggleTheme(e: MouseEvent<HTMLButtonElement>) {
    if (themeFlightBusy()) return;   // one flight at a time
    const next = !dark;
    const apply = () => {
      if (next) document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme;
      setDark(next);
    };
    try { localStorage.setItem("founder-theme", next ? "dark" : "light"); } catch { /* Theme still applies for this session. */ }
    // The logo's paper plane glides across the screen and the new theme follows in its wake.
    flyThemeSwitch(e.currentTarget, () => flushSync(apply));
    if (next) kitSay("sleep", 3200); else kitSay("wave", 3200);
  }
  return <aside className="app-sidebar no-print" aria-label="Main navigation">
    <Link href="/" className="brand" aria-label="FounderPilot AI, home">
      <span className="brand-mark" aria-hidden="true"><BrandMark /></span>
      <span className="brand-text">
        <span className="brand-name">FounderPilot<span className="brand-ai">AI</span></span>
        <span className="brand-tag">Venture research studio</span>
      </span>
    </Link>
    <nav className="side-nav">
      <Link href="/projects" aria-current={path === "/projects" || (path.startsWith("/projects/") && !recent.some(p => path === `/projects/${p.id}`)) ? "page" : undefined}><Layers size={19} />Projects</Link>
      <Link href="/new" aria-current={path === "/new" ? "page" : undefined}><Plus size={19} />New Project</Link>
    </nav>
    {recent.length > 0 && <>
      <div className="side-divider" />
      <nav className="side-section side-recent" aria-label="Recent projects">
        <span className="side-label">Recent <span className="side-count">{recent.length}</span></span>
        <div className="side-recent-list">
          {recent.map(p => {
            const href = `/projects/${p.id}`;
            const info = stageInfo(p.workflow_status);
            const title = projectTitle(p);
            return <div key={p.id} className="side-recent-row">
              <Link href={href} aria-current={path === href ? "page" : undefined} title={`${title} · ${info.label}`}>
                <span className="status-dot" data-tone={info.tone} aria-label={info.label} role="img" /><span>{title}</span>
              </Link>
              <HoldDelete project={p} className="side-delete" size={14} onDeleted={() => removed(p)} />
            </div>;
          })}
        </div>
      </nav>
    </>}
    {account && <div className="side-account">
      <span className="side-avatar" aria-hidden="true"><UserRound size={16} /></span>
      <span className="side-email" title={account.email}>{account.email}</span>
      <button type="button" className="side-logout" onClick={logOut} title="Log out" aria-label={`Log out of ${account.email}`}><LogOut size={15} /></button>
    </div>}
    <div className="side-footer">
      <span>Theme</span>
      {hasKey && <button type="button" className="theme-toggle" title="Forget the access password on this device"
        onClick={() => { setAccessKey(null); window.location.reload(); }}><Lock size={15} />Lock</button>}
      <button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
        {dark ? <Sun size={15} /> : <Moon size={15} />}{dark ? "Light" : "Dark"}
      </button>
    </div>
  </aside>;
}
