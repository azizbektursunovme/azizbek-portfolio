/**
 * The logo: a mouse pointer made of two letters. The outline of the head is an A, its foot and tail are a T.
 * Drawn upright and turned by 25 degrees, tip at the top left. `whole` is the pointer without the gap between the letters.
 */
export const MARK = {
  width: 218,
  height: 307,
  a: "M2.4 .5L217.6 178.2L171.4 183.3L35.2 70.9L33.8 247.5L.1 279.6Z",
  t: "M76.6 159.6L122.3 154.5L158.9 184.7L118 189.3L162.8 285.4L117.5 306.5L72.7 210.4L42.9 238.8L43.3 191.4Z",
  whole: "M2.4 .5L217.6 178.2L118 189.3L162.8 285.4L117.5 306.5L72.7 210.4L.1 279.6Z",
} as const;

export const BRAND = { ink: "#0d0c0b", red: "#e5322d", sheet: "#ececea" } as const;
