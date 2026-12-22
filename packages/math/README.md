# Math

Formulas written in TeX inside markdown are drawn as formulas.

## Formulas in markdown

It reads formulas the way GitHub, GitLab, Obsidian, Jupyter and Pandoc write them:

- `$\pi r^2$` inside a line.
- ``$`\pi r^2`$``, GitLab's form, which GitHub also reads.
- `$$E = mc^2$$` inside a line, displayed on its own line.
- A block between two `$$` lines, or a fenced block of `math`, displayed.

Prices and placeholders stay text: `it costs $5 and $10`, `{$name}`, `$HOME`. What makes a formula is GitHub's rule:

- Before the first `$` stands a space, a `(`, markup such as `**`, or nothing.
- After the last `$` stands no letter, digit or `_`.
- A single `$` has no space inside it.
- The braces in it balance. `\{` and `\}` don't count.
- It doesn't reach into a code span.

`\$` is a plain dollar sign. ``$`…`$`` is a formula wherever it stands.

Each formula:

- The browser lays it out, and screen readers read it.
- The TeX stays in it as an annotation.
- TeX it can't read shows as written, its dollar signs too, underlined, and its tooltip says so.
- Chemical formulas and units (`\ce{2H2 + O2 -> 2H2O}`, `\pu{-286 kJ/mol}`, the mhchem package's) and the physics package's shorthand (`\dv`, `\pdv`, `\ket`, `\curl`) draw too.
- `\href` and the other commands that make links or load anything are left out.

`\(…\)` and `\[…\]` aren't read. In markdown, `\(` is an escaped bracket, so its backslash is gone before a formula could be found.
