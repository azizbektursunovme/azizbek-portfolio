import type { Shot } from "./photo";

/** Average colour (linear) of each surface tile. */
export const SKIN_MEAN = { asphalt: [0.2109, 0.2034, 0.1903], meadow: [0.1152, 0.131, 0.0385], concrete: [0.4996, 0.4893, 0.4638], brick: [0.2604, 0.1214, 0.0886] } satisfies Record<string, [number, number, number]>;
/** Sky and mountains, for the whole way. */
export const CITY_SKY: Shot = { image: "/journey/city/sky.webp", small: "/journey/city/sky-s.webp", p: [0, 1.72, 0], q: [0.190809, 0, 0, 0.981627], fov: 84 };
/** Where each photograph of the avenue was taken from; see docs/photographs.md. */
export const CITY_SHOTS: Shot[] = [
  { image: "/journey/city/c00.webp", small: "/journey/city/c00-s.webp", p: [0, 1.72, 0], q: [0, 0, 0, 1], fov: 78 },
  { image: "/journey/city/c01.webp", small: "/journey/city/c01-s.webp", p: [0, 1.72, -9.5], q: [0.049315, 0.038992, -0.001927, 0.99802], fov: 78 },
  { image: "/journey/city/c02.webp", small: "/journey/city/c02-s.webp", p: [-0.3385, 1.72, -19], q: [0.074854, 0.156042, -0.01186, 0.984839], fov: 78 },
  { image: "/journey/city/c03.webp", small: "/journey/city/c03-s.webp", p: [-0.9, 1.72, -28.5], q: [0.048376, -0.033052, 0.001602, 0.998281], fov: 78 },
  { image: "/journey/city/c04.webp", small: "/journey/city/c04-s.webp", p: [-0.2592, 1.72, -38], q: [0.04934, -0.162501, 0.008136, 0.98544], fov: 78 },
  { image: "/journey/city/c05.webp", small: "/journey/city/c05-s.webp", p: [0.448, 1.72, -48], q: [0.048553, 0.067832, -0.003305, 0.996509], fov: 78 },
  { image: "/journey/city/c06.webp", small: "/journey/city/c06-s.webp", p: [-1.1621, 1.72, -57.5], q: [0.047255, 0.026835, -0.00127, 0.998521], fov: 78 },
  { image: "/journey/city/c07.webp", small: "/journey/city/c07-s.webp", p: [-1.7, 1.72, -67], q: [0.101232, 0.12601, -0.012927, 0.986766], fov: 78 },
  { image: "/journey/city/c08.webp", small: "/journey/city/c08-s.webp", p: [-1.7, 1.72, -77], q: [0.067087, 0.02909, -0.001957, 0.997321], fov: 78 },
  { image: "/journey/city/c09.webp", small: "/journey/city/c09-s.webp", p: [-1.5431, 1.72, -87], q: [0.046784, -0.068742, 0.003227, 0.996532], fov: 78 },
  { image: "/journey/city/c10.webp", small: "/journey/city/c10-s.webp", p: [-0.1115, 1.72, -97.5], q: [0.047336, -0.005571, 0.000264, 0.998863], fov: 78 },
  { image: "/journey/city/c11.webp", small: "/journey/city/c11-s.webp", p: [0, 1.72, -107.5], q: [0.02373, 0, 0, 0.999718], fov: 78 },
];
