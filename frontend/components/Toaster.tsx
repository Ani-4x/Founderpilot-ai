"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { TOAST_EVENT, type Toast } from "@/lib/toast";

type Shown = Toast & { id: number };

/** Short notices in the bottom corner, e.g. "Deleted …". Mounted once in the layout. */
export default function Toaster() {
  const [toasts, setToasts] = useState<Shown[]>([]);
  useEffect(() => {
    let next = 0;
    const add = (e: Event) => {
      const t = { ...(e as CustomEvent<Toast>).detail, id: ++next };
      setToasts(list => [...list.slice(-2), t]);
      window.setTimeout(() => setToasts(list => list.filter(x => x.id !== t.id)), t.tone === "error" ? 7000 : 3500);
    };
    window.addEventListener(TOAST_EVENT, add);
    return () => window.removeEventListener(TOAST_EVENT, add);
  }, []);
  return <div className="toaster" role="status" aria-live="polite">
    {toasts.map(t => <div key={t.id} className="toast" data-tone={t.tone}>
      {t.tone === "error" ? <AlertTriangle size={17} /> : <CheckCircle2 size={17} />}
      <span>{t.message}</span>
      <button type="button" onClick={() => setToasts(list => list.filter(x => x.id !== t.id))} aria-label="Dismiss"><X size={15} /></button>
    </div>)}
  </div>;
}
