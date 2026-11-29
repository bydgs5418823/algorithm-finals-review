(function () {
  "use strict";

  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const escape = value => String(value).replace(/[&<>"']/g, char => entities[char]);

  function markup(tex, display, original) {
    const mode = display ? "display" : "inline";
    return '<span class="review-math review-math-' + mode + '" data-tex="' + escape(tex) + '">' +
      escape(original ?? tex) + '</span>';
  }

  function render(root) {
    if (!globalThis.katex) return;
    for (const node of root.querySelectorAll(".review-math[data-tex]")) {
      if (node.dataset.mathRendered !== undefined) continue;
      const original = node.textContent;
      try {
        globalThis.katex.render(node.dataset.tex, node, {
          displayMode: node.classList.contains("review-math-display"),
          trust: false,
          maxExpand: 500,
          maxSize: 25,
          strict: "error"
        });
        node.dataset.mathRendered = "true";
      } catch (error) {
        if (!(error instanceof globalThis.katex.ParseError)) throw error;
        node.textContent = original;
        node.dataset.mathRendered = "false";
      }
    }
  }

  globalThis.ReviewMath = Object.freeze({
    inline: (tex, original) => markup(tex, false, original),
    display: (tex, original) => markup(tex, true, original),
    render
  });
})();
