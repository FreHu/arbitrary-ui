# Math plugin

- Temml is patched (`patches/temml+0.14.0.patch`, [docs/development.md](../../docs/development.md#patched-dependencies)): `\pdv` read only the last token of what it differentiates, so `\pdv{xy}{t}` drew ∂y/∂t and `\pdv{\mathbf{B}}{t}` failed to parse. The patch reads the whole argument, as upstream PR ronkok/Temml#157 does. `formula.svelte.spec.ts` fails if the patch stops applying; drop it once a Temml release has the fix.
