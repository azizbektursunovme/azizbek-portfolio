import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import Button from "@/components/ui/Button";
import Tag from "@/components/ui/Tag";
import Container from "@/components/ui/Container";
import { navItems } from "@/data/nav";
import { profile } from "@/data/profile";
import { tr } from "@/lib/localize";

describe("Button", () => {
  test("external links open in a new tab safely", () => {
    const html = renderToStaticMarkup(
      h(Button, { href: "https://hirara.uz", variant: "ghost", external: true, children: "Visit site" }),
    );
    expect(html).toContain('href="https://hirara.uz"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  test("internal links stay in the tab", () => {
    const html = renderToStaticMarkup(h(Button, { href: "#work", variant: "primary", children: "See work" }));
    expect(html).toContain('href="#work"');
    expect(html).not.toContain("_blank");
    expect(html).toContain("See work");
  });
});

describe("Tag and Container", () => {
  test("render children", () => {
    expect(renderToStaticMarkup(h(Tag, null, "Next.js"))).toContain("Next.js");
    expect(renderToStaticMarkup(h(Container, null, "x"))).toContain("x");
  });
});

describe("navItems", () => {
  test("are the ways to reach the owner, in order, straight from the profile", () => {
    expect(navItems.map((n) => [tr(n.label, "en"), n.href])).toEqual([
      ["Telegram", profile.telegram],
      ["Instagram", profile.instagram],
      ["LinkedIn", profile.linkedin],
      ["Email", `mailto:${profile.email}`],
    ]);
  });
});
