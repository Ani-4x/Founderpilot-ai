"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Layers, Lock, Moon, PenLine, Plus, Sun, Zap } from "lucide-react";
import { api, getAccessKey, setAccessKey } from "@/lib/api";
import { stageInfo } from "@/lib/stages";
import { projectTitle } from "@/lib/format";
import type { Project } from "@/types";

export default function AppSidebar() {
  const path = usePathname();
  const [dark, setDark] = useState(false);
  const [recent, setRecent] = useState<Project[]>([]);
  const [hasKey, setHasKey] = useState(false);
  useEffect(() => { setDark(document.documentElement.dataset.theme === "dark"); setHasKey(!!getAccessKey()); }, []);
  // Refresh on navigation so new projects and status changes show up; a failure just hides the list.
  useEffect(() => {
    let current = true;
    api.projects().then(list => { if (current) setRecent(list.slice(0, 5)); }).catch(() => { if (current) setRecent([]); });
    return () => { current = false; };
  }, [path]);
  function toggleTheme() {
    const next = !dark;
    if (next) document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme;
    try { localStorage.setItem("founder-theme", next ? "dark" : "light"); } catch { /* Theme still applies for this session. */ }
    setDark(next);
  }
  return <aside className="app-sidebar no-print" aria-label="Main navigation">
    <Link href="/" className="brand">
      <span className="brand-row"><PenLine size={24} strokeWidth={1.6} />FounderPilot<span className="brand-ai">AI</span></span>
      <span className="brand-tag block">Venture research studio</span>
    </Link>
    <nav className="side-nav">
      <Link href="/projects" aria-current={path === "/projects" || (path.startsWith("/projects/") && !recent.some(p => path === `/projects/${p.id}`)) ? "page" : undefined}><Layers size={19} />Projects</Link>
      <Link href="/new" aria-current={path === "/new" ? "page" : undefined}><Plus size={19} />New Project</Link>
    </nav>
    {recent.length > 0 && <>
      <div className="side-divider" />
      <nav className="side-section side-recent" aria-label="Recent projects">
        <span className="side-label">Recent</span>
        {recent.map(p => {
          const href = `/projects/${p.id}`;
          const info = stageInfo(p.workflow_status);
          return <Link key={p.id} href={href} aria-current={path === href ? "page" : undefined} title={`${projectTitle(p)} · ${info.label}`}>
            <span className="status-dot" data-tone={info.tone} aria-label={info.label} role="img" /><span>{projectTitle(p)}</span>
          </Link>;
        })}
      </nav>
    </>}
    <div className="side-card">
      <Zap size={22} strokeWidth={1.6} />
      <strong>Turn problems into investable opportunities.</strong>
      <p>AI research, market intelligence, and strategic clarity for builders.</p>
    </div>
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
