"use client";
import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import BrandMark from "@/components/BrandMark";
import Mascot from "@/components/Mascot";
import { ApiError, LOGIN_EVENT, api, setSessionToken } from "@/lib/api";

type Mode = "login" | "signup";

/** Full-screen log in / create account. Shown whenever the server says this browser is not logged in. */
export default function LoginGate() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ask = () => setOpen(true);
    window.addEventListener(LOGIN_EVENT, ask);
    // Not logged in (or the session expired): the request itself fires LOGIN_EVENT. Other errors are left to the page.
    api.me().catch(() => undefined);
    return () => window.removeEventListener(LOGIN_EVENT, ask);
  }, []);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  if (!open) return null;
  const signup = mode === "signup";

  function switchTo(next: Mode) { setMode(next); setError(null); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) { setError("Enter your email and password."); return; }
    if (signup && password.length < 8) { setError("Use a password of at least 8 characters."); return; }
    setBusy(true); setError(null);
    try {
      const { token } = signup ? await api.signup(email, password) : await api.login(email, password);
      setSessionToken(token);
      window.location.reload();   // every panel fetches again, now as this account
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return <div className="login-gate" role="dialog" aria-modal="true" aria-labelledby="login-title">
    <form className="login-card" onSubmit={submit} noValidate>
      <Mascot pose="wave" size={92} />
      <span className="brand-row access-brand"><BrandMark size={30} />FounderPilot<span className="brand-ai">AI</span></span>
      <div>
        <h1 id="login-title">{signup ? "Create your account" : "Welcome back"}</h1>
        <p className="login-sub">{signup ? "Your projects are private to your account." : "Log in to see your projects."}</p>
      </div>

      <div className="login-tabs" role="tablist" aria-label="Log in or create an account">
        <button type="button" role="tab" aria-selected={!signup} onClick={() => switchTo("login")}>Log in</button>
        <button type="button" role="tab" aria-selected={signup} onClick={() => switchTo("signup")}>Create account</button>
      </div>

      <label className="login-field">
        <span>Email</span>
        <input className="field" type="email" inputMode="email" autoComplete="email" autoFocus
          value={email} onChange={e => setEmail(e.target.value)} disabled={busy} />
      </label>
      <label className="login-field">
        <span>Password</span>
        <span className="login-password">
          <input className="field" type={show ? "text" : "password"} autoComplete={signup ? "new-password" : "current-password"}
            aria-describedby={signup ? "password-hint" : undefined}
            value={password} onChange={e => setPassword(e.target.value)} disabled={busy} />
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>
            {show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
        </span>
        {signup && <span id="password-hint" className="login-hint">At least 8 characters.</span>}
      </label>

      {error && <p className="access-error" role="alert">{error}</p>}
      <button type="submit" className="cta" disabled={busy}>
        {busy ? <><Loader2 size={16} className="animate-spin" />{signup ? "Creating your account…" : "Logging in…"}</> : signup ? "Create account" : "Log in"}
      </button>
      <p className="login-switch">
        {signup ? "Already have an account? " : "New here? "}
        <button type="button" onClick={() => switchTo(signup ? "login" : "signup")}>{signup ? "Log in" : "Create an account"}</button>
      </p>
    </form>
  </div>;
}
