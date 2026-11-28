# Changelog

## [Unreleased]

- Enter in the document's find reaches every match, past the first 1,000.
- A date filter reads a day as its chips write it, "3 Mar 2026".
- A link to a repeated Markdown heading, such as #install-1, lands on it.
- Split charts net out negative amounts instead of dropping them.
- A Mermaid pie with many slices is drawn, its smallest folded into "Other".
- A select query that goes deeper than it can search says so instead of calling itself invalid.
- A folder dropped in Firefox, Safari or on Android says when only part of it opened.
- A response from the browser extension opens even when another extension posts to the app first.
- In VS Code, the preview follows its file when it's renamed.
- In VS Code, making a schema says when the data can't be read or the schema can't be written.
- New comparison examples: Payroll runs, API responses without rules, Pipeline config reordered.
- In files opened together, a change can be marked as expected too, kept by its place.
- Copy differences and `arbitrary-ui diff` list expected changes apart, with their reasons; notes show in a diff, and `report` lists them.
- In a diff, a change marked as expected, with its reason, isn't counted; any other change to that value is.
- A note on an item or a value, written from its menu, is kept in the aui file and shows on hover.
- Text without a file name shows as text instead of a YAML error. YAML is read by a `.yaml` name or a `%YAML` line.
- In VS Code, an unsaved new file reads as its language mode says.
- The setting “Save view changes at once” and the strip above the preview name what you changed as the view, not layout or tables.
- Text with braces and colons, such as a translation’s plural message, no longer shows as CSS.
- The Math example shows chemical formulas and the physics package's shorthand.
- A formula's `\pdv` takes the whole of what it differentiates: `\pdv{xy}{t}` no longer draws ∂y/∂t.
- A record is called an item, whether the table shows rows or cards.
- Messages that are full sentences end with a period.
- A network chart counts its links the same way, whether or not they carry a weight.
- A comparison says "unchanged" instead of "the same".
- English uses American spelling: the Colour-blind safe theme is now Color-blind safe, `color-blind-safe`.
- The command line answers to `aui` too, short for `arbitrary-ui`.
- A pattern of file names, such as `*.mp3` in an extension's manifest, reads as text, not as a sound or picture to open.
- One aui file beside the data holds its options and labels: `orders.aui.json`.
- In a comparison, a field's menu offers the rules that would let its differences pass, with how many, and Don't compare. Its tolerance can be typed.
- A comparison's Ignore… lists the rules on its fields, each with a way to take it away.
- A comparison offers to leave out fields that differ wherever they are compared, such as a request's id or time.
- In a comparison, a difference a rule lets pass shows faintly, and a note counts them.
- A comparison's rule for a field whose name is at several places goes only where it was set, unless you choose every place.
- In VS Code, workbooks (.xlsx) compare as they do in the web app.
- Save view works in a comparison: it asks which aui file keeps the rules, and remembers it for those files. A note says how many rules that file brings.
- In the web app, files picked together are compared with their own aui files, and an aui file picked with them keeps their rules.
- A comparison's tolerance can be a share of the larger number, `"1%"`, typed into Ignore… too; `relative` is gone.
- A folder's `aui.json` applies to every data file below it. "Data and settings, zipped" keeps each in its folder.
- In the web app, the aui file's tab is named after it, `orders.aui.json`, and labels are written there; the Labels tab is gone.
- "Save to hints" is now "Save view".
- In a comparison, a `compare` rule in one compared file's own aui file is an error that says where it belongs.
- On the command line, `--hints` is now `--options`, and `diff` reads the aui files beside the data.

## [0.1.0] - 2026-11-26

- The first version: open a data file and read it as a page, in the web app, in VS Code, in Chrome, from the command line, or in your own page with the `<arbitrary-ui>` tag.
- Reads JSON, JSONC, YAML, XML, CSV and TSV, Excel workbooks, logs and markdown, including files other tools break on.
- Values read as what they are: money, dates, sizes, durations, statuses, links and encoded data.
- Lists show as tables you can sort by several columns, filter, search, group, total, summarize and chart; drag across cells to pick them and copy them into a spreadsheet or a document.
- Search marks every occurrence of the words where they show and steps through them one at a time; in markdown, it goes to the words, not the whole block of text.
- Configs and translations compare side by side, two exports row by row.
- Hints, CSS, labels in other languages and a JSON Schema kept beside the data decide how it shows, and travel with it.
- Sound files, pictures and video open as players, formulas and diagrams in markdown are drawn.
- Nothing you open is uploaded; images and sounds on the web load only when you agree.
- The web app opens files and folders, works offline, and exports what you see as one page, a PDF, or the data with its settings.
- In VS Code, Open Preview to the Side shows a preview that follows the active file; Alt+click in it selects the value in the editor, and Compare in Preview combines several files or a folder.
- In Chrome, the side panel and a DevTools tab show the data a website loads, from the sites you allow.
- The `arbitrary-ui` command exports a data file as one page, infers a schema, and selects, searches and compares data, for scripts and agents.
- In English, Czech, Slovak and Ukrainian.
