/*
 * How much the device can carry. The probe runs once, before three.js is even
 * downloaded; the engine then measures real frames and moves down (or back up)
 * from here.
 */
export type Tier = "lite" | "low" | "mid" | "high";

export interface Quality {
  /** Which pictures and drawings a world takes. The lightest devices use the ones made for `low`. */
  tier: Exclude<Tier, "lite">;
  /** Old and small devices: no glow, smaller pictures, everything at its least from the first frame on. */
  lite?: boolean;
  /** Least time between two frames, ms. A phone with a 120 Hz screen only gets hot from every other one; 60, 90 and 100 Hz are left alone, also when a frame comes a little early. */
  gap?: number;
  /** Density of grass, leaves and particles. */
  detail: number;
  /** Most pixels per frame the 3D is ever drawn with, and the fewest it may fall to. */
  maxPixels: number;
  minPixels: number;
  /** Pixel density of the canvas itself, which never drops: a smaller picture is enlarged to it with care. */
  dpr: number;
  /** Pixels drawn per pixel shown while standing still, where there is power for it: edges come out smooth. */
  over: number;
  samples: number;
  shadow: number;
  ao: number;
  rays: number;
  bloomShift: number;
  mirror: number;
  /** Full-width project captures, or the 900 px ones. */
  fullScreens: boolean;
  /** Every world of the walk stays in memory once it is built, however many there are. Otherwise only the one the visitor is in and the one ahead. */
  keepAll: boolean;
}

const LOW: Quality = { tier: "low", gap: 9.3, detail: 0.42, maxPixels: 1500 * 1000, minPixels: 460 * 780, dpr: 2, over: 1.4, samples: 2, shadow: 1024, ao: 0, rays: 0, bloomShift: 2, mirror: 0, fullScreens: false, keepAll: false };
export const QUALITY: Record<Tier, Quality> = {
  high: { tier: "high", detail: 1, maxPixels: 3840 * 2160, minPixels: 1600 * 900, dpr: 2, over: 2, samples: 4, shadow: 4096, ao: 12, rays: 28, bloomShift: 1, mirror: 1024, fullScreens: true, keepAll: true },
  mid: { tier: "mid", detail: 0.6, maxPixels: 2560 * 1600, minPixels: 1180 * 664, dpr: 2, over: 1.8, samples: 4, shadow: 2048, ao: 8, rays: 14, bloomShift: 1, mirror: 512, fullScreens: false, keepAll: true },
  low: LOW,
  lite: { ...LOW, lite: true, detail: 0.24, maxPixels: 960 * 640, minPixels: 300 * 480, dpr: 1.5, over: 1, samples: 0, shadow: 512 },
};

/** none: no WebGL2. software: WebGL2 without a graphics chip, far too slow to walk in. */
export type Gpu = "none" | "software" | "gpu";

export const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
/** Chips of phones, tablets and laptops from before about 2018, and the smallest of the newer ones. */
const WEAK = /adreno \(tm\) ([2-4]\d\d|50\d|51[0-2])\b|mali-(4|t|g3|g5[12]\b)|powervr|videocore|tegra|intel.{0,6}(\bhd graphics(?! (5[2-9]|6[1-9])\d)|gma)/i;
const STRONG = /nvidia|geforce|quadro|\brtx\b|\bgtx\b|radeon (rx|pro)|\barc\b|apple m\d/i;

export function classify(renderer: string | null): Gpu {
  if (renderer === null) return "none";
  return SOFTWARE.test(renderer) ? "software" : "gpu";
}

/** Which tier to start from; the engine corrects it if need be. Unknown hardware is taken for ordinary, never for strong. */
export function pickTier(o: { renderer: string; touch: boolean; width: number; cores?: number; memory?: number }): Tier {
  const cores = o.cores ?? 8, memory = o.memory ?? 8;
  if (WEAK.test(o.renderer) || memory <= 2 || cores <= 2) return "lite";
  if (o.touch || o.width < 768) return "low";
  if (STRONG.test(o.renderer)) return cores >= 6 && memory >= 8 ? "high" : "mid";
  return cores <= 4 || memory <= 4 ? "low" : "mid";
}

/** ?3d=1 (or low, mid, high) walks even where the probe advises against it; ?3d=0 never does. */
export function forced(search: string): { on?: boolean; tier?: Tier } {
  const v = new URLSearchParams(search).get("3d");
  if (v === null) return {};
  if (v === "0") return { on: false };
  return { on: true, tier: v === "lite" || v === "low" || v === "mid" || v === "high" ? v : undefined };
}

/**
 * Reads the graphics chip's name with one throwaway context. Kept free of
 * imports and helpers: JourneySection inlines this very function in the HTML,
 * so the page knows its layout before first paint.
 */
export function readRenderer(): string | null {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return null;
    const x = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || "");
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    return name;
  } catch {
    return null;
  }
}

/** Whether this visit walks at all: the same rule the inline script applies. */
export function walks(gpu: Gpu, search: string, off: boolean): boolean {
  const f = forced(search);
  if (gpu === "none" || f.on === false) return false;
  return f.on === true || (gpu !== "software" && !off);
}

let known: string | null | undefined;
/** The probe's answer, from the inline script when it ran, else measured now. */
export function renderer(): string | null {
  if (known === undefined) {
    const d = document.documentElement.dataset.gpu;
    known = d === undefined ? readRenderer() : d === "" ? null : d;
  }
  return known;
}
