"use client";
import { useEffect, useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import BrandMark from "@/components/BrandMark";
import { ACCESS_EVENT, ApiError, api, setAccessKey } from "@/lib/api";

/** Password screen for hosted deployments. Shown when the backend has ACCESS_PASSWORD set and this browser lacks it. */
export default function AccessGate() {
  const [locked, setLocked] = useState(false);
  const [password, setPassword] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const lock = () => setLocked(true);
    window.addEventListener(ACCESS_EVENT, lock);
    // A network error here is not a lock: the page itself reports an unreachable server.
    api.auth().catch(e => { if (e instanceof ApiError && e.status === 401) setLocked(true); });
    return () => window.removeEventListener(ACCESS_EVENT, lock);
  }, []);

  useEffect(() => {
    if (!locked) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [locked]);

  if (!locked) return null;

  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    if (!password || checking) return;
    setChecking(true); setError(null);
    setAccessKey(password);
    try {
      await api.auth();
      window.location.reload();   // reload so every panel fetches again with the key
    } catch (err) {
      setAccessKey(null);
      setError(err instanceof ApiError && err.status === 401 ? "That password is not correct." : (err as Error).message);
      setChecking(false);
    }
  }

  return <div className="access-gate" role="dialog" aria-modal="true" aria-labelledby="access-title">
    <form className="access-card" onSubmit={unlock}>
      <span className="brand-row access-brand"><BrandMark size={26} />FounderPilot<span className="brand-ai">AI</span></span>
      <h1 id="access-title"><KeyRound size={20} />Enter the access password</h1>
      <p>This workspace is private. Ask its owner for the password.</p>
      <label htmlFor="access-password" className="sr-only">Access password</label>
      <input id="access-password" className="field" type="password" autoComplete="current-password" autoFocus
        value={password} onChange={e => setPassword(e.target.value)} disabled={checking} aria-invalid={!!error} aria-describedby={error ? "access-error" : undefined} />
      {error && <p id="access-error" className="access-error" role="alert">{error}</p>}
      <button type="submit" className="cta" disabled={checking || !password}>{checking ? <><Loader2 size={16} className="animate-spin" />Checking…</> : "Unlock"}</button>
    </form>
  </div>;
}
