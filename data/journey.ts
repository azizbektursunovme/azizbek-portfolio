import { corridor } from "./corridor";
import type { Localized } from "./types";

/* Copy and casting for the 3D walk that opens the home page. */

export interface JourneyStop {
  id: "valley" | "city" | "signal" | "corridor" | "room" | "sky";
  name: Localized;
  /** What to do with the thing that hides a project. */
  action: Localized;
  /** Shown while the visitor walks. */
  line: Localized;
  /** Replaces `line` at the far end of the last world. */
  coda?: Localized;
  /** `small`: the same picture 900 px wide, for ordinary devices. */
  projects: { slug: string; image: string; small: string; glow: string }[];
}

const shot = (slug: string) => `/work/${slug}/desktop-full.webp`;
/** Projects with several screenshots, stacked into one strip the screen can scroll through. */
const strip = (slug: string) => `/journey/${slug}.webp`;
const small = (slug: string) => `/journey/s/${slug}.webp`;

export const journeyStops: [JourneyStop, JourneyStop, JourneyStop, JourneyStop, JourneyStop, JourneyStop] = [
  {
    id: "valley",
    name: { en: "Lantern Valley" },
    action: { en: "Break the block" },
    line: {
      en: "Three blocks glow in the clearing. Tap them.",
    },
    projects: [
      { slug: "workers", image: shot("workers"), small: small("workers"), glow: "#ff6a3d" },
      { slug: "hirara", image: strip("hirara"), small: small("hirara"), glow: "#35d0c0" },
      { slug: "zandn", image: shot("zandn"), small: small("zandn"), glow: "#f2c14e" },
    ],
  },
  {
    id: "city",
    name: { en: "The Green Avenue" },
    action: { en: "Tear off the ivy" },
    line: {
      en: "Everyone left. The screens still have power.",
    },
    projects: [
      { slug: "fragrise", image: shot("fragrise"), small: small("fragrise"), glow: "#bfe4ff" },
      { slug: "8iz", image: shot("8iz"), small: small("8iz"), glow: "#bfe4ff" },
      { slug: "gfs-group", image: shot("gfs-group"), small: small("gfs-group"), glow: "#bfe4ff" },
    ],
  },
  {
    id: "signal",
    name: { en: "Behind the Glass" },
    action: { en: "Turn the dial" },
    line: {
      en: "Three sets have lost their channel. Tune them in.",
    },
    coda: {
      en: "The signal comes in by wire. Follow it.",
    },
    projects: [
      { slug: "resepio", image: shot("resepio"), small: small("resepio"), glow: "#ff7a5c" },
      { slug: "ai-agent-laboratory", image: shot("ai-agent-laboratory"), small: small("ai-agent-laboratory"), glow: "#4fd6cc" },
      { slug: "xarajat", image: shot("xarajat"), small: small("xarajat"), glow: "#f2c14e" },
    ],
  },
  {
    // What hangs in it is in corridor.ts.
    id: "corridor",
    name: { en: "Inside the Wire" },
    action: { en: "Look closer" },
    line: {
      en: "One quarter turn, one more project. Tap it to open.",
    },
    coda: {
      en: "The far end opens into my workshop.",
    },
    projects: corridor,
  },
  {
    // What stands in it is in room.ts.
    id: "room",
    name: { en: "The Workshop" },
    action: { en: "Look inside" },
    line: {
      en: "This is where the signal comes from. Walk anywhere, open anything.",
    },
    coda: {
      en: "Write to me: my contacts are on the phone on the desk.",
    },
    projects: [],
  },
  {
    // Not on the scroll track: a door in the workshop leads to an aeroplane.
    id: "sky",
    name: { en: "Above the Clouds" },
    action: { en: "Write to me" },
    line: {
      en: "Fasten your seat belt.",
    },
    projects: [],
  },
];

/** Words printed on the tape in the last world. */
export const journeyTape: Localized<string[]> = {
  en: ["Websites", "Brand identity", "Ads", "Design", "On air"],
};

export const journeyCopy = {
  region: { en: "3D walk through selected projects" },
  loading: { en: "Building the world" },
  scroll: { en: "Scroll to walk" },
  swipe: { en: "Swipe up to walk" },
  /** Only offered where the walk runs too slowly. */
  skip: { en: "See it in pictures" },
  hits: { en: "taps left" },
  open: { en: "Look closer" },
  /** Looking aside in the worlds before the workshop. */
  sweepMouse: { en: "Drag left or right to look around" },
  sweepTouch: { en: "Swipe left or right to look around" },
  left: { en: "Turn left to the next site" },
  right: { en: "Turn right to the next site" },
  worlds: { en: "Worlds" },
  close: { en: "Keep walking" },
  caseStudy: { en: "Read the case" },
  live: { en: "Open the live site" },
  soon: { en: "Launching soon" },
  heavy: {
    en: "The 3D walk is running slowly on this device.",
  },
  next: { en: "Next" },
  prev: { en: "Previous" },
  back: { en: "Back to the room" },
  /** The same on a card with little room. */
  backShort: { en: "Back" },
  /** Under an opened site. */
  readMouse: { en: "Scroll to look through the site" },
  readTouch: { en: "Swipe up to look through the site" },
  /** The same, where there is another site beside it. */
  asideMouse: { en: "Scroll to look through the site, drag sideways for the next one" },
  asideTouch: { en: "Swipe up to read, sideways for the next site" },
  /** The button that ends the scrolling in the workshop. */
  steer: { en: "Take control" },
  steerMouse: { en: "Walk with W A S D or the mouse" },
  steerTouch: { en: "One thumb walks, the other looks" },
  stick: { en: "Walking stick: push it the way you want to go" },
  /** How to get about in the workshop; each line goes once it has been done. */
  turnMouse: { en: "Look around: drag with the mouse" },
  turnTouch: { en: "Look around: drag with a finger" },
  walkMouse: { en: "Walk: click the floor, or W A S D" },
  walkTouch: { en: "Walk: the stick, or tap the floor" },
  openThing: { en: "Open: click any object" },
  openTouch: { en: "Open: tap any object" },
  /** In the chair. */
  seated: { en: "Look around: drag, and the chair turns with you" },
  rise: { en: "Stand up" },
  /** The way out by aeroplane, and what waits at its end. */
  fly: { en: "Got a project?" },
  flyHint: { en: "Board the plane" },
  introAsk: { en: "Just a cursor?" },
  introSkip: { en: "Skip intro" },
  skipFlight: { en: "Skip the flight" },
  openTo: { en: "Got a project? Come aboard." },
  openLine: { en: "I’m open to new work: websites, brand identities and the ads that sell them." },
  email: { en: "Email" },
  write: { en: "Write to me" },
  toLabel: { en: "To" },
  to: { en: "Launch" },
  seatLabel: { en: "Seat" },
  land: { en: "Back to the workshop" },
  again: { en: "Walk it again" },
  /** The entrance. */
  ready: { en: "Are you ready?" },
  yes: { en: "Yes, let me in" },
  yesHint: { en: "Click, or press Y" },
  wait: { en: "Building the world" },
  granted: { en: "Access granted" },
  soundOn: { en: "Turn sound on" },
  soundOff: { en: "Turn sound off" },
  calm: { en: "Your device asks for less motion, so nothing here moves until you say yes." },
} satisfies Record<string, Localized>;
