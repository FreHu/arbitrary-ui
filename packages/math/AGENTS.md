# Math plugin

What it does for the reader is in [README.md](README.md); what a plugin may do in [docs/plugins.md](../../docs/plugins.md).

## Where things are

- `src/syntax.ts`: the micromark constructs that find formulas, written as code the viewer's plugin draws (`<code class="language-math">`).
- `src/core.ts`: that syntax, all a host without the viewer needs.
- `src/viewer.ts`, `src/Formula.svelte`: drawing them.

## Testing

- Node specs (`*.spec.ts`): `npx vitest run --project math`.
- Rendering specs (`*.svelte.spec.ts`): `npx vitest run --project browser packages/math`, under the browser lock when other agents run.
