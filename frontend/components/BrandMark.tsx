"use client";
import { useState } from "react";

/** The FounderPilot logo mark: a geometric paper plane (launching an idea), two folded faces on a soft tile. No letters.
 *  Hovering it sends the plane flying off the top-right corner; it glides back in from the bottom-left. */
export default function BrandMark({ size = 38, className = "" }: { size?: number; className?: string }) {
  const s = Math.round(size * 0.62);
  const [flying, setFlying] = useState(false);
  return <span className={`brand-logo ${className}`} style={{ width: size, height: size }} aria-hidden="true"
    data-flying={flying || undefined} onMouseEnter={() => setFlying(true)}>
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" onAnimationEnd={() => setFlying(false)}>
      <path d="M22 2 2 10.2l8.3 3.5z" fill="#f4f5fb" />
      <path d="M22 2 10.3 13.7 13.8 22z" fill="#f07c8a" />
      <path d="m10.3 13.7 1.4 3.4 2.1-2.4z" fill="#b8485a" />
    </svg>
  </span>;
}
