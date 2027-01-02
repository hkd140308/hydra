"use client";

import dynamic from "next/dynamic";
import HydraMark from "@/components/HydraMark";

// The whole app is client-side (3D, audio, local storage), so skip server rendering.
const HydraApp = dynamic(() => import("@/components/HydraApp"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[100dvh] items-center justify-center bg-abyss-0">
      <HydraMark size={56} className="animate-pulse" />
    </div>
  ),
});

export default function Page() {
  return <HydraApp />;
}
