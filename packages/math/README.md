# Math

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)): formulas in markdown, written in TeX, drawn as formulas.

## Formulas in markdown

As GitHub, GitLab, Obsidian, Jupyter and Pandoc write them:

- `$\pi r^2$` in a line. No space just inside the dollars, and no digit right after the closing one, so "it costs $5 and $10" stays text (Pandoc's rule, which GitHub follows). `\$` is a dollar.
- ``$`\pi r^2`$``, GitLab's form, which GitHub also reads.
- `$$E = mc^2$$` in a line, displayed on its own line.
- A block between two `$$` lines, or a fenced block of `math`, displayed.

Each is drawn as MathML by [Temml](https://temml.org) (MIT): the browser lays it out and screen readers read it, and the TeX stays in it as an annotation. TeX it can't read shows as written, underlined, saying so in its tooltip. `\href` and the other commands that make links or load anything are left out.

Without the plugin, formulas stay as written: `$…$` as text, math blocks as code under the caption "Formula".

`\(…\)` and `\[…\]` aren't read: in markdown `\(` is an escaped bracket, and its backslash is gone before a formula could be found.

## Inside

- `src/syntax.ts`: the micromark constructs that find formulas, written as code the viewer's plugin draws (`<code class="language-math">`).
- `src/core.ts`: that syntax, all a host without the viewer needs.
- `src/viewer.ts`, `src/Formula.svelte`: drawing them.
