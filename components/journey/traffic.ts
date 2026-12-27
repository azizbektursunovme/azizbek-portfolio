import { asset } from "@/lib/asset";

/*
 * What is on its way over the line. Things that are only needed later (the
 * aeroplane, its sound, the photographs further down the avenue) wait until
 * what the visitor is looking at has arrived.
 */
let coming = 0;
/** Counts something as on its way until it is here or given up. */
export function underway(what: Promise<unknown>) {
  coming++;
  const done = () => { coming--; };
  what.then(done, done);
}
export const allHere = () => coming === 0;

/** Puts files into the browser's cache for later, one after the other, behind everything else. */
export async function ahead(files: string[], signal: AbortSignal) {
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  for (const f of files) {
    do await new Promise((r) => setTimeout(r, 500)); while (!allHere() && !signal.aborted);
    if (signal.aborted) return;
    await fetch(asset(f), { signal, priority: "low" }).then((r) => r.blob()).catch(() => {});
  }
}
