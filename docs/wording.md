# Wording

How to word any text a reader sees: the UI, `CHANGELOG.md` and the store pages. Commit subjects have rules of their own ([AGENTS.md](../AGENTS.md#commits)). How a message is written in the catalogs, its placeholders and plurals, is in [AGENTS.md](../AGENTS.md#the-uis-words). How to write a doc is [at the end](#writing-a-doc).

- **Say what is there and what happens.** "Data files", not "JSON files", when YAML + CSV open too. Tooltip says the consequence: "Saving writes your version over the one on disk".
- **The reader's words, not ours.**
  - no implementation terms ("Project column", "Locale"): say what reader gets ("Show as columns", "Language").
  - formats keep their names, in capitals: JSON, CSV, JWT, URL, HTML.
- **No positions.** Layout moves: "into the editor", never "on the left".
- **Label is short; tooltip adds what it can't**: scope, consequence, shortcut ("Find in document (Ctrl+F)"). A shortcut goes in parentheses: a touch screen drops it there ([packages/core/AGENTS.md](../packages/core/AGENTS.md)).
  - tooltip repeating the label goes. text that may be cut takes `{@attach whenCut()}` (`tooltip.svelte.ts`): its whole, only while it is cut.
  - text already written beside it is no tooltip either: a key's description shows on hover only while its line under the row is hidden or closed.
  - control whose visible text + `aria-expanded` already say everything gets no tooltip.
- **Name the object only where nothing else does**: icon-only button that can appear several times on a page, named by what makes it unique, title quoted: "Close “Area against price”". Elsewhere generic verb.
- **Errors say what went wrong + what to do next**: "Skipped orders.csv: couldn't read it". No "please", no exclamation marks, no "successfully".
- **As written, as shown**: a value "as written" is what the data file says (`1234`, `P`); "as shown" is what the page makes of it (`1,234`, `Paid`). Not "raw", "the value itself", or the term with an actor swapped in ("as the data holds it", "as the file writes it", "as the table shows it"): name the place instead ("as written in the link", "as shown in the preview"). A file or a text never acts: not "a key the file writes twice" or "written back as the file does", but "a key written twice in the file", "written back in the file's spelling". Where options match a value (`values`, `tones`, `filter`, comparisons, `link`), a number counts by its value: `1.50` and `1.5` are the same. "Formatted" only for number and date formatting.
- **Items, not rows**: a table shows its items as rows or as cards, so a record is an "item". "Row" only where it means a line: a CSV file's lines, a heatmap's or Markdown table's rows, the Table display's rows and what only it has (a `"detail"` column's line).
- **American spelling** in UI text, docs, comments and names ("color", "center", "analyze"). Third-party names keep theirs (`AnalyserNode`, chardet's `analyse`). Matching keys in other people's data takes both spellings (`colour` and `color`).
- **Final period** on a full sentence or several: banners, toasts, notes, errors, empty states, a tooltip that explains, the aui file's schema's descriptions. None on labels, buttons, menu items, headings, chips, placeholders, counts, screen-reader names, a one-phrase tooltip ("Hide this column") or a caption's facet. A translation ends as the English does.
- **Typography:** sentence case; straight apostrophes; quotation marks as each language prints them (“Other”, „Ostatní“); `…` (one character) ends a label that opens a picker or asks for more; `·` separates facets of a caption ("Piano roll · 12 notes · 0:30").
- **Each language reads as written in it**, not translated word for word. When Czech says it better, English follows.

## Writing a doc

- **A sentence stays only if its reader would do something differently for having read it.**
- start from what the reader wants to do, not from what the feature is.
- cut what the screen says when it happens, how it works inside, limits, numbers that change.
- a surprise stays only if it costs data, work or a wrong conclusion: a warning, at most one per section.
- say what must be on first (**Edit**). name a button exactly as on screen: check it in `en.yaml`.
- one example per feature. one fact in one doc, the others link to it.
- try it in the product before writing it: the code alone misleads.
- name the kind of thing, not every case ("logs", not each log format; "external links in the data", not images and sounds). the cases belong in aui-file.md and the other customizing docs, cli.md or the specs.
- README: what it is and what it's for, in a few cases a reader recognizes, each part in a line, links to each part's doc. short: no list of features. it changes only when a part's one-line summary does.
- user-facing docs never say "plugin": the reader always has them all. a plugin's own README is linked at the end of README's **Making it yours**.
