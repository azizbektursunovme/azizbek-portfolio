/*
 * Pictures, films and sounds under public/ keep their names when they are
 * replaced, so a browser would have to ask about every one of them each time.
 * The address therefore carries a fingerprint of the folder's contents
 * (next.config.ts works it out at build time): it may be kept for good, and a
 * changed file simply has another address.
 */
const SIZES = JSON.parse(process.env.ASSET_SIZES || "{}") as Record<string, number>;
const PRINTS = JSON.parse(process.env.ASSET_PRINTS || "{}") as Record<string, string>;

/** The address to fetch a file from: "/journey/city/c00.webp" becomes "/journey/city/c00.webp?v=1a2b3c4d". */
export function asset(path: string): string {
  const print = PRINTS[path.slice(0, path.lastIndexOf("/"))];
  return print && !path.includes("?") ? `${path}?v=${print}` : path;
}

/**
 * A file of plain numbers, such as a model. Hosts pack text on the way but not these, so a packed copy lies beside each
 * (scripts/pack.mjs), a third as long; next.config.ts tells the browser what it is. Should that word get lost on some
 * server, what arrives has the wrong length, and the plain file is fetched instead.
 */
export async function numbers(path: string, get: (url: string) => Promise<Response>): Promise<ArrayBuffer> {
  if (SIZES[path]) {
    const b = await get(asset(`${path}.br`)).then((r) => r.arrayBuffer()).catch(() => null);
    if (b?.byteLength === SIZES[path]) return b;
  }
  return (await get(asset(path))).arrayBuffer();
}
