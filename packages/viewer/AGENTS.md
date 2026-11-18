# packages/viewer

Shows a document as tables, charts, graphs and comparisons, for any host. The web app, the VS Code preview, the browser extension, the command line, the `<arbitrary-ui>` tag and exported pages import it; plugins build on it. Almost everything is in `src/render/`, a flat folder of Svelte components, plain helpers and their specs.

Front door: `src/Viewer.svelte`, which takes a `ViewerDoc` and a `ViewerHost` (`src/types.ts`). It parses the text and mounts `src/render/Preview.svelte`, which picks a view per value in `src/render/Value.svelte`. Exports are by path: `@arbitrary-ui/viewer/render/Preview.svelte`, `@arbitrary-ui/viewer/settings.svelte`.

## Where things are

Entry and hosts (`src/`):

- Mounting from outside Svelte: `mount.svelte.ts` (`mountViewer`, its handle).
- A document already parsed, no parser shipped (exported pages): `ValueViewer.svelte`, `export/page.ts` (what an exported page carries), `export/fonts.ts` (font subsets inlined into it).
- Where Alt+click or a reveal points in the text: `source.ts`.
- What a host passes in and gets back: `types.ts`. The line under the document: `brand.ts`, `render/BrandLine.svelte`.
- Reader's display settings and where they are kept: `settings.svelte.ts`, menu `render/DisplaySettingsMenu.svelte`. Languages and number/date locales: `locales.ts`. Colour scheme and fonts attribute: `colorScheme.ts`.
- Plugin hooks (value components, fences, object layouts): `plugins.ts`.
- Document facts as data for agents (rows, totals, groups): `report.ts`.
- Themes: `themes/*.theme.css`, loaded and described by `themes/index.ts`; a theme's page colours `themes/page.ts`; contrast and colour-vision maths for specs `themes/vision.ts`.

Choosing a view (`src/render/`):

- Per-document and per-value dispatch: `Preview.svelte`, `Value.svelte`, `Primitive.svelte` (one scalar: links, dates, colours, long text).
- Shapes: `ObjectView.svelte`, `ListView.svelte`, `PivotView.svelte`, `Outline.svelte` (the text-like tree), `StructureView.svelte` with `structure-layout.ts` (boxes per kind of object), `GraphView.svelte` with `graph-layout.ts`, `AriaTree.svelte`, `JsonDocument.svelte`, `DiffView.svelte`.
- Forms a schema's `oneOf` offers: `VariantTabs.svelte`, `variants.ts`.

Tables:

- The table itself: `TableView.svelte` (large; its parts are below), shared text and class names `table-view.ts`.
- Columns step by step (data, pulled-up fields, converted money, hints, reader's choices, a column's kind from its first rows): `table-columns.ts`, `column-model.svelte.ts`. Wide tables render a window of columns: `column-window.ts`, `column-window.svelte.ts`. Pinned columns: `pins.svelte.ts`.
- Rows (sort, filter, comparison marks): `row-view.svelte.ts`, `filters.svelte.ts`; selection: `selection.svelte.ts`; paging: `Pager.svelte`, `context.ts` (paging settings); search: `table-search.svelte.ts`.
- Filter UI: `FilterMenu.svelte` (a column's filter), `FilterChips.svelte`. Header and cell menu: `table-menu.ts`, `ContextMenu.svelte`. Cell contents: `cells.ts`, `ellipsis.ts`, `RefLink.svelte`, `Chip.svelte`, `Sparkline.svelte`, `scale.ts` (colour scales on number columns).
- What a table counts (hinted filters, totals, date groups), shared with `report.ts`: `table-figures.ts`. Totals: `TotalsRow.svelte`. Grouping: `GroupedTable.svelte`, `GroupToolbar.svelte`. Charts under a table: `TableCharts.svelte`, `table-charts.svelte.ts`, `scatter-points.ts`.
- Comparisons and diffs: `comparison.ts` (what is marked), `comparison-rules.svelte.ts`, `CompareMenu.svelte`, `CopyDifferences.svelte`, `DiffView.svelte`.
- Save what the reader changed to the hints: `view-edits.ts` (the edits), `view-edits-offer.svelte.ts` (a view offers its edits), `SaveViewBar.svelte`.
- Printing: `printing.svelte.ts`, `PrintedName.svelte`. Maximizing: `maximize.ts`, `MaximizeButton.svelte`.

Charts:

- Bars across or columns, histogram, box plot, line, scatter, candles, pie, heatmap: `BarChart.svelte`, `HistogramChart.svelte`, `BoxPlot.svelte`, `LineChart.svelte`, `ScatterChart.svelte`, `CandleChart.svelte`, `PieChart.svelte`, `Heatmap.svelte`.
- Shared maths and layout: `chart.svelte.ts` (axes, shares), `chart-rows.svelte.ts` (row-style charts), `canvas.ts`, `ChartRowText.svelte`. A palette slot's colour: `palette.ts`.
- Shared parts: `ChartTip.svelte`, `ChartMenu.svelte`, `PointerMenu.svelte`, `ChartCloseButton.svelte`.
- Taking a chart along: `chart-image.ts` (SVG/PNG with title and legend), `svg-file.ts` (styles written onto the SVG), `csv-item.ts` (values as CSV).

Markdown:

- `MarkdownDocument.svelte` (front matter, then blocks), `Markdown.svelte` (CommonMark/GFM text), `MarkdownTable.svelte`, `MarkdownContents.svelte` and `MarkdownOutline.svelte` (outline beside the text), `HeadingList.svelte`, `markdown-names.ts`.
- Allowed HTML: `safe-html.ts` (DOMPurify rules). Code blocks: `code-blocks.ts`, `CodeBlockTools.svelte`, `decoded.ts` (base64 JSON badges).

Find and search:

- One find shared by views: `document-find.svelte.ts`, `FindBox.svelte`, `FindResults.svelte`. Search over every value: `DocumentSearch.svelte`, `value-search.svelte.ts`, `search-runner.ts`, `search.worker.ts`.
- The `select` hint's query: `query-select.svelte.ts`, `select-work.ts`, `select.worker.ts`.
- Schema errors on values: `schema-check.svelte.ts`, `validate.worker.ts`, `schema-index.ts`, `DuplicateKeys.svelte`.

Workers and background work:

- `worker-channel.ts`: one handler, run in a worker or on the page when the host's policy refuses workers. `doc-source.ts` hands a worker the document. `in-background.ts` for work nobody waits on.

Web media and links:

- Ask before loading from the web: `web-media.ts`, `WebMediaDialog.svelte`, `web-images.svelte.ts`, `WebImagesOffer.svelte`, `web-css.ts` (strips what would load).
- Files beside the data: `file-beside.svelte.ts`. Links to paths and what a host did with them: `links.ts`, `LinkNote.svelte`. Views for hosts without panes: `views.ts`, `ViewPicker.svelte`.

Shared UI plumbing:

- Popups and menus: `floating.ts` (top layer, sheet on narrow screens, the Esc listener), `menu.ts`, `ContextMenu.svelte`, `tooltip.ts`, `toast.ts`, `tab-keys.ts`, `Splitter.svelte`, `drag.ts`.
- Clipboard and files out: `clipboard.ts`, `download.ts`. Icons: `sprite.ts`, `IconSprite.svelte`, `SpriteIcon.svelte`, `FieldIcon.svelte`, `field-kinds.ts`. Failure shown in place: `RenderFailed.svelte`. Clock for "3 days ago": `clock.svelte.ts`. Shadow root support, and where focus is and goes back to: `shadow.ts`. Clamping an index or a share, stepping round the ends: `clamp.ts`.

Styles (`src/render/*.css`; the classes are listed in [docs/styling.md](../../docs/styling.md)):

- `layout.css` imports the rest: `tokens.css` (layers and what a theme sets), `reset.css`, `hooks.css` (cell, heading and value looks on hook classes), `blocks.css` and `controls.css` (shared classes), `charts.css`. `palette.css` is the chart colours; charts import it themselves.

## Rules here

- The viewer imports `core` alone and names no plugin (`eslint.config.js`, the `packages/viewer/src/**` block). Examples only in specs.
- `copyText` and `copyImage` from `render/clipboard.ts` are the only promise-returning calls lint treats as safe to leave unawaited. Start other work nobody waits on with `render/in-background.ts`, not `void`.
- The search, select and schema-check workers run inline, so every host's single-file bundle carries them. `select-work.ts` imports no UI to keep that bundle small.
- Anything added to the page goes through `render/shadow.ts` (the viewer may sit in a shadow root). Popups use the top layer (`floating.ts`).
- Links from the user's data never go to app routes: those components disable `svelte/no-navigation-without-resolve` with a comment saying so.

## Testing

- Node specs (`*.spec.ts`): `npx vitest run --project viewer`. A path narrows it.
- Rendering specs (`*.svelte.spec.ts`, in `src/render/`, `src/themes/` and `src/`): `npx vitest run --project browser packages/viewer`. One Chromium at a time. A file path runs one spec.
- `render/table-testing.ts`: `show(value, hints, format)` renders `Preview` in a 1400×1000 window with the page stylesheet; `showMarkdown(text)`; `headingEntries`, `currentHeading`; `withPlugin(plugin)` installs a plugin for one spec file.
- One render for several tests: `renderOnce(rendering)` (`render/render-once.svelte.ts`, also exported by `table-testing.ts`) inside a `describe` renders before its first test and keeps the page until its last; components go through `renderView(Component, props)` so the per-test cleanup leaves them. `show` returns `{ rerender }`. Read-only tests first, state-changing ones last; a test that needs an earlier one's state says so in a comment, and fails when run alone.
- `render/keyboard-testing.ts`: `tabTo(target)` tabs until focus reaches it, `focused()`.
- `render/FenceTesting.svelte`: a fence view that prints its code, language and whether the page's context reached it. `render/ThrowsTesting.svelte`: a view that always throws, for the render-failed spec.
- `render/schema-check-testing.svelte.ts`: `proxied(value, files)` holds a document in deep `$state`, as a host might.
- `render/worker-channel.test.worker.ts`: the worker behind `worker-channel.svelte.spec.ts`.
- Snapshots are in `render/__snapshots__/`.
- All of this folder: `npx vitest run --project viewer && npx vitest run --project browser packages/viewer`.
