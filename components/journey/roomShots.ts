import type { RoomSheet } from "./photo";

/** Photographs of the empty room, two to a row on one sheet, and where each was taken from; see docs/photographs.md. */
export const ROOM_SHEET: RoomSheet = {
  image: "/journey/room/walls.webp",
  small: "/journey/room/walls-s.webp",
  dusk: "/journey/room/walls-dusk.webp",
  duskSmall: "/journey/room/walls-dusk-s.webp",
  shots: [
    { p: [0, 1.62, 0.35], q: [-0.052336, 0, 0, 0.998629], fov: 68 },
    { p: [0, 1.62, -5.2], q: [0, 0.999048, 0.043619, 0], fov: 68 },
    { p: [0.3, 1.6, -2.9], q: [-0.030844, 0.706434, 0.030844, 0.706434], fov: 68 },
    { p: [-0.3, 1.6, -2.9], q: [-0.030844, -0.706434, -0.030844, 0.706434], fov: 68 },
    { p: [0.35, 2.85, -3.05], q: [-0.700909, 0, 0, 0.71325], fov: 68 },
    { p: [0, 1.8, -4.55], q: [-0.258819, 0, 0, 0.965926], fov: 60, above: 0.7 },
  ],
};
