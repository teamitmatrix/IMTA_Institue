"use client";

import { useState } from "react";
import { cn } from "@/lib/utils/cn";

/** A private file from a 10-minute signed link. Tap to zoom; drag or scroll to move around. */
export function ZoomImage({ src, alt }: { src: string; alt: string }) {
  const [zoomed, setZoomed] = useState(false);
  return (
    <button
      type="button"
      aria-label={zoomed ? "Zoom out" : "Zoom in"}
      aria-pressed={zoomed}
      onClick={() => setZoomed(!zoomed)}
      className={cn("block w-full overflow-auto rounded-xl border border-line bg-surface-sunken", zoomed ? "max-h-[85vh] cursor-zoom-out" : "cursor-zoom-in")}
    >
      {/* Not next/image: the optimizer would cache a private file. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} referrerPolicy="no-referrer" className={zoomed ? "w-[220%] max-w-none" : "mx-auto max-h-[70vh] w-auto max-w-full"} />
    </button>
  );
}
