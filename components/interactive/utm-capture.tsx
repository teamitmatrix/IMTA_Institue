"use client";

import { useEffect } from "react";
import { captureUtm } from "@/lib/utils/utm";

/** Renders nothing; stores campaign tags from the landing URL. */
export function UtmCapture() {
  useEffect(captureUtm, []);
  return null;
}
