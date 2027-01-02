import type { Metadata, Viewport } from "next";
import { JetBrains_Mono } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";

const code = JetBrains_Mono({ subsets: ["latin"], variable: "--font-code", display: "swap", preload: false });

export const metadata: Metadata = {
  title: "Hydra — Many heads. One mind.",
  description:
    "Hydra is a multi-headed AI companion: lightning-fast answers, multiple voices, personas, English + Hinglish + Hindi, and a live token dashboard.",
  applicationName: "Hydra",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/hydra.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192" }], apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Hydra", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#121716",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

/** Opens in the colours you chose last time, instead of flashing night first. */
const LOOK = `try{var l=(localStorage.getItem("hydra-look")||"").split(" "),e=document.documentElement;if(l[1]){e.dataset.theme=l[1];e.dataset.mode=l[0]==="day"||(l[0]==="auto"&&matchMedia("(prefers-color-scheme: light)").matches)?"day":"night"}}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={code.variable} data-mode="night" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: LOOK }} />
        {/* One family for English, Hinglish and Hindi: see the top of globals.css */}
        <link rel="preload" href="/fonts/anek-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        {children}
      </body>
    </html>
  );
}
