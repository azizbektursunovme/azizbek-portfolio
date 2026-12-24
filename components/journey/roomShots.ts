import type { Shot } from "./photo";

/** Photographs of the empty room, two to a row on one sheet, and where each was taken from. */
export const ROOM_SHEET: { image: string; small: string; shots: Omit<Shot, "image" | "small">[] } = { image: "/journey/room/walls.webp", small: "/journey/room/walls-s.webp", shots: [] };
