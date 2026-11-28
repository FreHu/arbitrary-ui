# Math

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)). It draws formulas written in TeX inside markdown.

## Formulas in markdown

It reads formulas the way GitHub, GitLab, Obsidian, Jupyter and Pandoc write them:

- `$\pi r^2$` inside a line.
- ``$`\pi r^2`$``, GitLab's form, which GitHub also reads.
- `$$E = mc^2$$` inside a line, displayed on its own line.
- A block between two `$$` lines, or a fenced block of `math`, displayed.

A single `$` only starts a formula when it is followed by no space. The closing `$` must have no space before it and no digit after it. That way "it costs $5 and $10" stays text. This is Pandoc's rule, and GitHub follows it. `\$` is a plain dollar sign.

[Temml](https://temml.org) (MIT) draws each formula as MathML:

- The browser lays it out, and screen readers read it.
- The TeX stays in it as an annotation.
- TeX it can't read shows as written, underlined, and its tooltip says so.
- Chemical formulas and units (`\ce{2H2 + O2 -> 2H2O}`, `\pu{-286 kJ/mol}`, the mhchem package's) and the physics package's shorthand (`\dv`, `\pdv`, `\ket`, `\curl`) draw too.
- `\href` and the other commands that make links or load anything are left out.

Without the plugin, formulas stay as written. `$…$` stays text, and math blocks show as code under the caption "Formula".

`\(…\)` and `\[…\]` aren't read. In markdown, `\(` is an escaped bracket, so its backslash is gone before a formula could be found.
