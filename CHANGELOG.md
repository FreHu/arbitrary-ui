# Changelog

## [Unreleased]

### Everywhere

- In the Color-blind safe theme, function names and true or false in highlighted code meet AA contrast on a code block too.
- Picking rows no longer makes them taller, and each checkbox sits on its row's first line. The row the keyboard is on is outlined more quietly; its cell keeps a clear box. Column headings sit at the top of the heading row.
- A box that scrolls shows its scrollbar, thin and faint, instead of an empty strip until the pointer is over it.
- On a narrow page, a markdown file's Contents stays at the top as you scroll; picking a heading folds it and shows the heading just under it.
- A column's menu opened from its filter's More no longer offers Filter again.
- A column's Sort fits on one line: Asc, Desc and an icon that clears it.
- A comparison's column no longer offers a graph, histogram or scatter of the values compared.
- One `columns` option orders, picks and works out a table's columns: `"..."` in it stands for the rest, so `["id", "..."]` puts id first. `order` and `add` are gone, and the aui file says what to write instead.
- A min or max total is for numbers and dates; on a text column it shows nothing.
- A key written twice in one object is marked beside it, saying how many times, instead of in a strip above the document.
- A file that doesn't read shows nothing of the file open before it; only an edit that breaks the same file keeps its last view.

### Web app

- Opening one example after another no longer flashes an error for a moment.
- A file too complex to read shows as its text, saying so, as in VS Code, instead of an error.
- Make from the data in the Schema tab shows a bar only for values the schema leaves out as likely mistakes.
- The editor's hover text wraps instead of running across the page.
- An empty aui file or CSS tab says what it is for and offers first options that name the file's own fields, instead of a sample about other data.
- A markdown file's outline toggle no longer sticks out of the preview and makes it scroll sideways.

### VS Code

- The extension's page on the Marketplace, and in VS Code's Extensions view, shows its pictures.

### Browser extension

- The extension has its own icon in the toolbar and on the extensions page.

## [0.2.0] - 2026-11-28

### Everywhere

- License keys: the line under exported pages, the web app's status bar and VS Code's while a preview is open say Free, or the company a key names. A key goes into the web app's settings or VS Code's `arbitraryUi.licenseKey`, or beside a self-hosted copy for everyone; in the `<arbitrary-ui>` tag it lets the brand attributes change the line, on the sites the key names. A line in the web app says once who the free license covers. The free version does not take away any features.
- One aui file beside the data holds its options and labels: `orders.aui.json`. "Save to hints" is now "Save view".
- A folder's `aui.json` applies to every data file below it. "Data and settings, zipped" keeps each in its folder.
- Save view writes a chart measure of one currency as its column and currency.
- Amounts in several currencies get a total and a chart per currency, in groups too.
- A CSV row's fields past the header show in extra columns.
- A CSV with rows shorter than its header, or with no rows, opens as a table.
- A $ref to another file in the opened folder opens what it points to, and the Diagram tells broken references from other files.
- Long lists of numbers and tuples show the rest on a click.
- A music block plays songs from web links once you agree.
- A sound that doesn't play says why, in its caption's and the status bar's tooltip.
- A video that doesn't play says why: not there, unreadable, no decoder or damaged.
- A gallery picture that doesn't show says why, and HEIC or TIFF shows its preview.
- Creating a linked file that fails says why, and one made meanwhile just opens.
- Enter in the document's find reaches every match, past the first 1,000.
- A date filter reads a day as its chips write it, "3 Mar 2026".
- A link to a repeated Markdown heading, such as #install-1, lands on it.
- Split charts net out negative amounts instead of dropping them.
- A Mermaid pie with many slices is drawn, its smallest folded into "Other".
- A network chart counts its links the same way, whether or not they carry a weight.
- A select query that goes deeper than it can search says so instead of calling itself invalid.
- A note on an item or a value, written from its menu, is kept in the aui file and shows on hover.
- Text without a file name shows as text instead of a YAML error. YAML is read by a `.yaml` name or a `%YAML` line.
- Text with braces and colons, such as a translation’s plural message, no longer shows as CSS.
- A pattern of file names, such as `*.mp3` in an extension's manifest, reads as text, not as a sound or picture to open.
- The Colour-blind safe theme is now Color-blind safe: in options and the tag, `color-blind-safe`.
- In a comparison, a field's menu offers the rules that would let its differences pass, with how many, and Don't compare. Its tolerance can be typed.
- A comparison's Ignore… lists the rules on its fields, each with a way to take it away.
- A comparison offers to leave out fields that differ wherever they are compared, such as a request's id or time.
- In a comparison, a difference a rule lets pass shows faintly, and a note counts them.
- A comparison's rule for a field whose name is at several places goes only where it was set, unless you choose every place.
- A comparison's tolerance can be a share of the larger number, `"1%"`, typed into Ignore… too; `relative` is gone.
- In files opened together, a change can be marked as expected too, kept by its place.
- In a diff, a change marked as expected, with its reason, isn't counted; any other change to that value is.
- Copy differences and `arbitrary-ui diff` list expected changes apart, with their reasons; notes show in a diff, and `report` lists them.
- Save view works in a comparison: it asks which aui file keeps the rules, and remembers it for those files. A note says how many rules that file brings.
- In a comparison, a `compare` rule in one compared file's own aui file is an error that says where it belongs.

### Web app

- What's new is a tile on the home page, marked while it holds changes you haven't seen.
- Ctrl- and Cmd-click on a file in Files open it.
- Files picked together are compared with their own aui files, and an aui file picked with them keeps their rules.
- The aui file's tab is named after it, `orders.aui.json`, and labels are written there; the Labels tab is gone.
- A folder dropped in Firefox, Safari or on Android says when only part of it opened.
- New comparison examples: Payroll runs, API responses without rules, Pipeline config reordered.
- The Math example shows chemical formulas and the physics package's shorthand.

### VS Code

- Save view on a new, unsaved file saves the file first.
- An unsaved new file reads as its language mode says.
- The preview follows its file when it's renamed.
- Making a schema says when the data can't be read or the schema can't be written.
- Workbooks (.xlsx) compare as they do in the web app.

### Browser extension

- A response from the extension opens in the web app even when another extension posts to it first.

### Command line

- `arbitrary-ui --version` prints the version.
- The command answers to `aui` too, short for `arbitrary-ui`.
- `--hints` is now `--options`, and `diff` reads the aui files beside the data.

### Site

- The site and the web app moved to ui.arbitrary.one; exported pages link there.
- The site has a privacy policy, linked from its footer.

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
