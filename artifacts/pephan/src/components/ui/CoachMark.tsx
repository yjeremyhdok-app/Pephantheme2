import React from "react";

export function CoachMark({ id, children }: { id: string; children?: React.ReactNode }) {
  // A wrapper that adds a data attribute for the tour system to find
  return (
    <div data-tour-step={id} className="relative inline-block w-full">
      {children}
    </div>
  );
}
