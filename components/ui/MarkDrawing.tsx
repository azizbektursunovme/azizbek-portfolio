import { cn } from "@/lib/cn";
import { BRAND, MARK } from "@/lib/mark";

/** Straight lines through the pointer's edges, and the two circles it stands in; worked out in the mark's own upright frame. */
const LINES = ["M0 -215V230", "M-26.2 -215L147.6 150", "M26.2 -215L-147.6 150", "M25 -190V215", "M-25 -190V215", "M-190 92H190"];

/** The logo as a construction drawing. The lines are drawn first, then the letters fall into place between them (app/globals.css). */
export default function MarkDrawing({ className }: { className?: string }) {
  return (
    <svg viewBox="-196 -218 392 440" fill="none" aria-hidden="true" className={cn("mark-drawing pointer-events-none text-ink", className)}>
      <g transform="translate(-70.02 -145.51)">
        <path className="mark-a" fill="currentColor" d={MARK.a} />
        <path className="mark-t" fill={BRAND.red} d={MARK.t} />
      </g>
      <g transform="rotate(-25)" stroke="currentColor" strokeWidth="0.8" opacity="0.6">
        {LINES.map((d) => <path key={d} pathLength="1" d={d} />)}
        <circle pathLength="1" r="160" />
        <circle pathLength="1" r="152" />
      </g>
    </svg>
  );
}
