# Styling

This doc says how the viewer and the hosts are styled, and how to write a component's styles.

The looks are plain CSS. There is no CSS framework and there are no utility classes. The CSS has three parts:

- custom properties for what a theme or the reader may change
- a reset of our own
- each component's rules in its own `<style>` block

What a reader or a data file can restyle (hook classes, themes, a file's own CSS) is in [css.md](css.md).

## Where the styles are

Every host imports one stylesheet, `@arbitrary-ui/shipped/layout.css`. It holds the viewer's stylesheet, then each shipped plugin's.

| File                                      | Holds                                                                                                                                         |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/viewer/src/render/layout.css`   | The viewer's entry: imports the rest, base rules (the focus ring, the pointer cursor, `.sr-only`, `.viewer-page`)                             |
| `packages/viewer/src/render/tokens.css`   | The layer order and the tokens: colors, fonts, font sizes, radii, shadows                                                                     |
| `packages/viewer/src/render/reset.css`    | The reset: every element starts plain                                                                                                         |
| `packages/viewer/src/render/hooks.css`    | The `au-*` hook classes' looks, the toast, the tooltip, the maximized overlay                                                                 |
| `packages/viewer/src/render/controls.css` | What several components let the reader press, pick or type into: buttons, menu items, tabs, fields, links ([Shared classes](#shared-classes)) |
| `packages/viewer/src/render/blocks.css`   | Boxes and labels several components draw alike: popups, banners, badges, small figures                                                        |
| `packages/viewer/src/render/charts.css`   | What the charts draw alike: the frame, the title, the legend, the axes' labels and text, the SVG, the caption line                            |
| `apps/web/src/routes/site.css`            | What the landing page and the business page draw alike                                                                                        |
| `apps/chrome/src/panel.css`               | The Chrome extension's stylesheet: the viewer's, then what its two panels draw alike                                                          |
| `packages/viewer/src/render/palette.css`  | Chart colors (`--cat-1` … `--cat-8`, `--cat-other`, `--scale-pos`, `--scale-neg`), imported by the charts themselves                          |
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

A later layer beats an earlier one, whatever the selectors. Unlayered CSS beats every layer.

- A data file's CSS, the CSS tab and a theme are unlayered. They are nested under their own preview's root (`.au-root[data-au-root=…]`) and written into the page as they are. So they win over anything of ours without `!important` or a heavier selector.
- A host's own stylesheet (`apps/vscode/src/webview/webview.css`, `apps/element/src/element.css`) is unlayered too. It holds the few rules only that host needs.

The order is set by whichever stylesheet with a layer the browser meets first. That is not always `layout.css`:

- A host's entry may import components before it.
- In the `<arbitrary-ui>` tag, the shadow root adopts the stylesheet. That puts it after every `<style>` the components add there.

So **a component's `<style>` opens with the same order statement** before its `@layer components { … }`. `tokens.css` and `palette.css` do the same; the charts import `palette.css` themselves.

Two specs hold this:

- `scripts/repo/component-layers.spec.ts` fails on a `<style>` that uses a layer without the order statement.
- `packages/viewer/src/render/layers.svelte.spec.ts` imports a component before the stylesheet. It checks that the component's rule beats the reset, and that a file's CSS beats the component.

Hook classes and component scoped rules share the `components` layer, so between them the heavier selector wins.

- **Hook rules that must win** over a component's own rule get a selector heavier than a scoped class.
- **Examples:** an invalid section's red title, or a colored cell's text keeping the cell's color.

## Tokens

The tokens are custom properties in `tokens.css`, on `:root` (and `:host`). A theme sets them on `.au-root`. `[data-fonts='system']` swaps the fonts.

| Tokens                                                                                                                                                                                                   | Values                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--color-canvas`, `--color-ink`, `--color-accent`, `--color-on-accent`; `--color-good`, `-bad`, `-warn`, `-info`                                                                                         | What a theme sets: the page, text, the accent, text on a filled accent; the meanings. A light value and a dark one                                                   |
| `--color-white`, `--color-black`                                                                                                                                                                         | `#fff`, `#000`                                                                                                                                                       |
| `--color-surface`, `-subtle`, `-tint`, `-line-faint`, `-line`, `-line-strong`, `-ink-soft`, `-muted`, `-faint`; `--color-code-background`, `--color-code`, `--color-key`                                 | Neutral roles, mixed from the canvas (or the surface) and the ink                                                                                                    |
| `--color-accent-solid`, `-accent-soft`, `-accent-line`                                                                                                                                                   | Accent roles, mixed from the accent and the surface                                                                                                                  |
| `--color-good-tint`, `-good-ink`; `--color-bad-solid`, `-bad-soft`, `-bad-tint`, `-bad-ink`, `-bad-line`; `--color-warn-soft`, `-warn-tint`, `-warn-ink`, `-warn-line`; `--color-info-tint`, `-info-ink` | Meaning roles, each meaning mixed into the surface or the ink                                                                                                        |
| `--color-changed`, `-changed-soft`, `-changed-tint`, `-changed-ink`, `-changed-line`, `--color-added`, `--color-removed`                                                                                 | Comparisons                                                                                                                                                          |
| `--color-syntax-string`, `-number`, `-boolean`                                                                                                                                                           | The outline's values by type; with `-keyword`, `-function`, `-type`, `-variable`, colored code                                                                       |
| `--weight-medium`                                                                                                                                                                                        | 500, or 600 in the system's fonts: Segoe UI has no 500                                                                                                               |
| `--font-sans`, `--font-mono`                                                                                                                                                                             | Inter, JetBrains Mono, then the system's                                                                                                                             |
| `--text-xs` … `--text-6xl`, each with `--text-*--line-height`                                                                                                                                            | 0.75rem / 1rem, 0.875rem / 1.25rem, 1rem / 1.5rem, 1.125rem / 1.75rem, 1.25rem / 1.75rem, 1.5rem / 2rem, 1.875rem / 2.25rem, 2.25rem / 2.5rem, 3rem / 1, 3.75rem / 1 |
| `--radius-xs` … `--radius-4xl`                                                                                                                                                                           | 0.125rem, 0.25rem, 0.375rem, 0.5rem, 0.75rem, 1rem, 1.5rem, 2rem                                                                                                     |
| `--inline-height`                                                                                                                                                                                        | 1.125rem: a badge's height, the most a mark inside a line of text takes, so it never stretches the line                                                              |
| `--line-cap`                                                                                                                                                                                             | The capital height of the text a badge sits in (registered with `@property`; `blocks.css` sets it on a badge's parent)                                               |
| `--shadow-2xs` … `--shadow-2xl`                                                                                                                                                                          | From a hairline under a card to a popup's deep shadow                                                                                                                |

Components color by role where one fits, so a theme restyles a meaning in light and dark at once.

- A role is mixed (`color-mix()`) from the few colors a theme sets. The mix is the same in light and dark.
- Only those colors, and the surface, have a dark value, under `:root[data-color-scheme='dark']` in `tokens.css`.
- There are no scales of steps. `--color-red-500` or `--color-accent-700` draws nothing, and `scripts/repo/color-roles.spec.ts` fails on one.

A few colors ignore the theme on purpose:

- **A sound's moving pictures** (the spectrogram and the visualizations) draw on a fixed dark box with a light blue for guides (`SOUND_BG`, `SOUND_ACCENT` in `packages/music/src/render/sound-frame.ts`). They are artwork, and they read the same in every theme.
- **`.au-chip-hue`** takes its color from the text's own hue (`--h`), so the same word always gets the same color.
- **The web app's `theme-color` meta tag** (`apps/web/src/app.html`) is a fixed dark navy: a meta tag can't read CSS variables.

Spacing and sizes are plain `rem` values written in each rule, with no variables. They are mostly in steps of 0.25rem (`padding: 0.75rem`, `gap: 0.375rem`). Font weights and letter spacing are plain values too (`font-weight: 600`, `letter-spacing: -0.025em`). The one exception is 500, which is `var(--weight-medium)`.

## Lining things up in a line of text

An icon, a mark or a badge in a line of text centers on the middle of that text's capitals. The middle is measured from the font itself. So it stays put whatever font a theme or the reader picks, and at any page font size.

- **An icon** uses the shared `.line-icon` class, sized by `--line-icon-size` in `em` (1em by default).
  - It rests on the baseline and moves down onto the capitals. So it works inline and in a flex row alike, as long as the row is `align-items: baseline`.
  - `align-items: center` centers on the line box instead, which each font fills differently.
  - An icon that is the whole of a button moves with the button (`.au-th-filter`). Moved alone, it would stick out of what you press, and axe could no longer measure the target.
- **A mark drawn by a hook rule**, such as a field's icon, the yes/no mark or the invalid flag, of height `h` in `em`, uses `vertical-align: calc(0.5cap - h / 2)`. Never use an offset tuned by eye (`-0.125em`, `-3px`). It fits one font and misses in the next.
- **A badge or a chip** uses the shared `.badge` rule ([Shared classes](#shared-classes)).
  - Its text is trimmed to the capitals and the baseline (`text-box`).
  - The text is centered in a pill of `--inline-height`.
  - The pill is shifted onto the surrounding text's capitals (`--line-cap`).
- **Text in another font inside a line**, such as monospace at `0.92em`, gets `line-height: 1`. That way its taller ascent and descent don't stretch the line.
- **Several chips are a line of text**, inline and spaced by margin, not a flex box. A box has no line for them to sit on, so they would sit at its top instead of on the text beside them.
- **Sizes inside a line are in `em` and `cap`**, and sizes of the page in `rem`. The **Text size** setting (`data-text-size`, `--text-scale` in `tokens.css`) and the browser's own font size both change the `html` font size, so both scale together.

`packages/viewer/src/render/alignment.svelte.spec.ts` holds the viewer to this. It checks Slate, Paper's serif and Terminal's monospace, with the system's fonts and at two page font sizes, in:

- a field list, a table, section titles and cell openers
- a task list and the outline
- the display settings' checkboxes

Every icon, mark and chip must be within 0.2px of the capitals' middle, and every row of fields equally tall.

## The reset

`reset.css` makes every element start plain, and a component sets only what it shows. After the reset:

- No element has margins or padding.
- Borders are solid at zero width, so `border-width: 1px` alone draws a line.
- `box-sizing` is `border-box`.
- Headings have the text's size and weight.
- Lists have no bullets.
- Links are in the text's color.
- Images, SVGs and media are blocks that fit their box.
- Controls take the surrounding font and color, with no background or corners.
- `[hidden]` hides an element, whatever a class says.

The page's font, line height (1.5) and tab size are set on `html` (and `:host`).

## A component's styles

Rules for a component's own elements go in its `<style>`, in `@layer components`. Use short class names that say what the element is (`.toolbar`, `.count`, `.close`), not how it looks. Svelte scopes them to the component by adding a hash class, so the names don't need a prefix.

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

A hover look applies only where the device can hover, so a tap on a phone doesn't leave it stuck. Write it as `@media (hover: hover) { &:hover { … } }`.

Svelte only scopes what it sees in the component's own markup. Reach the rest through `:global(…)`, inside a scoped selector so it stays the component's:

- **A class passed to a child component** (`<IconX class="icon">`, a `class` prop on any component). The element belongs to the child, so it has no hash. Write `.close :global(.icon)`.
- **Markup from `{@html}`** (markdown, highlighted code). Write `.body :global(p)`.
- **A class added from TypeScript** (`classList.add`, `className =`, an attachment). The element may be scoped, but the class isn't one Svelte saw, and Svelte drops an unused selector. Write `.row:global(.flash)`. A class set in markup with `class={…}` is scoped as usual.
- **Dark mode** beyond the roles switching. Write `:global([data-color-scheme='dark']) .x { … }`.

### Shared patterns

A pattern several components repeat, such as an icon button, a menu item or a popup panel, is one shared class. [Shared classes](#shared-classes) lists them.

- **Where it lives:** a stylesheet of `packages/viewer/src/render/`, in `@layer components`, rather than as a copy in each `<style>`.
- **One app only:** what only one app draws goes in that app's stylesheet.
- **Copies fail lint:** jscpd (`npm run lint`) fails on copied blocks.

A component puts the shared class on the element beside its own scoped class. The scoped class says only how this one differs (`class="popup menu"`, `.menu { width: 16rem; padding: 0.75rem }`). A scoped selector carries the component's hash, so it beats the shared rule in the same layer.

A shared rule with a modifier or a state (`.tool-button.compact`, `.icon-button:hover`) ties with the scoped class. Then the order the stylesheets happen to load in decides. So name the shared class in the override too (`.option.tool-button`).

## Global classes

- The `au-*` classes are public hooks that a reader's CSS targets ([css.md](css.md#custom-css)). They stay global, their looks are in `hooks.css`, and they are never renamed. A component still puts the hook class on its element, beside its own scoped class.
- `.sr-only` hides text from the eye and keeps it for screen readers (`layout.css`).
- `.screen-only` hides an element on paper (`layout.css`), with `!important` so a component's own `display` doesn't bring it back.
- `.viewer-page` is the body of a page that shows only the viewer: the exported page, the Chrome extension's panels.
- The [shared classes](#shared-classes).

## Shared classes

What several components draw alike is one class each. The element takes the shared class, and its scoped class keeps only what differs. A modifier (`.on`, `.compact`) is a second class beside the shared one.

### Controls (`controls.css`)

| Class                       | What it is                                                                                        | Used by                                                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.tool-button`              | A bordered button among others; hidden on paper; dimmed while disabled                            | TableToolbar, Pager, GroupToolbar, DiffView, CompareMenu, CopyDifferences, MaximizeButton                                                                             |
| `.tool-button.compact`      | The same, lower and in the surrounding text's size                                                | CaptureBrowser, SidePanel, PianoRoll (the spectrum switch), ContextMenu (the options, and the title's icon actions as squares)                                        |
| `.tool-button.on`           | Pressed, or the chosen one of several; keeps its colors under the pointer                         | TableToolbar (select rows), ContextMenu (checked options and actions), PianoRoll (spectrum on). TableToolbar's "differences only" is the same in the `changed` colors |
| `.tool-icon-button`         | A tool button led by an icon                                                                      | TableToolbar, SelectionBar, MaximizeButton                                                                                                                            |
| `.tool-select`              | A select among tool buttons, drawn like them; the page draws its list                             | DiffView, GroupToolbar, Pager, ScatterChart                                                                                                                           |
| `.quiet-field`              | A small field in code's type, framed only under the pointer or while typed in                     | CodeLanguage, BlockName                                                                                                                                               |
| `.code-tool`                | A small button in a code block's corner or the document's; `aria-pressed="true"` accents it       | CodeBlockTools (but in a table's code toolbar), MaximizeButton (there), Primitive (Copy), Preview and DocumentSearch (the document's corner)                          |
| `.icon-button`              | A button with no frame until hovered, mostly an icon alone; `aria-pressed="true"` keeps it tinted | FindBox, the app's +page (the options reference, the Format button, the cursor path), ChangelogDialog, ObjectView, ChartCloseButton                                   |
| `.thumb-button`             | A thumbnail with its caption under it, lit under the pointer                                      | Gallery, FramesView                                                                                                                                                   |
| `.primary-button`           | The action a dialog or a page asks for                                                            | WebMediaDialog, SiteHeader, the business page                                                                                                                         |
| `.secondary-button`         | The action beside it                                                                              | WebMediaDialog, the business page                                                                                                                                     |
| `.menu-item`                | A choice in a menu, lit under the pointer and the keyboard                                        | ContextMenu, ExportChoices                                                                                                                                            |
| `.tab`                      | A tab over a panel, accented while `aria-selected`                                                | VariantTabs, EditorTabs                                                                                                                                               |
| `.form-control`             | A text input, number or select                                                                    | DisplaySettingsMenu, the app's +page, CompareMenu, FilterMenu, CaptureBrowser, EncodingNotice                                                                         |
| `.check-label`              | A label holding its checkbox                                                                      | CompareMenu, FilterMenu, DisplaySettingsMenu, SidePanel                                                                                                               |
| `.checkbox`                 | A checkbox in the accent                                                                          | CompareMenu, FilterMenu, DisplaySettingsMenu, TableView, HeadCell                                                                                                     |
| `.search-field`             | A search box's frame, lit while typing; styles the magnifier and the input inside it              | FindBox, TableToolbar (always lit)                                                                                                                                    |
| `.link`                     | A link, or a button that reads as one                                                             | FilterMenu, ListView, ObjectView, Primitive, SaveViewBar, ExampleChangedBar, DocumentStructure, Outline, RefLink, Demo, the landing and business pages                |
| `.url-link`                 | A link the data holds, underlined faintly                                                         | Primitive (`au-link`, `au-image-link`, linked text)                                                                                                                   |
| `.chevron`, `.chevron.open` | The arrow of something that opens; turned while `.open` or while its `<details>` is open          | TableView (group rows), ObjectView, RefLink, PianoRoll, Outline (a text glyph). Sizes stay the component's                                                            |

### Boxes and labels (`blocks.css`, `layout.css`)

| Class                                            | What it is                                                                                                                                                                                                                                                        | Used by                                                                                                                                                                  |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.popup`                                         | A menu or small form over the page; its padding and layout are its own                                                                                                                                                                                            | CompareMenu, ContextMenu (`au-menu`), DisplaySettingsMenu, FilterMenu (`au-filter`), ExportChoices                                                                       |
| `.modal`                                         | A dialog opened with `showModal()`; its width and padding are its own                                                                                                                                                                                             | WebMediaDialog, ChangelogDialog, the app's DeleteDialog                                                                                                                  |
| `.listbox`                                       | A list of options under a field, in the top layer, the keys' option marked by `aria-selected`; its width and its options' layout are its own                                                                                                                      | FormulaInput (suggestions), FormulaName (computed columns), live-markdown (the `/` and `[!` lists, on CodeMirror's box)                                                  |
| `.question`, `.question-title`, `.question-body` | A modal asking one thing: its width and padding, its heading, what it means                                                                                                                                                                                       | WebMediaDialog, the web app's DeleteDialog                                                                                                                               |
| `.caps-title`                                    | A group's or section's name in small grey capitals over its lines                                                                                                                                                                                                 | DisplaySettingsFields, KeysDialog, the web app's PanelStrip                                                                                                              |
| `.find-panel`                                    | The box the search's field and matches open in                                                                                                                                                                                                                    | DocumentSearch                                                                                                                                                           |
| `.banner`                                        | A strip across the top about the whole page                                                                                                                                                                                                                       | with its tone below                                                                                                                                                      |
| `.banner.note`                                   | … telling                                                                                                                                                                                                                                                         | SaveViewBar, ExampleChangedBar                                                                                                                                           |
| `.banner.warn`                                   | … warning                                                                                                                                                                                                                                                         | Banner, the app's +page (the freeze report)                                                                                                                              |
| `.banner.error`                                  | … reporting an error                                                                                                                                                                                                                                              | Banner, Viewer (the parse error; it prints, so no `.screen-only`)                                                                                                        |
| `.ask-note`                                      | A note on a tint asking the reader about something: a sentence and its answers as small buttons (WebImagesOffer, MusicFence)                                                                                                                                      |
| `.screen-only`                                   | Gone on paper                                                                                                                                                                                                                                                     | BrandLine, DocumentSearch, FilterChips, GroupToolbar, Preview, SaveViewBar, TableView, the app's +page, Banner, ExampleChangedBar, Splitter                              |
| `.pager-row`                                     | A pager over or under a table or tiles, without the pager widening the box it sits in                                                                                                                                                                             | TableView, TilesView                                                                                                                                                     |
| `.tool-row`                                      | A row of tool buttons and the small, muted words between them                                                                                                                                                                                                     | GroupToolbar (`au-grouped`), SelectionBar (`au-selection`), Pager, DiffView                                                                                              |
| `.popup-form`, `.popup-field`                    | A popup holding a small form: its controls in a column, and a text field filling its width                                                                                                                                                                        | FilterMenu, GoToMenu                                                                                                                                                     |
| `.wrap-together`                                 | Controls that read as one phrase (Σ Revenue by channel, Price by city): a wrapping row moves them to the next line together                                                                                                                                       | GroupToolbar, ScatterChart                                                                                                                                               |
| `.toolbar-note`                                  | A note at the end of a table's or code's toolbar on what it shows ("CSV, decoded from base64")                                                                                                                                                                    | TableToolbar, SourceCode (offered by MarkdownData, toolbar-note.svelte.ts)                                                                                               |
| `.code-block`                                    | Text as written, in the code font on a tint                                                                                                                                                                                                                       | Value (`au-json`), Primitive (the source view), markdown's code blocks                                                                                                   |
| `.code-frame`, `.code-tools`                     | A code block and its buttons over its corner, shown on hover (code-blocks.ts); a table shown as code has a toolbar above instead                                                                                                                                  | Value, Primitive, markdown's code blocks (in a `.code-box` that keeps their place while one fills the window)                                                            |
| `.corner-tools`                                  | The document's buttons, 24px square, one under the other in a 2rem gutter the preview keeps on its right on screen (replacing the host's right padding), so they cover no content; shown on hover. The VS Code preview has neither: its search is on its top line | Preview, DocumentSearch                                                                                                                                                  |
| `.line-icon`                                     | An icon in a line of text, centered on its capitals; `--line-icon-size` sizes it ([Lining things up](#lining-things-up-in-a-line-of-text))                                                                                                                        | HeadCell (the headings' icons), TableView (the openers' and groups' chevrons), ObjectView (the sections' chevrons), Primitive (the warning marks), FilterMenu, BrandLine |
| `.badge`, `.bad`, `.changed`, `.info`            | A short tag in a line of text: a count, a kind, a state; the pill a chip (`.au-chip`) shares, centered on the text's capitals ([Lining things up](#lining-things-up-in-a-line-of-text))                                                                           | Primitive (the kind tags), CompareMenu, EditorTabs, AriaTree, RefLink, TableView (`changed`: counts and missing cells)                                                   |
| `.group-heading`                                 | The small capitals over a group of entries                                                                                                                                                                                                                        | ContextMenu                                                                                                                                                              |
| `.small-label`                                   | Small words in medium weight naming a field or on a small control                                                                                                                                                                                                 | DisplaySettingsMenu, the app's +page (the layout switch, the file actions)                                                                                               |
| `.small-note`                                    | Small, muted words about what they sit beside: a count, a byline, a note under a chart                                                                                                                                                                            | BarChart, BoxPlot, GraphView, ContextMenu, FindResults, Primitive, WebMediaDialog, Playlist, MusicFence, Gallery, ExportChoices, Descent                                 |
| `.error-note`                                    | A short line saying what went wrong, under what it is about                                                                                                                                                                                                       | FindBox, VariantTabs                                                                                                                                                     |
| `.readout`                                       | Small, muted figures beside what they count or time                                                                                                                                                                                                               | FindBox, TableToolbar (the search's matches), TableView (the row numbers), AudioClip, PeaksView, PianoRoll, Playlist                                                     |

### Charts (`charts.css`)

| Class                                    | What it is                                                                                | Used by                                                                                  |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `.chart`                                 | A chart's `<figure>`, caption above the plot                                              | BarChart, BoxPlot, LineChart, ScatterChart                                               |
| `.chart-plot`                            | The area a chart draws in, when its figure isn't a `.chart`                               | GraphView, Heatmap, HistogramChart                                                       |
| `.chart-header`                          | The line over a chart a table opened: its title, counts, controls and close button; wraps | ScatterChart, HistogramChart, GraphView, Heatmap (as one line of text, not a row)        |
| `.chart-title`                           | The chart's name in its caption                                                           | BarChart, LineChart, PieChart, ScatterChart, BoxPlot, HistogramChart, GraphView, Heatmap |
| `.legend`, `.legend-item`                | What each color stands for                                                                | ChartLegend (BarChart, LineChart, ScatterChart, GraphView), PianoRoll                    |
| `.swatch`, `.swatch.dot`, `.swatch.line` | A series' color (set inline): a square, a dot, a stroke                                   | BarChart, PieChart, PianoRoll; `.dot`: ScatterChart, GraphView; `.line`: LineChart       |
| `.axis-label`                            | The small numbers and names along an axis, in tabular figures                             | BarChart, LineChart, BoxPlot, ScatterChart, PianoRoll (Spectrogram's are fainter)        |
| `.axis`                                  | Text along an axis inside a chart's SVG: muted, 10px, tabular figures                     | BarChart, BoxPlot, CandleChart, ValueAxis                                                |
| `.chart-svg`                             | A chart's SVG as a block whose marks may draw past its edge                               | BarChart, BoxPlot, CandleChart                                                           |
| `.chart-caption`                         | The line of words over a chart's plot                                                     | BarChart, LineChart                                                                      |
| `.chart-row-label`, `.chart-row-value`   | A row's name and its figure, in a chart drawn as rows                                     | BarChart (across), BoxPlot                                                               |

### The apps' own

| Class                                                | What it is                                                | Used by                             |
| ---------------------------------------------------- | --------------------------------------------------------- | ----------------------------------- |
| `.site-page` (`site.css`)                            | The whole page under the header and the footer            | the landing page, the business page |
| `.site-icon-button`                                  | A square header button or link holding one icon           | the site header                     |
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

In dark mode, the page carries `data-color-scheme='dark'`. In the tag, the element `mountViewer` was given carries it instead. The color roles then switch to their dark values.

- A component that colors by role needs nothing more.
- A component that needs a different rule in dark writes `:global([data-color-scheme='dark']) .x { … }` in its `<style>`.
- A global stylesheet writes `[data-color-scheme='dark'] .au-x`.

## Container queries and breakpoints

An element that adapts to its own width uses a native container query against the nearest container. `.au-object` is one (`container-type: inline-size`). The widths in use step through 24, 28, 32, 36, 42, 48, 56, 64 and 72rem.

```css
.fields {
	grid-template-columns: minmax(0, 1fr);
	@container (width >= 32rem) {
		grid-template-columns: fit-content(14rem) minmax(0, 1fr);
	}
}
```

The viewport's breakpoints are 40rem, 48rem, 64rem and 80rem. Write `@media (width >= 48rem)` from a width up, and `@media (width < 48rem)` below it.

## Hosts

The layering works the same in every build. `layers.svelte.spec.ts` and the build outputs show it:

- **Web app** (`npm run build`): components' styles go into CSS files per route chunk, each opening with the order.
- **Exported page** (`npm run build:export`): one stylesheet, gzipped into the page. The page puts it in before it draws.
- **VS Code webview** (`npm run build:vscode`): one stylesheet beside one script.
- **Chrome extension** (`npm run build:extension`): one stylesheet per panel.
- **`<arbitrary-ui>`** (`npm run build:element`):
  - The shadow root adopts the stylesheet, with its `:root` rewritten to the element inside it (`apps/element/src/styles.ts`).
  - The components' styles are injected into the shadow root as `<style>` elements as they mount (`css: 'injected'`).
  - Inherited properties are reset on that element (`apps/element/src/element.css`).

## Checking a change by eye

1. `node scripts/check-visual.ts baseline` screenshots every example in light, dark and at phone width.
2. After a styling change, `node scripts/check-visual.ts compare` takes them again. It writes the differences to `screenshots/visual/report.html`.

A filter narrows both to the shots whose name contains it (`tables`, `dark-1400`).
