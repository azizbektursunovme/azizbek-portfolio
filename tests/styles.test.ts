import { createRequire } from "node:module";
import postcss from "postcss";
import { expect, it } from "vitest";

const unlayer = createRequire(import.meta.url)("../scripts/postcss-unlayer.cjs");

it("the finished stylesheet has no cascade layers: older browsers skip everything inside one", async () => {
  const { css } = await postcss([unlayer()]).process("@layer theme, base;@layer base{a{color:red}@layer deep{b{color:blue}}}@media print{@layer base{i{top:0}}}", { from: undefined });
  expect(css).not.toContain("@layer");
  expect(css.replace(/\s/g, "")).toBe("a{color:red}b{color:blue}@mediaprint{i{top:0}}");
});
