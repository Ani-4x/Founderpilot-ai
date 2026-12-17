import "./globals.css";
import type { ReactNode } from "react";
import { Inter, Source_Serif_4 } from "next/font/google";
import AppSidebar from "@/components/AppSidebar";
import AccessGate from "@/components/AccessGate";
import LoginGate from "@/components/LoginGate";
import Toaster from "@/components/Toaster";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--font-serif", display: "swap", weight: ["400", "600", "700"] });

export const metadata = { title: "FounderPilot AI", description: "From startup idea to evidence-backed MVP." };

// Light is the default; dark only when the founder chose it.
const themeScript = "try{if(localStorage.getItem('founder-theme')==='dark')document.documentElement.dataset.theme='dark'}catch{}";

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
    <body><a href="#main" className="skip-link">Skip to content</a>
      <div className="app-shell">
        <AppSidebar />
        <div className="app-content">
          <main id="main">{children}</main>
          <footer className="site-footer"><span>FounderPilot AI · Venture research studio</span><span>Built for founders who want evidence before they build.</span></footer>
        </div>
      </div>
      <Toaster />
      <LoginGate />
      <AccessGate />
    </body>
  </html>;
}
