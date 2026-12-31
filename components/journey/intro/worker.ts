import { Spider } from "./spider";

/** In: the canvas and the pictures' addresses, then "leave" when somebody has seen enough. Out: "drawn", "leaving". */
export type Start = { canvas: OffscreenCanvas; w: number; h: number; dpr: number; pictures: string[] };
const me = self as unknown as { onmessage: (e: MessageEvent<Start | "leave">) => void; postMessage(m: "drawn" | "leaving"): void; requestAnimationFrame(f: (now: number) => void): number };

let spider: Spider | undefined;
me.onmessage = ({ data }) => {
  if (data === "leave") return spider?.leave();
  const { canvas, w, h, dpr, pictures } = data;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const it = (spider = new Spider(canvas.getContext("2d")!, w, h, dpr));
  pictures.forEach(async (url, i) => {
    try { it.picture(i, await createImageBitmap(await (await fetch(url)).blob())); } catch { /* An empty card hangs there instead. */ }
  });
  let last = 0, said = false, scale = dpr, times: number[] = [];
  const frame = (now: number) => {
    // Every other frame of a 120 Hz screen is enough.
    if (last && now - last < 9.3) return void me.requestAnimationFrame(frame);
    const ms = now - last;
    if (last && times.push(ms) >= 14) {
      const m = times.sort((a, b) => a - b)[7];
      times = [];
      if (m > 23 && scale > 0.75) {
        scale = Math.max(0.75, scale * (m > 40 ? 0.6 : 0.78));
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        it.lighter(scale);
      }
    }
    // It keeps to the clock; only after a real stall does it go on from where it was.
    it.draw(last ? Math.min(0.1, ms / 1000) : 0.001);
    if (!last) me.postMessage("drawn");
    last = now;
    if (it.leaving && !said) { said = true; me.postMessage("leaving"); }
    if (!it.over) me.requestAnimationFrame(frame);
  };
  me.requestAnimationFrame(frame);
};
