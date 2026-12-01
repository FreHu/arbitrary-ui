# packages/viewer

## Rules & gotchas

- `HiddenText.svelte` exports a `hiddenText` snippet rather than a component (a component per table cell cost ~20 µs).
- `lazy.ts` / `Lazy.svelte`: create once per file in `<script module>`, wait in specs with `expect.poll`, and never wrap a component that uses `bind:`.
- `copyText`, `copyFormats`, and `copyImage` (`render/clipboard.ts`) are the only promise-returning calls ESLint exempts from `no-floating-promises`.
- Inline workers (`search.worker.ts`, `select.worker.ts`, `validate.worker.ts`) are bundled into every host's single-file build — keep `select-work.ts` free of UI imports.
- Links from user data never target app routes — those components disable `svelte/no-navigation-without-resolve` with an explanatory comment.
- **Svelte is patched** (`patches/svelte+<version>.patch`, [docs/development.md](../../docs/development.md#patched-dependencies)):
  - Passes a visited set through `schedule_possible_effect_self_invalidation` so diamond derived graphs in tables aren't walked exponentially (fixed a 30–48 s freeze → 4 ms).
  - Not upstream yet: Svelte upgrades fail `npm install` until the patch is rebased or dropped once upstream fixes the walk.

## Testing

- Key helpers:
  - `render/table-testing.ts`: `show(value, auiOptions, format, more?)` (1400×1000 window, polls for `.au-table`), `showMarkdown`, `withPlugin`, `openHeadingMenu`, `closeMenu`, `settled`, `fromMore`.
  - `render/render-once.svelte.ts` (`renderOnce` + `renderView` so per-test cleanup preserves the shared render).
  - `render/keyboard-testing.ts` (`tabTo`, `focused`), `render/clipboard-testing.ts`, `render/schema-check-testing.svelte.ts` (`proxied`), and `render/*Testing.svelte`.
- Snapshots live in `render/__snapshots__/`.
