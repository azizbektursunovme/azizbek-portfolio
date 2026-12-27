"use client";

import { useEffect } from "react";

/** Marks <html data-hydrated> once React is running; the inline script in the layout drops `html.js` if this never happens. */
export default function Hydrated() {
  useEffect(() => document.documentElement.setAttribute("data-hydrated", ""), []);
  return null;
}
