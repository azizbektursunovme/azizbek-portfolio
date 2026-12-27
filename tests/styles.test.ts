import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import postcss, { type AcceptedPlugin } from "postcss";
import { describe, expect, it } from "vitest";
import config from "../postcss.config.mjs";

/** The steps the site's own stylesheet goes through, as Next.js reads them from the configuration. */
const steps = () => {
  const need = createRequire(path.join(process.cwd(), "package.json"));
  return Object.entries(config.plugins).map(([name, options]) => { const p = need(name); return (p.default ?? p)(options) as AcceptedPlugin; });
};

const finished = async (file: string) => {
  const from = path.join(process.cwd(), file);
  return (await postcss(steps()).process(readFileSync(from, "utf8"), { from })).root;
};

describe.each(["app/globals.css", "components/journey/journey.module.css", "components/journey/gate.module.css"])("%s, finished", (file) => {
  it("has no cascade layers: browsers from before 2022 skip everything inside one", async () => {
    const layers: string[] = [];
    (await finished(file)).walkAtRules("layer", (rule) => void layers.push(rule.params));
    expect(layers).toEqual([]);
  });
  it("mixes no selector that such browsers do not know with others: they would drop the whole list", async () => {
    const mixed: string[] = [];
    (await finished(file)).walkRules(/::backdrop|:focus-visible/, (rule) => { const late = rule.selectors.filter((s) => /::backdrop|:focus-visible/.test(s)).length; if (late < rule.selectors.length) mixed.push(rule.selector); });
    expect(mixed).toEqual([]);
  });
});
