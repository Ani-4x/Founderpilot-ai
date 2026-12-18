import "./globals.css";
import type { ReactNode } from "react";
import { Inter, Inter_Tight, Instrument_Serif } from "next/font/google";
import AppSidebar from "@/components/AppSidebar";
import AccessGate from "@/components/AccessGate";
import LoginGate from "@/components/LoginGate";
import Toaster from "@/components/Toaster";
import KitFloat from "@/components/KitFloat";
import MotionLayer from "@/components/MotionLayer";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
// Headings: a tight grotesk. Accent: an italic serif for the one highlighted phrase in a headline.
const display = Inter_Tight({ subsets: ["latin"], variable: "--font-display", display: "swap", weight: ["400", "500", "600"] });
const accent = Instrument_Serif({ subsets: ["latin"], variable: "--font-accent", display: "swap", weight: "400", style: "italic" });

export const metadata = { title: "FounderPilot AI", description: "From startup idea to evidence-backed MVP." };

// Light is the default; dark only when the founder chose it.
const themeScript = "try{if(localStorage.getItem('founder-theme')==='dark')document.documentElement.dataset.theme='dark'}catch{}";

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={`${sans.variable} ${display.variable} ${accent.variable}`} suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
    <body><a href="#main" className="skip-link">Skip to content</a>
      <div className="app-shell">
        <AppSidebar />
        <div className="app-content">
          <main id="main">{children}</main>
          <footer className="site-footer"><span>FounderPilot AI · Venture research studio</span><span>Built for founders who want evidence before they build.</span></footer>
        </div>
      </div>
      <MotionLayer />
      <KitFloat />
      <Toaster />
      <LoginGate />
      <AccessGate />
    </body>
  </html>;
}
