/** A title whose hyphenated words stay whole: "Owner-Operator" is not to be broken at its hyphen in letters this large. */
export default function Whole({ text }: { text: string }) {
  return text.split(/(\S+-\S+)/).map((s, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{s}</span> : s));
}
