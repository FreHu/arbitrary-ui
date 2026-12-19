# apps/element

`<arbitrary-ui>` custom element (`src/element.ts`, `ArbitraryUiElement`). Usage: [docs/embedding.md](../../docs/embedding.md).

## Rules here

- **Built as an app (`base: './'`), not library mode**, so workers and `@font-face` assets emit as files in `build/chunks/` and `build/assets/` instead of being inlined. ES module scripts do not load over `file://` (exported pages handle local disk opening).
- **Shadow DOM style isolation**:
  - Page CSS must go through `scoped` (`src/styles.ts`, rewrites `:root` to the page element).
  - `@font-face` rules must also be adopted into `document` once (Chromium ignores them in shadow roots), skipping families already in `document.fonts` (`pageFamilies`).
  - `viewerSheet` is built once and shared across all tag instances.
- **Pre-upgrade properties**: module scripts run after page scripts, so properties set before definition sit on the element and shadow class fields. New properties must go into `PROPERTIES` as accessors (`#takeOverProperties`), never class fields.
- `src/main.ts` registers the tag only if the name is still free (avoids throwing if a second bundle loads).
- Property updates batch in a microtask (`#changed`); `disconnectedCallback` tears down the viewer only if still disconnected after the microtask so moving the tag preserves state.
- The tag keeps nothing in the page's storage: that is the page's. Web media load without asking only from the sites `web-media` names.

## Testing

- `src/element.svelte.spec.ts` (browser) uses local `tag()` and `add()` helpers (no `*-testing.ts` files). `src/styles.spec.ts` and `src/show-in-source.spec.ts` run in Node.
