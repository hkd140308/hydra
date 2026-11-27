"use client";

import dynamic from "next/dynamic";

// The whole app is client-side (3D, audio, local storage), so skip server rendering.
const HydraApp = dynamic(() => import("@/components/HydraApp"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[100dvh] items-center justify-center bg-abyss-0">
      <div className="h-16 w-16 animate-pulse rounded-full bg-glow/30 blur-xl" />
    </div>
  ),
});

export default function Page() {
  return <HydraApp />;
}
