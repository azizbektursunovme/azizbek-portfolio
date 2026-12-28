/** Tall posters for the ring light in the workshop, drawn by scripts/stories.ts. All of them are about own work. */
export interface Story {
  id: string;
  /** The project it belongs to; none for the one about the author. */
  slug?: string;
  look: "red" | "ink" | "sheet";
  name: string;
  line: string;
  foot: string;
  /** A picture of the project on a phone, and how far down it stands. */
  screen?: string;
  top?: number;
}

export const stories: Story[] = [
  { id: "me", look: "red", name: "Azizbek Tursunov", line: "Got a project?", foot: "azizbektursunov.uz" },
  { id: "resepio", slug: "resepio", look: "sheet", name: "Resepio", line: "Answers day and night.", foot: "AI receptionist", screen: "/work/resepio/mobile-1.webp" },
  { id: "xarajat", slug: "xarajat", look: "ink", name: "Xarajat", line: "Your money in one chat.", foot: "Opens in Telegram", screen: "/work/xarajat/mobile-1.webp" },
  { id: "agents", slug: "ai-agent-laboratory", look: "red", name: "AI Agent Laboratory", line: "An office full of agents.", foot: "Teams of AI agents", screen: "/work/ai-agent-laboratory/mobile-1.webp" },
  { id: "8iz", slug: "8iz", look: "sheet", name: "8iz", line: "Put your own print on it.", foot: "Streetwear store", screen: "/work/8iz/mobile-1.webp" },
];
