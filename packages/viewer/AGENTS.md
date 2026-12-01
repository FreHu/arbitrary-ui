# packages/viewer

Shows a document as tables, charts, graphs, comparisons, for any host.

- importers: web app, VS Code preview, browser extension, command line, `<arbitrary-ui>` tag, exported pages. plugins build on it.
- almost everything in `src/render/` = flat folder of Svelte components, plain helpers, their specs.

front door: `src/Viewer.svelte`, takes `ViewerDoc` + `ViewerHost` (`src/types.ts`). Parses text, mounts `src/render/Preview.svelte`, which picks a view per value in `src/render/Value.svelte`. Exports by path: `@arbitrary-ui/viewer/render/Preview.svelte`, `@arbitrary-ui/viewer/settings.svelte`.

## Where things are

Entry + hosts (`src/`):

- mounting from outside Svelte: `mount.svelte.ts` (`mountViewer`, its handle).
- document already parsed, no parser shipped (exported pages): `ValueViewer.svelte`, `export/page.ts` (what an exported page carries), `export/fonts.ts` (font subsets inlined into it).
- where Alt+click or a reveal points in the text: `source.ts`.
- what a host passes in + gets back: `types.ts`. line under the document: `brand.ts`, `render/BrandLine.svelte` (the product's own line says whose license: `licensee` in the settings, else Free).
- reader's display settings + where kept: `settings.svelte.ts`. the fields, in sections: `render/DisplaySettingsFields.svelte`, which a host's settings page shows (the web app's) or `render/DisplaySettingsMenu.svelte` puts in a popup (the extension's panels). languages + number/date locales: `locales.ts`. color scheme + fonts attribute: `colorScheme.ts`.
- plugin hooks (value components, fences, object layouts): `plugins.ts`.
- document facts as data for agents (rows, totals, groups): `report.ts`.
- themes: `themes/*.theme.css`, loaded + described by `themes/index.ts`; theme's page colors `themes/page-variables.ts`; contrast + color-vision maths for specs `themes/vision.ts`.

Choosing a view (`src/render/`):

- per-document + per-value dispatch: `Preview.svelte`, `Value.svelte` (draws the first of core's `viewsOf` it has a component for), `Primitive.svelte` (one scalar: links, dates, colors, long text).
- characters a reader can't see, marked in values, keys + headings: `HiddenText.svelte` exports the `hiddenText` snippet (a snippet, not a component: a component per cell cost ~20 µs). HTML shown as a string (markdown, colored code): `markHiddenHtml` + `markTips` in `hidden-marks.ts`, which also holds what a mark says. looks in `hooks.css`.
- shapes: `ObjectView.svelte`, `ListView.svelte`, `PivotView.svelte`, `Outline.svelte` (text-like tree; its lines, open state and paging in `outline-model.svelte.ts`), `DocumentDiagram.svelte` (the Diagram pane; what its schema overlay says in `diagram-schema.ts`, matches + errors per box and row in `diagram-counts.ts`, a box's words in `diagram-text.ts`) + `structure-layout.ts` (its Structure mode: boxes per kind of object) + `data-layout.ts` (its Data mode: the objects themselves, references followed) + `GoToMenu.svelte` (where it starts, picked by name), `GraphView.svelte` + `graph-layout.ts`, `AriaTree.svelte`, `JsonDocument.svelte`, `DiffView.svelte`.
- forms a schema's `oneOf` offers: `VariantTabs.svelte`, `variants.ts`.

Tables:

- table itself: `TableView.svelte` (large; parts below), shared text + class names `table-view.ts`.
- columns step by step (data, pulled-up fields, converted money, options, reader's choices, column's kind from its first rows): `table-columns.ts`, `column-model.svelte.ts`.
  - wide tables render a window of columns: `column-window.ts`, `column-window.svelte.ts`.
  - an unpaged table (`pager: none`, Files' lists) renders a window of rows, those on screen, spacers holding the rest: `row-window.svelte.ts`. lines keyed by identity there, not by place; a reveal or the keys bring a line in through `showLine`.
  - which columns start hidden (rare, OData's own): `startsHidden` in `column-model.svelte.ts`, from `hiddenAtStart` (`table-columns.ts`: `rareColumns` + core's `odataColumns`, rare ones kept in a log).
  - pinned columns: `pins.svelte.ts` (offsets, and the classes + style a sticky cell carries: `attrs`).
  - column widths (dragged, set by the options, measured in a wide table, estimated before): `column-widths.svelte.ts`.
- rows (sort, filter, comparison marks): `row-view.svelte.ts`, `filters.svelte.ts`. selection: `selection.svelte.ts` (the tiles' too), a table's bar while selecting: `SelectionBar.svelte`; what a bar says + does with the picked rows (table + tiles): `SelectionCount.svelte` ("N of M selected"), `SelectionActions.svelte`. keys that move the cursor row or tile (table + tiles): `cursor-keys.ts`. what picking cells takes, what the picked block sums to, what a copy holds in each format: `picked-copy.ts`. paging: `Pager.svelte`, where its controls sit `pager-places.ts`, `context.ts` (paging settings). search: `table-search.svelte.ts`.
- filter UI: `FilterMenu.svelte` (column's filter), `FilterChips.svelte`. a day typed in the reader's order: `DateField.svelte` (its Up/Down step: `date-field.ts`). a number or date column's bars to drag a span across: `RangeBars.svelte`. a column's heading (name, marks, sort, funnel, strip, the edge to drag): `HeadCell.svelte`. strip under each heading (how the column's values divide up, a click filters): `ValueStrip.svelte` (its text, colors and quartile ticks: `value-strip.ts`), counted by `stripOf` in `filters.svelte.ts` over the filter menu's rows (`poolFor`). the line of tools above a table (search, columns, rows or cards, a tree's and a comparison's controls, filter chips): `TableToolbar.svelte`. header + cell menu: `table-menu.ts` (the sections), `ContextMenu.svelte`; which items a column's menus offer (right-click, filter footer, settings panel, the … menu, a group line, notes): `column-menu.ts`. which menu or panel a table has open, wired to its columns, rows and notes: `table-menus.svelte.ts`; the popups themselves, made only while one is open: `TablePopups.svelte`. a span of bars or a click in a strip becomes a filter in `strip-filter.ts`, for `ValueStrip` and `FilterMenu` alike. a column's settings panel (name, how its values read, its part in the table), from the same builders: `ColumnSettings.svelte`; how a field's values read, for a column or any field: `value-settings.ts`. an object's field (no column) right-clicked opens its own menu and panel, kept in `Preview` (`fieldMenu` in the settings), the innermost field winning over the table cell around it (`e.defaultPrevented`). host's commands on a row (its menu, its keys, a click on its link; table + tiles), on rows picked together (selection bar), and on a tree's group line (its menu, beside Expand all and Collapse all): `row-commands.ts` (`commandsOn`, `pickedOn` for a row keyed by number or key). a row's cell as a field to rename it in place: `RenameField.svelte`. a row's opened cell, or a comparison's whole row, on the line below it: `OpenedRow.svelte`. what a data cell shows and which cell of a row is open: `table-cells.svelte.ts`. cell contents: `cells.ts` (`cellTail`: the characters a cut value keeps after the …), `ellipsis.ts`, `RefLink.svelte`, `Chip.svelte`, `Sparkline.svelte`, `scale.ts` (color scales on number columns).
- what a table counts (filters the options set, totals, date groups), shared with `report.ts`: `table-figures.ts`. totals: `TotalsRow.svelte`, its tooltip `totalTitle` in `table-view.ts`. grouping: `GroupedTable.svelte`, `GroupToolbar.svelte`, its charts' data (measures per currency, spread, pie slices, stacked bars) from `group-charts.ts`. summary of every column (the … menu's Summarize columns): `ColumnSummary.svelte`, its rows from `column-summary.ts`. charts under a table: `TableCharts.svelte`, `table-charts.svelte.ts`, `scatter-points.ts`.
- a table split into rows: `SplitLine.svelte` (the line above it, back a step), `placeOf` on `TableView` (where a gathered row's cells sit). a diagram box's objects as a table: `BoxTable.svelte`.
- comparisons + diffs: `comparison.ts` (what is marked), `comparison-rules.svelte.ts`, `CompareMenu.svelte`, `CopyDifferences.svelte`, `DiffView.svelte`.
- save what reader changed to the aui file: `view-edits.ts` (the edits), `view-edits-offer.svelte.ts` (a view offers its edits), `SaveViewBar.svelte`.
- printing: `printing.svelte.ts` (a wide table fitted to the page: `PrintedTable`), `PrintedName.svelte`. maximizing: `maximize.ts`, `MaximizeButton.svelte`.

Charts:

- bars across or columns, histogram, box plot, line, scatter, candles, pie, heatmap: `BarChart.svelte`, `HistogramChart.svelte`, `BoxPlot.svelte`, `LineChart.svelte`, `ScatterChart.svelte`, `CandleChart.svelte`, `PieChart.svelte` (its slices, the tail folded into "Other", largest first: `pie-slices.ts`), `Heatmap.svelte`.
- shared maths + layout: `chart.svelte.ts` (axes, shares), `chart-rows.svelte.ts` (row-style charts), `bar-layout.ts` (a bar chart's geometry from plain numbers, text widths passed in), `canvas.ts`, `ChartRowText.svelte`. palette slot's color + where the neutral "Other" starts: `palette.ts` (`seriesVar`, `tailStart`); an overlay line's color: `overlayFill` in `chart.svelte.ts`.
- shared parts: `ChartTip.svelte`, `ChartMenu.svelte`, `PointerMenu.svelte`, `ChartCloseButton.svelte`, `ChartLegend.svelte` (what each color stands for: bars, lines, scatter, graphs), `ValueAxis.svelte` (value ticks + gridlines: candles, scatter, histogram).
- taking a chart along: `chart-image.ts` (SVG/PNG with title + legend), `svg-file.ts` (styles written onto the SVG), `csv-item.ts` (values as CSV: `headedRows` for a header and a line per item, `shareRows` for a pie's or treemap's shares, `stackRows` for bars and lines, `binRows` for a histogram's bins). a treemap's cells, a tree table's among them (`treeCells`): `treemap-cells.ts`. a sparkline's points, label and tooltip: `sparkline.ts`.

Markdown:

- `MarkdownDocument.svelte` (front matter, then blocks), `Markdown.svelte` (CommonMark/GFM text), `MarkdownTable.svelte`, `MarkdownData.svelte` (a fenced block of data), `MarkdownEmbed.svelte` (a file a link embeds: read through the host by `markdown-embed.ts`, shown as a fenced block of data would be, a markdown file through `MarkdownDocument` one level deep, as a section: headings under the one above the embed, its opening heading the link), `MarkdownContents.svelte` + `MarkdownOutline.svelte` (outline beside the text; which headings it lists, embedded files' among them (`placedHeadings`), and what its filter keeps: `markdown-contents.ts`; Preview's corner hears of an outline only embeds give from `OutlineFound`), `MarkdownToc.svelte` (the table of contents a `[[_TOC_]]` block asks for, in its place), `HeadingList.svelte`, `markdown-names.ts`.
- allowed HTML: `safe-html.ts` (DOMPurify rules). code blocks: `code-blocks.ts`, `CodeBlockTools.svelte`, `decoded.ts` (base64 JSON badges).

Find + search:

- one find shared by views: `document-find.svelte.ts` (with `findStatus`, the status line every find shows; steps by occurrence: `at` the value, `occurrence` the one in it), `FindBox.svelte` (the box), `DocumentFindBox.svelte` (the box wired to a `DocumentFind`: what every view uses), `FindResults.svelte`. search over every value: `DocumentSearch.svelte`, `value-search.svelte.ts`, `search-runner.ts`, `search.worker.ts`.
- the find's words marked where they show, each occurrence, the current one stronger: `find-highlights.ts` (CSS Custom Highlight API, `::highlight(au-find)` in `hooks.css`), run by `Preview` over the host's `find` or its own box's, again on DOM changes. a markdown file is searched element by element: core's `markdownSearchShape`.
- `select` option's query: `query-select.svelte.ts`, `select-work.ts`, `select.worker.ts`; what the option leaves to show: `select-shown.ts`.
- schema errors on values: `schema-check.svelte.ts`, `validate.worker.ts`, `schema-index.ts`. keys the text writes twice in an object, marked beside them like an error, and a host's notes on keys (Preview's `keyNotes`: the extension's Page entry) marked as a warning: `keyMarks` in `context.ts` (`keyMarkAt`, `keyMarkClass`), `.au-repeated` + `.au-key-note` in `hooks.css`.
- warnings above the document that name places in its text, each a button to show it in the editor: `PlacesStrip.svelte`, used by `CsvWarnings.svelte` (what in a CSV's text is out of place: stray quotes read past, one never closed, rows wider than the header, the header written again).

Workers + background work:

- `worker-channel.ts`: one handler, runs in a worker or on the page when host's policy refuses workers. `doc-source.ts` hands a worker the document. `in-background.ts` for work nobody waits on.
- code only some documents need, loaded when one first shows: `lazy.ts` (`lazy(() => import(...))` makes a component at once that draws the real one when its chunk arrives; `Lazy.svelte` draws it). the structure diagram, the outline, the graph, the cards view, the column summary, the charts under a table and a grouped table's, the treemap, the diff view, the heatmap go through it, made once per file in a `<script module>`. a spec of one waits for it (`expect.poll`). not for a component bound to (`bind:`): a binding doesn't pass through.
- a long markdown file is timed in a worker before the page reads it: `markdown-check.svelte.ts` (verdict per text), `markdown-check.worker.ts`, `markdown-check-dom.ts` (the one DOM piece micromark asks for). too slow -> shown as text, `MarkdownAsText.svelte`.
- how far an Expand all opens (32 levels): `expand-levels.ts`, used by `outline-model.svelte.ts` and a tree table (`row-view.svelte.ts`).
- a file its parser gives up on (an alias bomb, nesting deeper than the parser follows) is shown as text too: core's `too-complex.ts` names how, `TooComplex.svelte` says it in the reader's words.

Web media + links:

- ask before loading from the web: `web-media.ts`, `WebMediaDialog.svelte`, `web-images.svelte.ts`, `WebImagesOffer.svelte`, `web-css.ts` (strips what would load).
- files beside the data: `file-beside.svelte.ts`; what a value, a markdown image, an embedded file or a sound says when its file is missing or unreadable: `local-file-note.ts`. links to paths + what a host did with them: `links.ts`, `LinkNote.svelte`. views for hosts without panes: `views.ts`, `ViewPicker.svelte`.

Shared UI plumbing:

- popups + menus: `floating.ts` (top layer, sheet on narrow screens, Esc listener), `menu.ts`, `ContextMenu.svelte`, `tooltip.ts`, `toast.ts`, `tab-keys.ts`, `Splitter.svelte`, `drag.ts`.
- clipboard + files out: `clipboard.ts` (`copyFormats`: text + HTML in one copy, through the copy command, else the clipboard API; `fillCopy` for a Ctrl+C), `download.ts`. specs watch copies with `clipboard-testing.ts`.
- icons: `sprite.ts`, `IconSprite.svelte`, `SpriteIcon.svelte`, `FieldIcon.svelte`, `field-kinds.ts`.
- failure shown in place: `RenderFailed.svelte`.
- clock for "3 days ago": `clock.svelte.ts`.
- shadow root support, where focus is + goes back to: `shadow.ts`.
- clamping an index or share, stepping round the ends, the slot or point under the pointer (`slotAt`, `nearestAt`): `clamp.ts`.

Styles (`src/render/*.css`; classes listed in [docs/styling.md](../../docs/styling.md)):

- `layout.css` imports the rest: `tokens.css` (layers + what a theme sets), `reset.css`, `hooks.css` (cell, heading, value looks on hook classes), `blocks.css` + `controls.css` (shared classes), `charts.css`. `palette.css` = chart colors; charts import it themselves.

## Rules here

- viewer imports `core` alone, names no plugin (`eslint.config.js`, `packages/viewer/src/**` block). examples only in specs.
- `copyText`, `copyFormats` + `copyImage` from `render/clipboard.ts` = only promise-returning calls lint treats as safe to leave unawaited. other work nobody waits on starts with `render/in-background.ts`, not `void`.
- search, select, schema-check workers run inline -> every host's single-file bundle carries them. `select-work.ts` imports no UI to keep that bundle small.
- anything added to the page goes through `render/shadow.ts` (viewer may sit in a shadow root). popups use top layer (`floating.ts`).
- links from user's data never go to app routes - those components disable `svelte/no-navigation-without-resolve` with a comment saying so.
- Svelte is patched (`patches/svelte+<version>.patch`, [docs/development.md](../../docs/development.md#patched-dependencies)).
  - when an effect writes state it didn't read, Svelte walks the deriveds below that state, and without the patch it walks a derived once per path to it. A table's deriveds share earlier ones (diamonds), so the walk doubles with each one and multiplies through nested tables.
  - seen: switching a group's rows from cards back to rows in the charts example froze the page for 30–48 s, all of it in `schedule_possible_effect_self_invalidation`. the patch passes a visited set through that walk: 4 ms.
  - not upstream yet. a Svelte upgrade fails `npm install` until the patch is made again against it, or dropped once upstream fixes the walk.

## Testing

- run as [docs/testing.md](../../docs/testing.md) says. rendering specs live in `src/render/`, `src/themes/`, `src/`.
- `render/table-testing.ts`:
  - `show(value, auiOptions, format)` renders `Preview` in 1400×1000 window with page stylesheet
  - `showMarkdown(text)`
  - `headingEntries`, `currentHeading`
  - `withPlugin(plugin)` installs plugin for one spec file
  - `openHeadingMenu(text)` right-clicks a heading, returns the menu's lines once settled; `closeMenu()`; `settled()`
  - `fromMore(item, within?)` picks an item from a table toolbar's … menu (Select items, Show as code, Maximize)
- one render for several tests: `renderOnce(rendering)` (`render/render-once.svelte.ts`, also exported by `table-testing.ts`).
  - inside a `describe` -> renders before first test, keeps page until last.
  - components go through `renderView(Component, props)` so per-test cleanup leaves them.
  - `show` returns `{ rerender }`.
  - test order: [docs/testing.md](../../docs/testing.md#tests-that-share-one-setup).
- `render/keyboard-testing.ts`: `tabTo(target)` tabs until focus reaches it, `focused()`.
- `render/FenceTesting.svelte`: fence view printing its code, language, whether page's context reached it. `render/ThrowsTesting.svelte`: view that always throws, for render-failed spec.
- `render/CounterTesting.svelte`: a plugin's value view that counts its own clicks, for `reused-cells.svelte.spec.ts`: a reused table cell must not carry it to another row or column.
- `render/schema-check-testing.svelte.ts`: `proxied(value, files)` holds a document in deep `$state`, as a host might.
- `render/worker-channel.test.worker.ts`: worker behind `worker-channel.svelte.spec.ts`. `worker-channel.spec.ts` covers the channel with no worker, in Node.
- shared spec fixtures, plain so Node specs import them too: `currency-testing.ts`, `field-kinds-testing.ts`, `stack-testing.ts`, `row-testing.ts`, `diagram-schema-testing.ts`.
- snapshots in `render/__snapshots__/`.
