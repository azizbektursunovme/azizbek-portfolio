import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Small label for disciplines and tools; `strong` ones are in ink. */
export default function Tag({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap border border-ink/30 px-2.5 py-0.5 text-[0.875rem] font-medium", strong ? "text-ink" : "text-muted")}>
      {children}
    </span>
  );
}
