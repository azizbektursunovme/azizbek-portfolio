import { JetBrains_Mono } from "next/font/google";

/** The terminal at the entrance. In a file of its own, so that only the page with the entrance loads it. */
export const mono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jetbrains-mono",
});
