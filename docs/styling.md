# Styling

How the viewer and the hosts are styled, and how to write a component's styles. The looks are plain CSS: custom properties for what a theme or the reader may change, a reset of our own, and each component's rules in its own `<style>` block. There is no CSS framework and no utility classes.

What a reader or a data file can restyle (hook classes, themes, a file's own CSS) is in [customizing.md](customizing.md).

## Where the styles are

Every host imports one stylesheet, `@arbitrary-ui/shipped/layout.css`: the viewer's, then each shipped plugin's.

| File                                      | Holds                                                                                                                                         |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/viewer/src/render/layout.css`   | The viewer's entry: imports the rest, base rules (the focus ring, the pointer cursor, `.sr-only`, `.viewer-page`)                             |
| `packages/viewer/src/render/tokens.css`   | The layer order and the tokens: colours, fonts, font sizes, radii, shadows                                                                    |
| `packages/viewer/src/render/reset.css`    | The reset: every element starts plain                                                                                                         |
| `packages/viewer/src/render/hooks.css`    | The `au-*` hook classes' looks, the toast, the tooltip, the maximized overlay                                                                 |
| `packages/viewer/src/render/controls.css` | What several components let the reader press, pick or type into: buttons, menu items, tabs, fields, links ([Shared classes](#shared-classes)) |
| `packages/viewer/src/render/blocks.css`   | Boxes and labels several components draw alike: popups, banners, badges, small figures                                                        |
| `packages/viewer/src/render/charts.css`   | What the charts draw alike: the frame, the title, the legend, the axes' labels and text, the SVG, the caption line                            |
| `apps/web/src/routes/site.css`            | What the landing page and the business page draw alike                                                                                        |
| `apps/chrome/src/panel.css`               | The Chrome extension's stylesheet: the viewer's, then what its two panels draw alike                                                          |
| `packages/viewer/src/render/palette.css`  | Chart colours (`--cat-1` … `--cat-8`, `--cat-other`, `--scale-pos`, `--scale-neg`), imported by the charts themselves                         |
| `packages/viewer/src/themes/*.theme.css`  | The built-in themes                                                                                                                           |
| `packages/music/src/styles.css`           | The music plugin's global rules                                                                                                               |
| A component's `<style>`                   | Everything else: what the component's own elements look like                                                                                  |

## Cascade layers

Every stylesheet of ours puts its rules in a cascade layer, always in this order:

```css
@layer reset, base, components;
```

- `reset`: `reset.css` only.
- `base`: the tokens, and rules for bare elements and a few global classes.
- `components`: hook classes, shared classes, and every component's own rules.

A later layer beats an earlier one whatever the selectors, and unlayered CSS beats every layer. A data file's CSS, the CSS tab and a theme are unlayered (they are nested under `.au-root` and written into the page as they are), so they win over anything of ours without `!important` or a heavier selector. A host's own stylesheet (`apps/vscode/src/webview/webview.css`, `apps/element/src/element.css`) is unlayered too, for the few rules only that host needs.

The order is set by whichever stylesheet with a layer the browser meets first, and that is not always `layout.css`: a host's entry may import components before it, and in the `<arbitrary-ui>` tag the stylesheet is adopted by the shadow root, which puts it after every `<style>` the components add there. So **a component's `<style>` opens with the same order statement** before its `@layer components { … }`, as `tokens.css` and `palette.css` (which the charts import themselves) do. `scripts/repo/component-layers.spec.ts` fails on a `<style>` that uses a layer without it, and `packages/viewer/src/render/layers.svelte.spec.ts` checks that a component's rule beats the reset and a file's CSS beats the component, with the component imported before the stylesheet.

Hook classes and a component's scoped rules share the `components` layer, so between them the heavier selector wins. A hook rule that must win over a component's own (an invalid section's red title, a coloured cell's text keeping the cell's colour) has a selector heavier than a scoped class.

## Tokens

Custom properties in `tokens.css`, on `:root` (and `:host`); a theme sets them on `.au-root`, and `[data-fonts='system']` swaps the fonts.

| Tokens                                                                                                                                                                                                   | Values                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--color-canvas`, `--color-ink`, `--color-accent`, `--color-on-accent`; `--color-good`, `-bad`, `-warn`, `-info`                                                                                         | What a theme sets: the page, text, the accent, text on a filled accent; the meanings. A light value and a dark one                                                   |
| `--color-white`, `--color-black`                                                                                                                                                                         | `#fff`, `#000`                                                                                                                                                       |
| `--color-surface`, `-subtle`, `-tint`, `-line-faint`, `-line`, `-line-strong`, `-ink-soft`, `-muted`, `-faint`; `--color-code-background`, `--color-code`, `--color-key`                                 | Neutral roles, mixed from the canvas (or the surface) and the ink                                                                                                    |
| `--color-accent-solid`, `-accent-soft`, `-accent-line`                                                                                                                                                   | Accent roles, mixed from the accent and the surface                                                                                                                  |
| `--color-good-tint`, `-good-ink`; `--color-bad-solid`, `-bad-soft`, `-bad-tint`, `-bad-ink`, `-bad-line`; `--color-warn-soft`, `-warn-tint`, `-warn-ink`, `-warn-line`; `--color-info-tint`, `-info-ink` | Meaning roles, each meaning mixed into the surface or the ink                                                                                                        |
| `--color-changed`, `-changed-soft`, `-changed-tint`, `-changed-ink`, `-changed-line`, `--color-added`, `--color-removed`                                                                                 | Comparisons                                                                                                                                                          |
| `--color-syntax-string`, `-number`, `-boolean`                                                                                                                                                           | The outline's values by type; with `-keyword`, `-function`, `-type`, `-variable`, coloured code                                                                      |
| `--font-sans`, `--font-mono`                                                                                                                                                                             | Inter, JetBrains Mono, then the system's                                                                                                                             |
| `--text-xs` … `--text-6xl`, each with `--text-*--line-height`                                                                                                                                            | 0.75rem / 1rem, 0.875rem / 1.25rem, 1rem / 1.5rem, 1.125rem / 1.75rem, 1.25rem / 1.75rem, 1.5rem / 2rem, 1.875rem / 2.25rem, 2.25rem / 2.5rem, 3rem / 1, 3.75rem / 1 |
| `--radius-xs` … `--radius-4xl`                                                                                                                                                                           | 0.125rem, 0.25rem, 0.375rem, 0.5rem, 0.75rem, 1rem, 1.5rem, 2rem                                                                                                     |
| `--inline-height`                                                                                                                                                                                        | 1.125rem: a badge's height, the most a mark inside a line of text takes, so it never stretches the line                                                              |
| `--line-cap`                                                                                                                                                                                             | The capital height of the text a badge sits in (registered with `@property`; `blocks.css` sets it on a badge's parent)                                               |
| `--shadow-2xs` … `--shadow-2xl`                                                                                                                                                                          | From a hairline under a card to a popup's deep shadow                                                                                                                |

Components colour by role where one fits, so a theme restyles a meaning in light and dark at once. A role is mixed (`color-mix()`) from the few colours a theme sets, the same mix in light and dark; only those colours, and the surface, have a dark value, under `:root[data-theme='dark']` in `tokens.css`. There are no scales of steps: `--color-red-500` or `--color-accent-700` draws nothing, and `scripts/repo/colour-roles.spec.ts` fails on one.

Spacing and sizes are plain `rem` values written in each rule, with no variables, mostly in steps of 0.25rem (`padding: 0.75rem`, `gap: 0.375rem`). Font weights and letter spacing are plain values too (`font-weight: 600`, `letter-spacing: -0.025em`).

## Lining things up in a line of text

An icon, a mark or a badge in a line of text centres on the middle of that text's capitals, measured from the font itself, so it stays put whatever font a theme or the reader picks and at any page font size:

- An icon: the shared `.line-icon` class, sized by `--line-icon-size` in `em` (1em by default). It rests on the baseline and moves down onto the capitals, so it works inline and in a flex row alike, as long as the row is `align-items: baseline`; `align-items: center` centres on the line box, which each font fills differently. An icon that is the whole of a button moves with the button (`.au-th-filter`): moved alone, it would stick out of what it is pressed by, and axe could no longer measure the target.
- A mark drawn by a hook rule (a field's icon, the yes/no mark, the invalid flag) of height `h` in `em`: `vertical-align: calc(0.5cap - h / 2)`. Never an offset tuned by eye (`-0.125em`, `-3px`): it fits one font and misses in the next.
- A badge or a chip: the shared `.badge` rule ([Shared classes](#shared-classes)). Its text is trimmed to the capitals and the baseline (`text-box`), centred in a pill of `--inline-height`, and the pill is shifted onto the surrounding text's capitals (`--line-cap`).
- Text in another font inside a line (monospace at `0.92em`) gets `line-height: 1`, so its taller ascent and descent don't stretch the line.
- Several chips are a line of text (inline, spaced by margin), not a flex box: a box has no line for them to sit on, so they'd sit at its top instead of on the text beside them.
- Sizes inside a line are in `em` and `cap`, sizes of the page in `rem`. The **Text size** setting (`data-text-size`, `--text-scale` in `tokens.css`) and the browser's own font size change the `html` font size, so both scale together.

`packages/viewer/src/render/alignment.svelte.spec.ts` holds a field list, a table, section titles, cell openers, a task list, the outline, the contents and the display settings' checkboxes to it in each look, with the system's fonts and at two page font sizes: every icon, mark and chip within 0.2px of the capitals' middle, every row of fields as tall.

## The reset

`reset.css` makes every element start plain, and a component sets only what it shows: no margins or padding, borders solid at zero width (so `border-width: 1px` alone draws a line), `box-sizing: border-box`, headings at the text's size and weight, lists without bullets, links in the text's colour, images, SVGs and media as blocks that fit their box, controls in the surrounding font and colour with no background or corners, `[hidden]` hidden whatever a class says. The page's font, line height (1.5) and tab size are set on `html` (and `:host`).

## A component's styles

Rules for a component's own elements go in its `<style>`, in `@layer components`, with short class names saying what the element is (`.toolbar`, `.count`, `.close`), not how it looks. Svelte scopes them to the component by adding a hash class, so the names don't need a prefix.

```svelte
<button
	class="close"
	{onclick}
	aria-label={label}
>
	<IconX
		class="icon"
		aria-hidden="true"
	/>
</button>

<style>
	@layer reset, base, components;
	@layer components {
		.close {
			margin-left: auto;
			padding-inline: 0.375rem;
			border-radius: 0.25rem;
			color: var(--color-muted);
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
					color: var(--color-ink-soft);
				}
			}
		}
		.close :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
	}
</style>
```

A hover look applies only where the device can hover, so a tap on a phone doesn't leave it stuck: write it as `@media (hover: hover) { &:hover { … } }`.

Svelte only scopes what it sees in the component's own markup. Reach the rest through `:global(…)`, inside a scoped selector so it stays the component's:

- **A class passed to a child component** (`<IconX class="icon">`, a `class` prop on any component): the element belongs to the child, so it has no hash. `.close :global(.icon)`.
- **Markup from `{@html}`** (markdown, highlighted code): `.body :global(p)`.
- **A class added from TypeScript** (`classList.add`, `className =`, an action): the element may be scoped but the class isn't one Svelte saw, and an unused selector is dropped. `.row:global(.flash)`. A class set in markup with `class:on={…}` or `class={…}` is scoped as usual.
- **Dark mode** beyond the roles switching: `:global([data-theme='dark']) .x { … }`.

A pattern several components repeat (an icon button, a menu item, a popup panel) is one shared class in a stylesheet of `packages/viewer/src/render/` (or of the app, for what only one app draws), in `@layer components`, rather than a copy in each `<style>`: jscpd (`npm run lint`) fails on copied blocks. [Shared classes](#shared-classes) lists them. A component puts the shared class on the element beside its own scoped class, and the scoped class says only how this one differs (`class="popup menu"`, `.menu { width: 16rem; padding: 0.75rem }`): a scoped selector carries the component's hash, so it beats the shared rule in the same layer. Against a shared rule with a modifier or a state (`.tool-button.compact`, `.icon-button:hover`) the two tie, and the order the stylesheets happen to load in decides; name the shared class in the override too (`.option.tool-button`).

## Global classes

- The `au-*` classes are public hooks a reader's CSS targets ([customizing.md](customizing.md#custom-css)): they stay global, their looks in `hooks.css`, and they are never renamed. A component still puts the hook class on its element, beside its own scoped class.
- `.sr-only` hides text from the eye and keeps it for screen readers (`layout.css`).
- `.screen-only` hides an element on paper (`layout.css`), with `!important` so a component's own `display` doesn't bring it back.
- `.viewer-page` is the body of a page that shows only the viewer: the exported page, the Chrome extension's panels.
- The [shared classes](#shared-classes).

## Shared classes

What several components draw alike, as one class each. The element takes the shared class, and its scoped class keeps only what differs. A modifier (`.on`, `.compact`) is a second class beside the shared one.

### Controls (`controls.css`)

| Class                       | What it is                                                                                        | Used by                                                                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.tool-button`              | A bordered button among others; hidden on paper; dimmed while disabled                            | TableView, Pager, GroupToolbar, DiffView, CompareMenu, CopyDifferences, MaximizeButton                                                                           |
| `.tool-button.compact`      | The same, lower and in the surrounding text's size                                                | CaptureBrowser, SidePanel, PianoRoll (the spectrum switch), ContextMenu (the options, and the title's icon actions as squares)                                   |
| `.tool-button.on`           | Pressed, or the chosen one of several; keeps its colours under the pointer                        | TableView (select rows), ContextMenu (checked options and actions), PianoRoll (spectrum on). TableView's "differences only" is the same in the `changed` colours |
| `.tool-icon-button`         | A tool button led by an icon                                                                      | TableView, MaximizeButton                                                                                                                                        |
| `.tool-select`              | A select among tool buttons, drawn like them; the page draws its list                             | DiffView, GroupToolbar, Pager, ScatterChart                                                                                                                      |
| `.code-tool`                | A small button in a code block's corner or the document's; `aria-pressed="true"` accents it       | CodeBlockTools (but in a table's code toolbar), MaximizeButton (there), Primitive (Copy), Preview and DocumentSearch (the document's corner)                     |
| `.icon-button`              | A button with no frame until hovered, mostly an icon alone; `aria-pressed="true"` keeps it tinted | FindBox, the app's +page (the hints reference, the Format button, the cursor path, the clicked file's Close), ChangelogButton, ObjectView, ChartCloseButton      |
| `.primary-button`           | The action a dialog or a page asks for                                                            | WebMediaDialog, SiteHeader, the business page                                                                                                                    |
| `.secondary-button`         | The action beside it                                                                              | WebMediaDialog, the business page                                                                                                                                |
| `.menu-item`                | A choice in a menu, lit under the pointer and the keyboard                                        | ContextMenu, ExportChoices                                                                                                                                       |
| `.tab`                      | A tab over a panel, accented while `aria-selected`                                                | VariantTabs, EditorTabs                                                                                                                                          |
| `.form-control`             | A text input, number or select                                                                    | DisplaySettingsMenu, the app's +page, CompareMenu, FilterMenu, CaptureBrowser, EncodingNotice                                                                    |
| `.check-label`              | A label holding its checkbox                                                                      | CompareMenu, FilterMenu, DisplaySettingsMenu, SidePanel                                                                                                          |
| `.checkbox`                 | A checkbox in the accent                                                                          | CompareMenu, FilterMenu, DisplaySettingsMenu, TableView                                                                                                          |
| `.search-field`             | A search box's frame, lit while typing; styles the magnifier and the input inside it              | FindBox, TableView (always lit)                                                                                                                                  |
| `.link`                     | A link, or a button that reads as one                                                             | FilterMenu, ListView, ObjectView, Primitive, SaveViewBar, ExampleChangedBar, StructureView, Outline, RefLink, Demo, the landing and business pages               |
| `.url-link`                 | A link the data holds, underlined faintly                                                         | Primitive (`au-url`, `au-image-link`, linked text)                                                                                                               |
| `.chevron`, `.chevron.open` | The arrow of something that opens; turned while `.open` or while its `<details>` is open          | TableView (group rows), ObjectView, RefLink, PianoRoll, Outline (a text glyph). Sizes stay the component's                                                       |

### Boxes and labels (`blocks.css`, `layout.css`)

| Class                                            | What it is                                                                                                                                                                                                                                                        | Used by                                                                                                                                                       |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.popup`                                         | A menu or small form over the page; its padding and layout are its own                                                                                                                                                                                            | CompareMenu, ContextMenu (`au-menu`), DisplaySettingsMenu, FilterMenu (`au-filter`), ExportChoices                                                            |
| `.modal`                                         | A dialog opened with `showModal()`; its width and padding are its own                                                                                                                                                                                             | WebMediaDialog, the app's ChangelogButton and DeleteDialog                                                                                                    |
| `.question`, `.question-title`, `.question-body` | A modal asking one thing: its width and padding, its heading, what it means                                                                                                                                                                                       | WebMediaDialog, the web app's DeleteDialog                                                                                                                    |
| `.find-panel`                                    | The box the search's field and matches open in                                                                                                                                                                                                                    | DocumentSearch                                                                                                                                                |
| `.banner`                                        | A strip across the top about the whole page                                                                                                                                                                                                                       | with its tone below                                                                                                                                           |
| `.banner.note`                                   | … telling                                                                                                                                                                                                                                                         | SaveViewBar, ExampleChangedBar                                                                                                                                |
| `.banner.warn`                                   | … warning                                                                                                                                                                                                                                                         | Banner, the app's +page (the freeze report)                                                                                                                   |
| `.banner.error`                                  | … reporting an error                                                                                                                                                                                                                                              | Banner, Viewer (the parse error; it prints, so no `.screen-only`)                                                                                             |
| `.screen-only`                                   | Gone on paper                                                                                                                                                                                                                                                     | BrandLine, DocumentSearch, FilterChips, GroupToolbar, Preview, SaveViewBar, TableView, the app's +page, Banner, ExampleChangedBar, Splitter                   |
| `.pager-row`                                     | A pager over or under a table or tiles, without the pager widening the box it sits in                                                                                                                                                                             | TableView, TilesView                                                                                                                                          |
| `.tool-row`                                      | A row of tool buttons and the small, muted words between them                                                                                                                                                                                                     | GroupToolbar (`au-grouped`), TableView (`au-selection`), Pager, DiffView                                                                                      |
| `.toolbar-note`                                  | A note at the end of a table's or code's toolbar on what it shows ("CSV, decoded from base64")                                                                                                                                                                    | TableView, SourceCode (offered by MarkdownData, toolbar-note.svelte.ts)                                                                                       |
| `.code-block`                                    | Text as written, in the code font on a tint                                                                                                                                                                                                                       | Value (`au-json`), Primitive (the source view), markdown's code blocks                                                                                        |
| `.code-frame`, `.code-tools`                     | A code block and its buttons over its corner, shown on hover (code-blocks.ts); a table shown as code has a toolbar above instead                                                                                                                                  | Value, Primitive, markdown's code blocks (in a `.code-box` that keeps their place while one fills the window)                                                 |
| `.corner-tools`                                  | The document's buttons, 24px square, one under the other in a 2rem gutter the preview keeps on its right on screen (replacing the host's right padding), so they cover no content; shown on hover. The VS Code preview has neither: its search is on its top line | Preview, DocumentSearch                                                                                                                                       |
| `.line-icon`                                     | An icon in a line of text, centred on its capitals; `--line-icon-size` sizes it ([Lining things up](#lining-things-up-in-a-line-of-text))                                                                                                                         | TableView (the headings' icons, the openers' and groups' chevrons), ObjectView (the sections' chevrons), Primitive (the warning marks), FilterMenu, BrandLine |
| `.badge`, `.bad`, `.changed`, `.info`            | A short tag in a line of text: a count, a kind, a state; the pill a chip (`.au-chip`) shares, centred on the text's capitals ([Lining things up](#lining-things-up-in-a-line-of-text))                                                                            | Primitive (the kind tags), CompareMenu, EditorTabs, AriaTree, RefLink, TableView (`changed`: counts and missing cells)                                        |
| `.group-heading`                                 | The small capitals over a group of entries                                                                                                                                                                                                                        | ContextMenu                                                                                                                                                   |
| `.small-label`                                   | Small words in medium weight naming a field or on a small control                                                                                                                                                                                                 | DisplaySettingsMenu, the app's +page (the layout switch, the file actions)                                                                                    |
| `.error-note`                                    | A short line saying what went wrong, under what it is about                                                                                                                                                                                                       | FindBox, VariantTabs                                                                                                                                          |
| `.readout`                                       | Small, muted figures beside what they count or time                                                                                                                                                                                                               | FindBox, TableView (the search's matches, the row numbers), AudioClip, PeaksView, PianoRoll, Playlist                                                         |

### Charts (`charts.css`)

| Class                                    | What it is                                                                                | Used by                                                                                  |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `.chart`                                 | A chart's `<figure>`, caption above the plot                                              | BarChart, BoxPlot, LineChart, ScatterChart                                               |
| `.chart-plot`                            | The area a chart draws in, when its figure isn't a `.chart`                               | GraphView, Heatmap, HistogramChart                                                       |
| `.chart-header`                          | The line over a chart a table opened: its title, counts, controls and close button; wraps | ScatterChart, HistogramChart, GraphView, Heatmap (as one line of text, not a row)        |
| `.chart-title`                           | The chart's name in its caption                                                           | BarChart, LineChart, PieChart, ScatterChart, BoxPlot, HistogramChart, GraphView, Heatmap |
| `.legend`, `.legend-item`                | What each colour stands for                                                               | ChartLegend (BarChart, LineChart, ScatterChart, GraphView), PianoRoll                    |
| `.swatch`, `.swatch.dot`, `.swatch.line` | A series' colour (set inline): a square, a dot, a stroke                                  | BarChart, PieChart, PianoRoll; `.dot`: ScatterChart, GraphView; `.line`: LineChart       |
| `.axis-label`                            | The small numbers and names along an axis, in tabular figures                             | BarChart, LineChart, BoxPlot, ScatterChart, PianoRoll (Spectrogram's are fainter)        |
| `.axis`                                  | Text along an axis inside a chart's SVG: muted, 10px, tabular figures                     | BarChart, BoxPlot, CandleChart, ValueAxis                                                |
| `.chart-svg`                             | A chart's SVG as a block whose marks may draw past its edge                               | BarChart, BoxPlot, CandleChart                                                           |
| `.chart-caption`                         | The line of words over a chart's plot                                                     | BarChart, LineChart                                                                      |
| `.chart-row-label`, `.chart-row-value`   | A row's name and its figure, in a chart drawn as rows                                     | BarChart (across), BoxPlot                                                               |

### The apps' own

| Class                                                | What it is                                                | Used by                             |
| ---------------------------------------------------- | --------------------------------------------------------- | ----------------------------------- |
| `.site-page` (`site.css`)                            | The whole page under the header and the footer            | the landing page, the business page |
| `.site-title`, `.site-intro`                         | The page's heading and the paragraph under it             | the landing page, the business page |
| `.site-section`, `.site-band`                        | A section's column; the band behind one that stands apart | the landing page, the business page |
| `.site-heading`, `.site-lead`                        | A section's heading and the paragraph under it            | the landing page, the business page |
| `.site-card`, `.site-card.featured`                  | A box in a section's grid                                 | the landing page, the business page |
| `.site-card-head`, `.site-card-text`, `.site-points` | A card's icon and title in a row; its text; its bullets   | the landing page, the business page |
| `.site-plans`, `.site-price`                         | The plans side by side; a plan's price                    | the landing page, the business page |
| `.house` (`house.css`)                               | The landing page's paper and ink, light and dark          | the landing page                    |
| `.house-voice`, `.file-word`                         | A line in the book serif; the word "file", always in ink  | the landing page                    |
| `.panel-page` (`panel.css`)                          | A Chrome extension panel's column                         | SidePanel, DevtoolsPanel            |
| `.request-method`, `.request-size` (`panel.css`)     | A request's method, and its size at the line's end        | CaptureBrowser, SidePanel           |

The price cards are written out on each of the two pages, drawn by the `site-*` classes.

## Dark mode

The page (or, in the tag, the element `mountViewer` was given) carries `data-theme='dark'`, and the colour roles switch to their dark steps. A component that colours by role needs nothing more. One that needs a different rule in dark writes `:global([data-theme='dark']) .x { … }` in its `<style>`, or `[data-theme='dark'] .au-x` in a global stylesheet.

## Container queries and breakpoints

An element that adapts to its own width uses a native container query against the nearest container (`.au-object` is one, `container-type: inline-size`). The widths in use step through 24, 28, 32, 36, 42, 48, 56, 64 and 72rem.

```css
.fields {
	grid-template-columns: minmax(0, 1fr);
	@container (width >= 48rem) {
		grid-template-columns: fit-content(14rem) minmax(0, 1fr);
	}
}
```

The viewport's breakpoints are 40rem, 48rem, 64rem and 80rem: `@media (width >= 48rem)` from a width up, `@media (width < 48rem)` below it.

## Hosts

The layering works the same in every build; `layers.svelte.spec.ts` and the build outputs show it:

- **Web app** (`npm run build`): components' styles go into CSS files per route chunk, each opening with the order.
- **Exported page** (`npm run build:export`): one stylesheet, inlined into the page.
- **VS Code webview** (`npm run build:vscode`): one stylesheet beside one script.
- **Chrome extension** (`npm run build:extension`): one stylesheet per panel.
- **`<arbitrary-ui>`** (`npm run build:element`): the stylesheet is adopted by the shadow root with its `:root` rewritten to the element inside it (`apps/element/src/styles.ts`), and the components' styles are injected as `<style>` elements into the shadow root as they mount (`css: 'injected'`). Inherited properties are reset on that element (`apps/element/src/element.css`).

## Checking a change by eye

`node scripts/check-visual.ts baseline` screenshots every example in light, dark and at phone width; after a styling change, `node scripts/check-visual.ts compare` takes them again and writes the differences to `screenshots/visual/report.html`. A filter narrows both to the shots whose name contains it (`tables`, `dark-1400`).
