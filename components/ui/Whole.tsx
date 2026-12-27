/**
 * A title whose hyphenated words stay whole: "Owner-Operator" is not to be broken at its hyphen in letters this large.
 * Only where it always fits: with the page zoomed on a phone there may be less room than the word needs.
 */
export default function Whole({ text }: { text: string }) {
  return text.split(/(\S+-\S+)/).map((s, i) => (i % 2 ? <span key={i} className="min-[17.5rem]:whitespace-nowrap">{s}</span> : s));
}
