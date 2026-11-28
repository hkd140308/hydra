import type { Metadata, Viewport } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";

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
  themeColor: "#01040b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Sora:wght@300;400;500;600;700&family=Unbounded:wght@400;600;800;900&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
