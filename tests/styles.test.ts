import { createRequire } from "node:module";
import path from "node:path";
import postcss, { type AcceptedPlugin } from "postcss";
import { expect, it } from "vitest";
import config from "../postcss.config.mjs";

/** The steps the site's own stylesheet goes through, as Next.js reads them from the configuration. */
const steps = () => {
  const need = createRequire(path.join(process.cwd(), "package.json"));
  return Object.entries(config.plugins).map(([name, options]) => { const p = need(name); return (p.default ?? p)(options) as AcceptedPlugin; });
};

it("the finished stylesheet has no cascade layers: older browsers skip everything inside one", async () => {
  const { css } = await postcss(steps()).process("@import \"tailwindcss\"; @layer base { a { color: red } @layer deep { b { color: blue } } }", { from: path.join(process.cwd(), "app/globals.css") });
  expect(css).not.toContain("@layer");
  expect(css.replace(/\s/g, "")).toMatch(/a\{color:red;?\}/);
  expect(css.replace(/\s/g, "")).toMatch(/b\{color:blue;?\}/);
});
