# Math plugin

What it does for reader: [README.md](README.md). Plugin layout + what a plugin may do: [docs/plugins.md](../../docs/plugins.md). Specs: [docs/testing.md](../../docs/testing.md).

## Where things are

- `src/markdown-math.ts`: micromark constructs that find formulas, written as code viewer's plugin draws (`<code class="language-math">`).
- `src/core.ts`: that syntax - all a host without viewer needs.
- `src/viewer.ts`, `src/Formula.svelte`: drawing them.

## Rules here

- Temml is patched (`patches/temml+0.14.0.patch`, [docs/development.md](../../docs/development.md#patched-dependencies)): `\pdv` read only the last token of what it differentiates, so `\pdv{xy}{t}` drew ∂y/∂t and `\pdv{\mathbf{B}}{t}` failed to parse. The patch reads the whole argument, as upstream PR ronkok/Temml#157 does. `formula.svelte.spec.ts` fails if the patch stops applying. Drop it once a Temml release has the fix.
