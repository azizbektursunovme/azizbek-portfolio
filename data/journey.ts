import type { Localized } from "./types";

/* Copy and casting for the 3D walk that opens the home page. */

export interface JourneyStop {
  id: "valley" | "city" | "signal" | "room";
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

export const journeyStops: [JourneyStop, JourneyStop, JourneyStop, JourneyStop] = [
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
      { slug: "jjr-transportation", image: shot("jjr-transportation"), small: small("jjr-transportation"), glow: "#ff6a3d" },
      { slug: "hirara", image: strip("hirara"), small: small("hirara"), glow: "#35d0c0" },
      { slug: "davr-group", image: shot("davr-group"), small: small("davr-group"), glow: "#f2c14e" },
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
      { slug: "fragrise", image: shot("fragrise"), small: small("fragrise"), glow: "#bfe4ff" },
      { slug: "8iz", image: strip("8iz"), small: small("8iz"), glow: "#bfe4ff" },
      { slug: "convertboost-ai", image: shot("convertboost-ai"), small: small("convertboost-ai"), glow: "#bfe4ff" },
    ],
  },
  {
    id: "signal",
    name: { en: "Behind the Glass", ru: "По ту сторону экрана", uz: "Ekran ortida" },
    action: { en: "Turn the dial", ru: "Крутите ручку", uz: "Kanalni burang" },
    line: {
      en: "Three sets have lost their channel. Tune them in.",
      ru: "Три телевизора потеряли канал. Настройте их.",
      uz: "Uchta televizor kanalini yoʻqotgan. Sozlab bering.",
    },
    coda: {
      en: "The signal comes from Tashkent.",
      ru: "Сигнал идёт из Ташкента.",
      uz: "Signal Toshkentdan kelyapti.",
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
    name: { en: "The Workshop", ru: "Мастерская", uz: "Ustaxona" },
    action: { en: "Look inside", ru: "Заглянуть", uz: "Ichini koʻring" },
    line: {
      en: "This is where the signal comes from. Walk anywhere, open anything.",
      ru: "Сигнал идёт отсюда. Ходите где угодно, открывайте что угодно.",
      uz: "Signal shu yerdan chiqadi. Istalgan joyga yuring, istalgan narsani oching.",
    },
    coda: {
      en: "Write to me: my contacts are on the phone on the desk.",
      ru: "Напишите мне: контакты в телефоне на столе.",
      uz: "Menga yozing: aloqa stol ustidagi telefonda.",
    },
    projects: [],
  },
];

/** Words printed on the tape in the last world. */
export const journeyTape: Localized<string[]> = {
  en: ["Websites", "Brand identity", "Ads", "Tashkent", "On air"],
  ru: ["Сайты", "Айдентика", "Реклама", "Ташкент", "В эфире"],
  uz: ["Saytlar", "Brend uslubi", "Reklama", "Toshkent", "Efirda"],
};

export const journeyCopy = {
  region: { en: "3D walk through selected projects", ru: "3D-прогулка по избранным проектам", uz: "Tanlangan loyihalar boʻylab 3D sayohat" },
  loading: { en: "Building the world", ru: "Строим мир", uz: "Dunyo qurilmoqda" },
  scroll: { en: "Scroll to walk", ru: "Листайте, чтобы идти", uz: "Yurish uchun pastga aylantiring" },
  skip: { en: "Skip the walk", ru: "Пропустить прогулку", uz: "Sayohatni oʻtkazib yuborish" },
  hits: { en: "taps left", ru: "осталось нажатий", uz: "marta bosish qoldi" },
  open: { en: "Look closer", ru: "Рассмотреть", uz: "Yaqindan koʻrish" },
  worlds: { en: "Worlds", ru: "Миры", uz: "Dunyolar" },
  close: { en: "Keep walking", ru: "Идти дальше", uz: "Yoʻlda davom etish" },
  caseStudy: { en: "Read the case", ru: "Читать кейс", uz: "Loyiha haqida" },
  live: { en: "Open the live site", ru: "Открыть сайт", uz: "Saytni ochish" },
  soon: { en: "Launching soon", ru: "Скоро запуск", uz: "Tez orada ishga tushadi" },
  heavy: {
    en: "The 3D walk is running slowly on this device.",
    ru: "На этом устройстве 3D-прогулка идёт медленно.",
    uz: "3D sayohat bu qurilmada sekin ishlayapti.",
  },
  next: { en: "Next", ru: "Следующий", uz: "Keyingisi" },
  prev: { en: "Previous", ru: "Предыдущий", uz: "Oldingisi" },
  back: { en: "Back to the room", ru: "Назад в комнату", uz: "Xonaga qaytish" },
  /** How to get about in the workshop; each line goes once it has been done. */
  turnMouse: { en: "Look around: drag with the mouse", ru: "Осмотреться: тяните мышью", uz: "Atrofga qarash: sichqonchani bosib torting" },
  turnTouch: { en: "Look around: drag with a finger", ru: "Осмотреться: тяните пальцем", uz: "Atrofga qarash: barmogʻingiz bilan torting" },
  walkMouse: { en: "Walk: click the floor, or W A S D", ru: "Идти: щёлкните по полу или W A S D", uz: "Yurish: polga bosing yoki W A S D" },
  walkTouch: { en: "Walk: tap the floor", ru: "Идти: коснитесь пола", uz: "Yurish: polga bosing" },
  openThing: { en: "Open: click any object", ru: "Открыть: нажмите на предмет", uz: "Ochish: istalgan buyumga bosing" },
  start: { en: "Start the 3D walk", ru: "Начать 3D-прогулку", uz: "3D sayohatni boshlash" },
  calm: {
    en: "Your device asks for less motion, so the walk waits for you.",
    ru: "На вашем устройстве включено уменьшение движения, поэтому прогулка ждёт вас.",
    uz: "Qurilmangizda harakatni kamaytirish yoqilgan, shuning uchun sayohat sizni kutadi.",
  },
} satisfies Record<string, Localized>;
