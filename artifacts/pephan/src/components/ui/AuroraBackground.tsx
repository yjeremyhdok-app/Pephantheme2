import React from "react";
import { CN } from "@/theme/cornerNook";

/** Flat cool mist-grey canvas per Corner Nook DESIGN.md (zero blurred blobs). */
export function AuroraBackground({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="relative flex flex-col min-h-[100dvh] w-full overflow-hidden pephan-stage"
      style={{ backgroundColor: CN.canvas }}
    >
      <div className="relative z-10 w-full flex-1">{children}</div>
    </div>
  );
}
