# Music plugin

What it does for the reader is in [README.md](README.md); what a plugin may do in [docs/plugins.md](../../docs/plugins.md).

## Where things are

- `src/core.ts`: what it recognises (values, structures, files) and its words: all a host without the viewer needs.
- `src/viewer.ts`: the whole plugin, with its components, icons, the layout of a song's fields and its examples.
- `src/styles.css`: its global rules (its components' own are in their `<style>`).
- `src/examples/`: its examples, written by `scripts/generate-examples.ts` (run by `npm run examples`); `scripts/speak-lyrics.ts` writes the spoken one (Windows only).

## Testing

- Node specs (`*.spec.ts`): `npx vitest run --project music`.
- Rendering specs (`*.svelte.spec.ts`): `npx vitest run --project browser packages/music`, under the browser lock when other agents run.
