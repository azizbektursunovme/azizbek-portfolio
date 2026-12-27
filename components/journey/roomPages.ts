import { BRAND, MARK } from "@/lib/mark";
import { canvas, rounded } from "./util";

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
export interface Fonts { serif: string; sans: string }

type C2 = CanvasRenderingContext2D;
const star = (g: C2, x: number, y: number, s: number) => {
  for (const a of [0, Math.PI / 4]) { g.save(); g.translate(x, y); g.rotate(a); g.strokeRect(-s, -s, 2 * s, 2 * s); g.restore(); }
};
/** Largest size up to `max` at which the text fits `w`. */
const fit = (g: C2, text: string, w: number, max: number, font: (px: number) => string) => {
  g.font = font(max);
  const px = Math.min(max, (max * w) / g.measureText(text).width);
  g.font = font(px);
  return px;
};

export function homeScreen(t: RoomText, f: Fonts) {
  const W = 1600, H = 900;
  const { c, g } = canvas(W, H);
  const sky = g.createLinearGradient(0, 0, W, H);
  sky.addColorStop(0, "#0c4a50"); sky.addColorStop(0.55, "#0b2f3a"); sky.addColorStop(1, "#131a2c");
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgb(143 226 214 / 0.16)"; g.lineWidth = 3;
  for (let i = -1; i < 8; i++) for (let j = -1; j < 5; j++) { const x = 820 + i * 200, y = 40 + j * 200; if (x < 700) continue; star(g, x, y, 66); star(g, x, y, 40); }
  const veil = g.createLinearGradient(560, 0, 1300, 0);
  veil.addColorStop(0, "#0b3039"); veil.addColorStop(1, "rgb(11 48 57 / 0)");
  g.fillStyle = veil; g.fillRect(560, 0, 740, H);
  g.fillStyle = "#fbf3e2"; g.textBaseline = "alphabetic";
  const words = t.name.split(" ");
  const px = Math.min(...words.map((w) => fit(g, w, 1080, 270, (p) => `400 ${p}px ${f.serif}`)));
  g.font = `400 ${px}px ${f.serif}`;
  words.forEach((w, i) => g.fillText(w, 92, 316 + i * px * 0.88));
  const y = 316 + (words.length - 1) * px * 0.88 + 96;
  g.fillStyle = "#f2c14e";
  fit(g, t.title, 1240, 58, (p) => `600 ${p}px ${f.sans}`);
  g.fillText(t.title, 98, y);
  g.fillStyle = "rgb(251 243 226 / 0.78)";
  fit(g, t.line, 1300, 42, (p) => `400 ${p}px ${f.sans}`);
  g.fillText(t.line, 98, y + 70);
  g.fillStyle = "#8fe2b8"; g.beginPath(); g.arc(110, 812, 11, 0, 7); g.fill();
  g.font = `500 38px ${f.sans}`; g.fillText(t.open, 140, 825);
  return c;
}

export function contactScreen(t: RoomText, f: Fonts) {
  const W = 585, H = 1266;
  const { c, g } = canvas(W, H);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#123f46"); bg.addColorStop(1, "#0e1a26");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgb(143 226 214 / 0.2)"; g.lineWidth = 3;
  star(g, W / 2, 262, 150); star(g, W / 2, 262, 104);
  g.fillStyle = "#fff"; g.beginPath(); g.arc(W / 2, 262, 82, 0, 7); g.fill();
  g.save(); g.translate(W / 2 + 5, 262); g.scale(0.34, 0.34); g.translate(-MARK.width / 2, -MARK.height / 2);
  g.fillStyle = BRAND.ink; g.fill(new Path2D(MARK.a)); g.fillStyle = BRAND.red; g.fill(new Path2D(MARK.t)); g.restore();
  g.textAlign = "center";
  g.fillStyle = "#fbf3e2"; fit(g, t.name, W - 90, 66, (p) => `400 ${p}px ${f.serif}`); g.fillText(t.name, W / 2, 528);
  g.fillStyle = "#8fe2b8"; fit(g, t.open, W - 120, 30, (p) => `500 ${p}px ${f.sans}`); g.fillText(t.open, W / 2, 580);
  g.textAlign = "left";
  t.contacts.forEach((x, i) => {
    const y = 652 + i * 142;
    g.fillStyle = i ? "rgb(251 243 226 / 0.09)" : "#f2c14e";
    rounded(g, 36, y, W - 72, 118, 30); g.fill();
    g.fillStyle = i ? "#fbf3e2" : "#1b140c"; g.font = `700 34px ${f.sans}`; g.fillText(x.label, 72, y + 53);
    g.fillStyle = i ? "rgb(251 243 226 / 0.66)" : "rgb(27 20 12 / 0.72)"; fit(g, x.at, W - 150, 25, (p) => `400 ${p}px ${f.sans}`); g.fillText(x.at, 72, y + 90);
  });
  return c;
}

export function sketchPage(t: RoomText, f: Fonts) {
  const W = 1200, H = 840;
  const { c, g } = canvas(W, H);
  g.fillStyle = "#f3ecdc"; g.fillRect(0, 0, W, H);
  g.fillStyle = "rgb(40 60 90 / 0.2)";
  for (let x = 30; x < W; x += 40) for (let y = 30; y < H; y += 40) g.fillRect(x, y, 3, 3);
  g.strokeStyle = "rgb(176 60 44 / 0.75)"; g.lineWidth = 4; star(g, 1010, 200, 92); star(g, 1010, 200, 62);
  g.beginPath(); g.arc(1010, 200, 22, 0, 7); g.stroke();
  g.fillStyle = "#24304a"; fit(g, t.concepts.heading, 780, 76, (p) => `400 ${p}px ${f.serif}`); g.fillText(t.concepts.heading, 76, 150);
  g.strokeStyle = "#b03c2c"; g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.moveTo(78, 186); g.bezierCurveTo(240, 172, 420, 200, 620, 182); g.stroke();
  t.concepts.names.forEach((n, i) => {
    const x = i % 2 ? 640 : 84, y = 410 + Math.floor(i / 2) * 146;
    g.fillStyle = "#b03c2c"; g.font = `400 46px ${f.serif}`; g.fillText(`${i + 1}.`, x, y);
    g.fillStyle = "#24304a"; fit(g, n, 420, 64, (p) => `400 ${p}px ${f.serif}`); g.fillText(n, x + 62, y);
    g.strokeStyle = "rgb(36 48 74 / 0.35)"; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 62, y + 22); g.bezierCurveTo(x + 180, y + 16, x + 300, y + 28, x + 440, y + 20); g.stroke();
  });
  return c;
}

export function toolBoard(t: RoomText, f: Fonts) {
  const W = 1500, H = 1050, S = 1.5, L = 90, R = W - 80, TOP = 232, END = H - 62;
  const { c, g } = canvas(W * S, H * S);
  g.scale(S, S);
  g.fillStyle = "#123c40"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgb(143 226 214 / 0.13)"; g.lineWidth = 4;
  for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) star(g, i * 188, j * 188, 62);
  g.fillStyle = "#fbf3e2"; fit(g, t.tools.heading, 900, 118, (p) => `400 ${p}px ${f.serif}`); g.fillText(t.tools.heading, L, 160);
  /** Lays the plates out at one size of type; returns where the last row ends. */
  const lay = (px: number, draw: boolean) => {
    const high = px * 1.72, gap = px * 0.42, name = px * 0.92;
    let y = TOP;
    t.tools.groups.forEach((x, i) => {
      if (i) y += high + px * 0.85;
      if (draw) { g.fillStyle = "#f2c14e"; g.font = `600 ${name}px ${f.sans}`; g.fillText(x.name, L, y + name * 0.8); }
      y += name * 1.35;
      g.font = `600 ${px}px ${f.sans}`;
      let left = L;
      for (const it of x.items) {
        const w = g.measureText(it).width + px * 1.2;
        if (left + w > R) { left = L; y += high + gap; }
        if (draw) {
          g.fillStyle = "#f3ecdc"; rounded(g, left, y, w, high, px * 0.36); g.fill();
          g.fillStyle = "#16262e"; g.fillText(it, left + px * 0.6, y + high * 0.5 + px * 0.35);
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
