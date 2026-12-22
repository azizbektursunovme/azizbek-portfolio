import type { Localized } from "./types";

/* Copy and casting for the 3D walk that opens the home page. */

export interface JourneyStop {
  id: "valley" | "city";
  name: Localized;
  /** What to do with the thing that hides a project. */
  action: Localized;
  /** Shown while the visitor walks. */
  line: Localized;
  projects: { slug: string; image: string; glow: string }[];
}

const shot = (slug: string) => `/work/${slug}/desktop-full.webp`;
/** Projects with several screenshots, stacked into one strip the screen can scroll through. */
const strip = (slug: string) => `/journey/${slug}.webp`;

export const journeyStops: [JourneyStop, JourneyStop] = [
  {
    id: "valley",
    name: { en: "Lantern Valley", ru: "Долина фонарей", uz: "Fonuslar vodiysi" },
    action: { en: "Break the block", ru: "Разбейте блок", uz: "Blokni buzing" },
    line: {
      en: "Three blocks glow in the clearing. Tap them.",
      ru: "На поляне светятся три блока. Нажмите на них.",
      uz: "Yalanglikda uchta blok yonib turibdi. Ustiga bosing.",
    },
    projects: [
      { slug: "jjr-transportation", image: shot("jjr-transportation"), glow: "#ff6a3d" },
      { slug: "hirara", image: strip("hirara"), glow: "#35d0c0" },
      { slug: "davr-group", image: shot("davr-group"), glow: "#f2c14e" },
    ],
  },
  {
    id: "city",
    name: { en: "The Green Avenue", ru: "Зелёный проспект", uz: "Yashil shohkoʻcha" },
    action: { en: "Tear off the ivy", ru: "Сорвите плющ", uz: "Pechakni yulib tashlang" },
    line: {
      en: "Everyone left. The screens still have power.",
      ru: "Все ушли. Экраны ещё работают.",
      uz: "Hamma ketgan. Ekranlar esa hali yoniq.",
    },
    projects: [
      { slug: "fragrise", image: shot("fragrise"), glow: "#bfe4ff" },
      { slug: "8iz", image: strip("8iz"), glow: "#bfe4ff" },
      { slug: "convertboost-ai", image: shot("convertboost-ai"), glow: "#bfe4ff" },
    ],
  },
];

export const journeyCopy = {
  region: { en: "3D walk through selected projects", ru: "3D-прогулка по избранным проектам", uz: "Tanlangan loyihalar boʻylab 3D sayohat" },
  loading: { en: "Building the world", ru: "Строим мир", uz: "Dunyo qurilmoqda" },
  scroll: { en: "Scroll to walk", ru: "Листайте, чтобы идти", uz: "Yurish uchun pastga aylantiring" },
  skip: { en: "Skip the walk", ru: "Пропустить прогулку", uz: "Sayohatni oʻtkazib yuborish" },
  hits: { en: "taps left", ru: "осталось нажатий", uz: "marta bosish qoldi" },
  open: { en: "Look closer", ru: "Рассмотреть", uz: "Yaqindan koʻrish" },
  close: { en: "Keep walking", ru: "Идти дальше", uz: "Yoʻlda davom etish" },
  caseStudy: { en: "Read the case", ru: "Читать кейс", uz: "Loyiha haqida" },
  live: { en: "Open the live site", ru: "Открыть сайт", uz: "Saytni ochish" },
  soon: { en: "Launching soon", ru: "Скоро запуск", uz: "Tez orada ishga tushadi" },
  start: { en: "Start the 3D walk", ru: "Начать 3D-прогулку", uz: "3D sayohatni boshlash" },
  calm: {
    en: "Your device asks for less motion, so the walk waits for you.",
    ru: "На вашем устройстве включено уменьшение движения, поэтому прогулка ждёт вас.",
    uz: "Qurilmangizda harakatni kamaytirish yoqilgan, shuning uchun sayohat sizni kutadi.",
  },
} satisfies Record<string, Localized>;
