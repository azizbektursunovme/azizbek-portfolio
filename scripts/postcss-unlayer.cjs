/*
 * Takes the @layer wrappers off the finished stylesheet. Tailwind writes its
 * layers in rising order anyway, so nothing changes in current browsers; those
 * that do not know layers (Safari before 15.4, Chrome and WebView before 99)
 * skip everything inside one and would show the pages without any styles.
 */
const LATE = /::backdrop|:focus-visible/;

module.exports = () => ({
  postcssPlugin: "unlayer",
  OnceExit(root) {
    const layers = [];
    root.walkAtRules("layer", (rule) => void layers.push(rule));
    // Innermost first: one may stand inside another.
    for (const rule of layers.reverse()) {
      if (rule.nodes) rule.replaceWith(rule.nodes);
      else rule.remove();
    }
    // A list of selectors is void as a whole for a browser that does not know one of them: Safari before 15.4 would lose
    // Tailwind's entire reset over ::backdrop, and hover states over :focus-visible. Those get a rule of their own.
    root.walkRules(LATE, (rule) => {
      const late = rule.selectors.filter((s) => LATE.test(s)), rest = rule.selectors.filter((s) => !LATE.test(s));
      if (!late.length || !rest.length) return;
      rule.cloneAfter({ selectors: late });
      rule.selectors = rest;
    });
  },
});
module.exports.postcss = true;
