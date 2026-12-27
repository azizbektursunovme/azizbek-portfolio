import { BRAND, MARK } from "@/lib/mark";

/** The logo. The A takes the colour of the text around it, the T stays red. */
export default function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${MARK.width} ${MARK.height}`} aria-hidden="true" className={className}>
      <path fill="currentColor" d={MARK.a} />
      <path fill={BRAND.red} d={MARK.t} />
    </svg>
  );
}
