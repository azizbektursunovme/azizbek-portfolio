import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Small mono label for disciplines and tools; `strong` ones are in ink. */
export default function Tag({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full border border-rule bg-paper px-2.5 py-0.5 font-mono", strong ? "text-ink" : "text-muted")}>
      {children}
    </span>
  );
}
