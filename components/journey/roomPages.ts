import { BRAND, MARK } from "@/lib/mark";
import { canvas } from "./util";

/* The pages the workshop writes itself: the monitor's home screen, the phone's contacts, the sketchbook, the tool board. */
export interface RoomText {
  name: string;
  title: string;
  line: string;
  open: string;
  contacts: { label: string; at: string }[];
  concepts: { heading: string; names: string[] };
  tools: { heading: string; groups: { name: string; items: string[] }[] };
}
export interface Fonts { sans: string }

type C2 = CanvasRenderingContext2D;
/* The logo's palette (app/globals.css); the red a little lighter where it stands on black. */
const { ink: INK, sheet: SHEET } = BRAND, RED = "#dc2c27", GLOW = "#ff4d45";

/** Headlines: the heaviest letters, set close. */
const heavy = (g: C2, f: Fonts) => (px: number) => {
  if ("letterSpacing" in g) g.letterSpacing = `${(-0.045 * px).toFixed(1)}px`;
  return `900 ${px}px ${f.sans}`;
};
const plain = (g: C2) => { if ("letterSpacing" in g) g.letterSpacing = "0px"; };
/** Largest size up to `max` at which the text fits `w`. */
const fit = (g: C2, text: string, w: number, max: number, font: (px: number) => string) => {
  g.font = font(max);
  const px = Math.min(max, (max * w) / g.measureText(text).width);
  g.font = font(px);
  return px;
};
/** A plate with one corner cut off, like every button of the site. */
const plate = (g: C2, x: number, y: number, w: number, h: number, cut: number) => {
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h - cut); g.lineTo(x + w - cut, y + h); g.lineTo(x, y + h); g.closePath(); g.fill();
};
/** The logo with the lines it is built on; `size` is the radius of its circle. */
const drawing = (g: C2, x: number, y: number, size: number, color: string, faint: string) => {
  const k = size / 160;
  g.save(); g.translate(x, y); g.scale(k, k);
  g.save(); g.translate(-70.02, -145.51);
  g.fillStyle = color; g.fill(new Path2D(MARK.a)); g.fillStyle = BRAND.red; g.fill(new Path2D(MARK.t));
  g.restore();
  g.rotate((-25 * Math.PI) / 180); g.strokeStyle = faint; g.lineWidth = Math.max(0.8, 1.6 / k);
  g.stroke(new Path2D("M0 -215V230M-26.2 -215L147.6 150M26.2 -215L-147.6 150M25 -190V215M-25 -190V215M-190 92H190"));
  for (const r of [160, 152]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  g.restore();
};

export function homeScreen(t: RoomText, f: Fonts) {
  const W = 1600, H = 900;
  const { c, g } = canvas(W, H);
  g.fillStyle = INK; g.fillRect(0, 0, W, H);
  drawing(g, 1285, 420, 268, "#fff", "rgb(255 255 255 / 0.34)");
  g.fillStyle = "#fff"; g.textBaseline = "alphabetic";
  const words = t.name.split(" "), px = Math.min(...words.map((w) => fit(g, w, 860, 230, heavy(g, f))));
  g.font = heavy(g, f)(px);
  words.forEach((w, i) => g.fillText(w, 84, 290 + i * px * 0.94));
  plain(g);
  const y = 290 + (words.length - 1) * px * 0.94 + 104;
  g.fillStyle = GLOW; fit(g, t.title, 900, 54, (p) => `700 ${p}px ${f.sans}`); g.fillText(t.title, 90, y);
  g.fillStyle = "#d8d8d4"; fit(g, t.line, 860, 40, (p) => `500 ${p}px ${f.sans}`); g.fillText(t.line, 90, y + 66);
  g.fillStyle = GLOW; g.fillRect(90, 796, 22, 22);
  g.fillStyle = "#fff"; g.font = `600 38px ${f.sans}`; g.fillText(t.open, 134, 820);
  return c;
}

export function contactScreen(t: RoomText, f: Fonts) {
  const W = 585, H = 1266;
  const { c, g } = canvas(W, H);
  g.fillStyle = INK; g.fillRect(0, 0, W, H);
  drawing(g, W / 2, 268, 156, "#fff", "rgb(255 255 255 / 0.34)");
  g.textAlign = "center";
  g.fillStyle = "#fff"; fit(g, t.name, W - 80, 66, heavy(g, f)); g.fillText(t.name, W / 2, 536);
  plain(g);
  g.fillStyle = GLOW; fit(g, t.open, W - 120, 30, (p) => `600 ${p}px ${f.sans}`); g.fillText(t.open, W / 2, 586);
  g.textAlign = "left";
  t.contacts.forEach((x, i) => {
    const y = 652 + i * 142;
    g.fillStyle = i ? "#2a2826" : RED; plate(g, 36, y, W - 72, 122, 30);
    g.fillStyle = "#fff"; g.font = `700 34px ${f.sans}`; g.fillText(x.label, 66, y + 54);
    g.fillStyle = i ? "#c9c9c5" : "#fff"; fit(g, x.at, W - 150, 25, (p) => `500 ${p}px ${f.sans}`); g.fillText(x.at, 66, y + 92);
  });
  return c;
}

export function sketchPage(t: RoomText, f: Fonts) {
  const W = 1200, H = 840;
  const { c, g } = canvas(W, H);
  g.fillStyle = "#f3f3f0"; g.fillRect(0, 0, W, H);
  g.fillStyle = "rgb(13 12 11 / 0.16)";
  for (let x = 30; x < W; x += 40) for (let y = 30; y < H; y += 40) g.fillRect(x, y, 3, 3);
  drawing(g, 1010, 178, 118, INK, "rgb(13 12 11 / 0.55)");
  g.fillStyle = INK; fit(g, t.concepts.heading, 740, 72, heavy(g, f)); g.fillText(t.concepts.heading, 76, 150);
  g.strokeStyle = RED; g.lineWidth = 7; g.lineCap = "round"; g.beginPath(); g.moveTo(78, 190); g.bezierCurveTo(240, 176, 420, 204, 620, 186); g.stroke();
  t.concepts.names.forEach((n, i) => {
    const x = i % 2 ? 640 : 84, y = 410 + Math.floor(i / 2) * 146;
    plain(g); g.fillStyle = RED; g.font = `800 38px ${f.sans}`; g.fillText(`${i + 1}`, x, y);
    g.fillStyle = INK; fit(g, n, 420, 54, heavy(g, f)); g.fillText(n, x + 58, y);
    g.strokeStyle = "rgb(13 12 11 / 0.4)"; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 58, y + 24); g.bezierCurveTo(x + 180, y + 18, x + 300, y + 30, x + 440, y + 22); g.stroke();
  });
  return c;
}

export function toolBoard(t: RoomText, f: Fonts) {
  const W = 1500, H = 1050, S = 1.5, L = 90, R = W - 80, TOP = 232, END = H - 62;
  const { c, g } = canvas(W * S, H * S);
  g.scale(S, S);
  g.fillStyle = INK; g.fillRect(0, 0, W, H);
  drawing(g, 1312, 148, 122, "#fff", "rgb(255 255 255 / 0.34)");
  g.fillStyle = "#fff"; fit(g, t.tools.heading, 860, 108, heavy(g, f)); g.fillText(t.tools.heading, L - 4, 160);
  plain(g);
  /** Lays the plates out at one size of type; returns where the last row ends. */
  const lay = (px: number, draw: boolean) => {
    const high = px * 1.72, gap = px * 0.42, name = px * 0.92;
    let y = TOP;
    t.tools.groups.forEach((x, i) => {
      if (i) y += high + px * 0.85;
      if (draw) { g.fillStyle = GLOW; g.font = `700 ${name}px ${f.sans}`; g.fillText(x.name, L, y + name * 0.8); }
      y += name * 1.35;
      g.font = `600 ${px}px ${f.sans}`;
      let left = L;
      for (const it of x.items) {
        const w = g.measureText(it).width + px * 1.2;
        if (left + w > R) { left = L; y += high + gap; }
        if (draw) {
          g.fillStyle = SHEET; plate(g, left, y, w, high, px * 0.42);
          g.fillStyle = INK; g.fillText(it, left + px * 0.6, y + high * 0.5 + px * 0.35);
        }
        left += w + gap;
      }
    });
    return y + high;
  };
  // As large as the board allows, however many tools there are.
  let px = 46;
  while (px > 20 && lay(px, false) > END) px -= 1;
  lay(px, true);
  return c;
}
