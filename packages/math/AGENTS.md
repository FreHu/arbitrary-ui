# Math plugin

What it does for reader: [README.md](README.md). Plugin layout + what a plugin may do: [docs/plugins.md](../../docs/plugins.md). Specs: [docs/testing.md](../../docs/testing.md).

## Where things are

- `src/syntax.ts`: micromark constructs that find formulas, written as code viewer's plugin draws (`<code class="language-math">`).
- `src/core.ts`: that syntax - all a host without viewer needs.
- `src/viewer.ts`, `src/Formula.svelte`: drawing them.
