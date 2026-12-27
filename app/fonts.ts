import localFont from "next/font/local";

/** Everything, from small print to headlines. Satoshi variable (300–900), self-hosted. Free under the ITF Free Font License (fontshare.com). */
export const sans = localFont({
  src: [{ path: "./fonts/Satoshi-Variable.woff2", weight: "300 900", style: "normal" }],
  display: "swap",
  variable: "--font-satoshi",
  // The stand-in next/font works out for this one is a tenth too wide: lines broke elsewhere once the letters arrived.
  adjustFontFallback: false,
  // The first two are in app/standin.css.
  fallback: ["Satoshi Arial", "Satoshi Roboto", "ui-sans-serif", "system-ui", "Segoe UI", "Arial", "sans-serif"],
});

export const fontVariables = sans.variable;
