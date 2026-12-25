import type { Localized } from "./types";

/* Copy and casting for the 3D walk that opens the home page. */

export interface JourneyStop {
  id: "valley" | "city" | "signal" | "room" | "sky";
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

export const journeyStops: [JourneyStop, JourneyStop, JourneyStop, JourneyStop, JourneyStop] = [
  {
    id: "valley",
    name: { en: "Lantern Valley" },
    action: { en: "Break the block" },
    line: {
      en: "Three blocks glow in the clearing. Tap them.",
    },
    projects: [
      { slug: "jjr-transportation", image: shot("jjr-transportation"), small: small("jjr-transportation"), glow: "#ff6a3d" },
      { slug: "hirara", image: strip("hirara"), small: small("hirara"), glow: "#35d0c0" },
      { slug: "davr-group", image: shot("davr-group"), small: small("davr-group"), glow: "#f2c14e" },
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
      { slug: "8iz", image: strip("8iz"), small: small("8iz"), glow: "#bfe4ff" },
      { slug: "convertboost-ai", image: shot("convertboost-ai"), small: small("convertboost-ai"), glow: "#bfe4ff" },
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
      en: "The signal comes from my workshop.",
    },
    projects: [
      { slug: "workers", image: shot("workers"), small: small("workers"), glow: "#ff7a5c" },
      { slug: "motionforge", image: shot("motionforge"), small: small("motionforge"), glow: "#4fd6cc" },
      { slug: "silk-road", image: shot("silk-road"), small: small("silk-road"), glow: "#f2c14e" },
    ],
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
    // Not on the scroll track: the resume from the desk flies there as a paper plane.
    id: "sky",
    name: { en: "Above the Clouds" },
    action: { en: "Write to me" },
    line: {
      en: "My resume, folded once more. Hold on.",
    },
    projects: [],
  },
];

/** What the plane writes above the clouds. */
export const journeySky: Localized = { en: "Let’s build it." };

/** Words printed on the tape in the last world. */
export const journeyTape: Localized<string[]> = {
  en: ["Websites", "Brand identity", "Ads", "Design", "On air"],
};

export const journeyCopy = {
  region: { en: "3D walk through selected projects" },
  loading: { en: "Building the world" },
  scroll: { en: "Scroll to walk" },
  skip: { en: "Skip the walk" },
  hits: { en: "taps left" },
  open: { en: "Look closer" },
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
  /** The way out by paper plane, and what waits at its end. */
  fly: { en: "Got a project?" },
  flyHint: { en: "Take the paper plane" },
  fold: { en: "Fold it and fly" },
  skipFlight: { en: "Skip the flight" },
  openTo: { en: "Got a project? I’m open." },
  openLine: { en: "Write me a line. It flies straight to me." },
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
