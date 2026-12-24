import type { Shot } from "./photo";

/** Average colour (linear) of each surface tile. */
export const SKIN_MEAN = { asphalt: [0.2, 0.2, 0.2], meadow: [0.1, 0.12, 0.05], concrete: [0.4, 0.4, 0.4], brick: [0.25, 0.12, 0.08] } satisfies Record<string, [number, number, number]>;
/** Sky and mountains, for the whole way. */
export const CITY_SKY: Shot = { image: "/journey/city/sky.webp", small: "/journey/city/sky-s.webp", p: [0, 1.72, 0], q: [0.190809, 0, 0, 0.9816272], fov: 84 };
/** Where each photograph of the avenue was taken from. While there are none, the city is drawn as before. */
export const CITY_SHOTS: Shot[] = [];
