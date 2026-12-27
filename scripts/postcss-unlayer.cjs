/*
 * Takes the @layer wrappers off the finished stylesheet. Tailwind writes its
 * layers in rising order anyway, so nothing changes in current browsers; those
 * that do not know layers (Safari before 15.4, Chrome and WebView before 99)
 * skip everything inside one and would show the pages without any styles.
 */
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
  },
});
module.exports.postcss = true;
