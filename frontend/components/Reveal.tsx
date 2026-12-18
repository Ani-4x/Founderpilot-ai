"use client";

import { useEffect, useRef, type ReactNode } from "react";

export default function Reveal({ className, children, flight }: { className: string; children: ReactNode; flight?: boolean }) {
  const target = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = target.current;
    if (!element || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      element.classList.add("showcase-visible");
      observer.disconnect();
    }, { threshold: 0.2 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <section ref={target} className={className} data-flight={flight || undefined}>{children}</section>;
}
