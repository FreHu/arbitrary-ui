# Music plugin

What it does for reader: [README.md](README.md). Plugin layout + what a plugin may do: [docs/plugins.md](../../docs/plugins.md). Specs: [docs/testing.md](../../docs/testing.md).

## Where things are

- `src/core.ts`: what it recognizes (values, structures, files) + its words - all a host without viewer needs.
- `src/viewer.ts`: whole plugin, with its components, icons, layout of a song's fields, its examples.
- `src/styles.css`: its global rules (its components' own are in their `<style>`).
- `src/render/SoundFrame.svelte` + `sound-frame.ts`: what every animated picture shares (Spectrogram, Visualizer, ShaderPicture, QualityPicture): its box, colors, frame loop with one clamp after a pause, canvas sizing.
- `src/render/fence-lines.ts`: a music block's lines sorted into songs, web songs, lyrics, shaders and skipped, lyrics paired with songs. `playlist-caption.ts`, `time-axis.ts`: the playlist's caption, the piano roll's seconds.
- `src/render/wav-for-specs.ts`: sound for specs: `wavUri` from samples, `toneUri` + `toneFile` a plain tone.
- `src/examples/`: its examples, written by `scripts/generate-examples.ts` (run by `npm run examples`). `scripts/speak-lyrics.ts` writes the spoken one (Windows only).
