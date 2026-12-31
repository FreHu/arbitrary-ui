# Styling

How to write a component's styles. It is for whoever changes the code. What a reader or a data file can restyle is in [css.md](css.md).

The styles are plain CSS: no framework and no utility classes. A theme or the reader changes tokens (custom properties). Each component has its rules in its own `<style>`, and what several components draw alike is one [shared class](#shared-classes).

## Where the styles are

Every host imports `@arbitrary-ui/shipped/layout.css`: the viewer's stylesheet, then each plugin's.

| File                                      | Holds                                                                            |
| ----------------------------------------- | -------------------------------------------------------------------------------- |
| `packages/viewer/src/render/tokens.css`   | The layer order and the tokens                                                   |
| `packages/viewer/src/render/reset.css`    | The reset: every element starts plain                                            |
| `packages/viewer/src/render/layout.css`   | The viewer's entry, and base rules such as the focus ring                        |
| `packages/viewer/src/render/hooks.css`    | The looks of the `au-*` hook classes                                             |
| `packages/viewer/src/render/controls.css` | Shared controls: buttons, menu items, tabs, fields, links                        |
| `packages/viewer/src/render/blocks.css`   | Shared boxes and labels: popups, banners, badges                                 |
| `packages/viewer/src/render/charts.css`   | What the charts draw alike                                                       |
| `packages/viewer/src/render/palette.css`  | Chart colors: `--cat-1` … `--cat-8`, `--cat-other`, `--scale-pos`, `--scale-neg` |
| `packages/viewer/src/themes/*.theme.css`  | The built-in themes                                                              |
| `apps/web/src/routes/site.css`            | What the site's pages draw alike                                                 |
| `apps/chrome/src/panel.css`               | What the Chrome extension's two panels draw alike                                |

The reset takes margins, padding, bullets, heading sizes, link colors and control looks away. So a component sets everything it shows. `border-width: 1px` alone draws a line.

## A component's styles

Name a class for what the element is (`.toolbar`, `.close`), not for how it looks. Svelte scopes it, so it needs no prefix.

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

- **Open with the order statement**, `@layer reset, base, components;`. The first stylesheet a browser meets sets the order, and that may be this one. `component-layers.spec.ts` fails without it.
- **Put a hover look in `@media (hover: hover)`**, or it sticks after a tap on a phone.
- **Color by role** (`--color-muted`), never by a fixed color. Then dark mode and themes work by themselves.
- **Give a box its background through `--page-bg`** when a table can lie in it: `--page-bg: …; background-color: var(--page-bg)`, opaque. The table's pinned cells paint that color over what scrolls under them. A row with a background of its own sets `--row-bg` the same way.
- **Write spacing and sizes as `rem` values**, mostly in steps of 0.25rem. The one weight with a variable is 500: `var(--weight-medium)`.
- **Use a shared class** before you write a button, a popup or a badge. jscpd fails the lint on a copied block.

Svelte scopes only what it sees in the component's own markup. Reach the rest through `:global(…)`, inside a scoped selector:

- **A class you pass to a child component:** `.close :global(.icon)`
- **Markup from `{@html}`:** `.body :global(p)`
- **A class added from TypeScript:** `.row:global(.flash)`. Without `:global`, Svelte drops the rule as unused.
- **A rule for dark mode:** `:global([data-color-scheme='dark']) .x { … }`. A global stylesheet writes `[data-color-scheme='dark'] .au-x`.

### Shared patterns

Put the shared class on the element beside its own scoped class, and write only what differs in the scoped one: `class="popup menu"`, then `.menu { width: 16rem }`. The scoped class wins.

**It ties with a shared rule that has a modifier or a state**, such as `.tool-button.compact` or `.icon-button:hover`. The order the files load in then decides. Name the shared class in your override too: `.option.tool-button`.

A new pattern that several components repeat goes into the viewer's stylesheet it fits, in `@layer components`. One that a single app draws goes into that app's stylesheet.

## Cascade layers

Our rules are in three layers. A later one beats an earlier one, whatever the selectors:

1. `reset`: `reset.css` alone
2. `base`: the tokens, bare elements, a few global classes
3. `components`: hook classes, shared classes, components' own rules

- **Leave a data file's CSS and themes unlayered.** That is why they win over ours without `!important`.
- **A hook rule that must beat a component's own rule** needs a heavier selector than one scoped class, as both are in `components`.
- **A host's own stylesheet** (`preview-page.css`, `element.css`) is unlayered too. Keep it to the few rules only that host needs.

## Tokens

They are in `tokens.css`. A theme sets them on `.au-root`.

| Tokens                                                                                                                                                                                                   | Values                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--color-canvas`, `--color-ink`, `--color-accent`, `--color-on-accent`; `--color-good`, `-bad`, `-warn`, `-info`                                                                                         | What a theme sets: the page, text, the accent, text on a filled accent; the meanings. A light value and a dark one                                                   |
| `--color-white`, `--color-black`                                                                                                                                                                         | `#fff`, `#000`                                                                                                                                                       |
| `--color-surface`, `-subtle`, `-tint`, `-line-faint`, `-line`, `-line-strong`, `-ink-soft`, `-muted`, `-faint`; `--color-code-background`, `--color-code-in-field`, `--color-code`, `--color-key`        | Neutral roles, mixed from the canvas (or the surface) and the ink                                                                                                    |
| `--color-accent-solid`, `-accent-soft`, `-accent-line`                                                                                                                                                   | Accent roles, mixed from the accent and the surface                                                                                                                  |
| `--control-on-border`, `-on-background`, `-on-color`                                                                                                                                                     | The chosen one of several buttons, and a switch that is on. A rule that colors one reads all three (`chosen-look.spec.ts`)                                           |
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

- **There are no scales of steps.** `--color-red-500` draws nothing, and `color-roles.spec.ts` fails on it.
- **A `var()` of a name nobody sets draws nothing**, and no browser says so. `css-variables.spec.ts` fails on one. Give a variable that a host or a theme may set a fallback: `var(--vscode-font-family, system-ui)`.
- **Only the colors a theme sets, and the surface, have a dark value.** Every other role is mixed from them, the same in light and dark. Add a role the same way.

These ignore the theme on purpose: a sound's moving pictures (`sound-frame.ts`), `.au-chip-hue`, which takes its color from the text, and the web app's `theme-color` meta tag, which can't read CSS variables.

## Lining things up in a line of text

An icon, a mark or a badge centers on the middle of the text's capitals, measured from the font. An offset tuned by eye (`-3px`) fits one font and misses in the next.

- **An icon:** the `.line-icon` class, sized by `--line-icon-size`. In a flex row, use `align-items: baseline`, not `center`: each font fills the line box differently.
- **An icon that is the whole of a button:** move the button, not the icon. It would stick out of what you press.
- **A mark drawn by a hook rule**, of height `h` in `em`: `vertical-align: calc(0.5cap - h / 2)`.
- **A badge or a chip:** the `.badge` class.
- **Text in another font in the line**, such as monospace: `line-height: 1`, so that it doesn't stretch the line.
- **Several chips:** leave them inline, spaced by margin. In a flex box they sit at its top, not on the text beside them.
- **Sizes** are in `em` and `cap` inside a line, and in `rem` elsewhere. The **Text size** setting then scales both.

`alignment.svelte.spec.ts` fails when one is more than 0.2px off, in three themes and two font sizes.

## Global classes

- **`au-*`** classes are public: a reader's CSS targets them ([css.md](css.md#custom-css)). Never rename one. A component puts it on the element beside its own scoped class.
- **`.sr-only`** hides text from the eye and keeps it for screen readers.
- **`.screen-only`** hides an element on paper.
- **`.viewer-page`** is the body of a page that shows only the viewer.

## Shared classes

Search the code for a class to see it in use. A modifier (`.on`, `.compact`) is a second class beside the shared one.

### Controls (`controls.css`)

| Class                                   | What it is                                                                                                        |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `.tool-button`                          | A bordered button among others; hidden on paper; dimmed while disabled                                            |
| `.tool-button.compact`                  | The same, lower and in the surrounding text's size                                                                |
| `.tool-button.on`                       | Pressed, or the chosen one of several; keeps its colors under the pointer                                         |
| `.button-group`                         | Buttons joined into one, a choice of one: the group takes the class, the chosen button says `aria-pressed="true"` |
| `.tool-icon-button`                     | A tool button led by an icon                                                                                      |
| `.split-button`                         | A button and the arrow of its menu, drawn as one: the two are its only children                                   |
| `.tool-select`                          | A select among tool buttons, drawn like them. The page draws every select's list                                  |
| `.quiet-field`                          | A small field in code's type, framed only under the pointer or while typed in                                     |
| `.code-tool`                            | A small button in a code block's corner or the document's; `aria-pressed="true"` accents it                       |
| `.icon-button`                          | A button with no frame until hovered, mostly an icon alone; `aria-pressed="true"` keeps it tinted                 |
| `.thumb-button`                         | A thumbnail with its caption under it, lit under the pointer                                                      |
| `.primary-button`                       | The action a dialog or a page asks for                                                                            |
| `.secondary-button`                     | The action beside it                                                                                              |
| `.menu-item`                            | A choice in a menu, lit under the pointer and the keyboard                                                        |
| `.keys-only`                            | A key to press, or a hint naming one: gone under a finger                                                         |
| `.reach`                                | Under a finger, a 44px target on a button of its own look; tool, code and icon buttons have it                    |
| `.tab`                                  | A tab over a panel, accented while `aria-selected`                                                                |
| `.form-control`                         | A text input, number or select                                                                                    |
| `.field-problem`                        | Why a field doesn't take what is typed, under it                                                                  |
| `.check-label`                          | A label holding its checkbox                                                                                      |
| `.checkbox`                             | A checkbox in the accent                                                                                          |
| `.search-field`                         | A search box's frame, lit while typing; styles the magnifier and the input inside it                              |
| `.link`                                 | A link, or a button that reads as one                                                                             |
| `.url-link`                             | A link the data holds, underlined faintly                                                                         |
| `.chevron`, `.chevron.open`             | The arrow of something that opens; turned while `.open` or while its `<details>` is open                          |
| `.panel`, `.panel-head`, `.panel-title` | A box laid over or beside the page, its heading line kept in sight, and its title                                 |

### Boxes and labels (`blocks.css`)

| Class                                            | What it is                                                                                                                                   |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `.popup`                                         | A menu or small form over the page; its padding and layout are its own                                                                       |
| `.modal`                                         | A dialog opened with `showModal()`; its width and padding are its own                                                                        |
| `.listbox`                                       | A list of options under a field, in the top layer, the keys' option marked by `aria-selected`; its width and its options' layout are its own |
| `.question`, `.question-title`, `.question-body` | A modal asking one thing: its width and padding, its heading, what it means                                                                  |
| `.caps-title`                                    | A group's or section's name in small grey capitals over its lines                                                                            |
| `.settings-title`                                | The heading of a section of the settings: its icon and its name, in the full text color                                                      |
| `.find-panel`                                    | The box the search's field and matches open in                                                                                               |
| `.banner`                                        | A strip across the top about the whole page                                                                                                  |
| `.banner.note`                                   | … telling                                                                                                                                    |
| `.banner.warn`                                   | … warning                                                                                                                                    |
| `.banner.error`                                  | … reporting an error                                                                                                                         |
| `.ask-note`                                      | A note in `.banner.note`'s colors asking the reader about something: a sentence and its answers as small buttons, below it where narrow      |
| `.pager-row`                                     | A pager over or under a table or tiles, without the pager widening the box it sits in                                                        |
| `.tool-row`                                      | A row of tool buttons and the small, muted words between them                                                                                |
| `.popup-form`, `.popup-field`                    | A popup holding a small form: its controls in a column, and a text field filling its width                                                   |
| `.wrap-together`                                 | Controls that read as one phrase (∑ Revenue by channel, Price by city): a wrapping row moves them to the next line together                  |
| `.toolbar-note`                                  | A note at the end of a table's or code's toolbar on what it shows ("CSV, decoded from base64")                                               |
| `.code-block`                                    | Text as written, in the code font on a tint                                                                                                  |
| `.code-frame`, `.code-tools`                     | A code block and its buttons over its corner, shown on hover                                                                                 |
| `.corner-tools`                                  | The document's buttons, one under the other in a gutter on the preview's right, shown on hover                                               |
| `.line-icon`                                     | An icon in a line of text, centered on its capitals; `--line-icon-size` sizes it                                                             |
| `.badge`, `.bad`, `.changed`, `.info`            | A short tag in a line of text: a count, a kind, a state; the pill a chip (`.au-chip`) shares, centered on the text's capitals                |
| `.group-heading`                                 | The small capitals over a group of entries                                                                                                   |
| `.small-label`                                   | Small words in medium weight naming a field or on a small control                                                                            |
| `.small-note`                                    | Small, muted words about what they sit beside: a count, a byline, a note under a chart                                                       |
| `.error-note`                                    | A short line saying what went wrong, under what it is about                                                                                  |
| `.readout`                                       | Small, muted figures beside what they count or time                                                                                          |
| `.banner-row`                                    | A banner's `.message` and the `.actions` that answer it, in one row; the buttons go under the words where narrow                             |

### Charts (`charts.css`)

| Class                                    | What it is                                                                                |
| ---------------------------------------- | ----------------------------------------------------------------------------------------- |
| `.chart`                                 | A chart's `<figure>`, caption above the plot                                              |
| `.chart-plot`                            | The area a chart draws in, when its figure isn't a `.chart`                               |
| `.chart-header`                          | The line over a chart a table opened: its title, counts, controls and close button; wraps |
| `.chart-title`                           | The chart's name in its caption                                                           |
| `.chart-about`                           | What a chart says beside its title (a count, how to read it), which its image has too     |
| `.legend`, `.legend-item`                | What each color stands for                                                                |
| `.swatch`, `.swatch.dot`, `.swatch.line` | A series' color (set inline): a square, a dot, a stroke                                   |
| `.axis-label`                            | The small numbers and names along an axis, in tabular figures                             |
| `.axis-line`                             | A line of an axis laid out around the SVG, as `.axis-label` is                            |
| `.axis`                                  | Text along an axis inside a chart's SVG: muted, 10px, tabular figures                     |
| `.chart-svg`                             | A chart's SVG as a block whose marks may draw past its edge                               |
| `.chart-caption`                         | The line of words over a chart's plot                                                     |
| `.chart-row-label`, `.chart-row-value`   | A row's name and its figure, in a chart drawn as rows                                     |

### The apps' own

The site's pages share the `.site-*` classes in `site.css`, and the landing page's own look is in `house.css`. The Chrome extension's panels share `.panel-page`, `.request-method` and `.request-size` in `panel.css`.

## Container queries and breakpoints

An element that adapts to its own width uses a container query against the nearest container, such as `.au-object`:

```css
.fields {
	grid-template-columns: minmax(0, 1fr);
	@container (width >= 32rem) {
		grid-template-columns: fit-content(14rem) minmax(0, 1fr);
	}
}
```

For the window's width, use 40, 48, 60 or 64rem where one fits. Write `@media (width >= 48rem)` from a width up, and `@media (width < 48rem)` below it.

## Checking a change by eye

With the dev server running:

1. Before your change, `node scripts/check-visual.ts baseline` takes a screenshot of every example, in light, dark and at phone width.
2. After it, `node scripts/check-visual.ts compare` writes the differences to `screenshots/visual/report.html`.

Add a filter to either to take fewer: `tables`, `dark-1400`.
