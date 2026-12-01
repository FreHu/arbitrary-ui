# Music plugin

- `src/render/SoundFrame.svelte` + `sound-frame.ts`: shared box, colors, frame loop (one clamp after a pause), and canvas sizing for animated pictures.
- `src/render/fence-lines.ts`: sorts a music block's lines into songs, web songs, lyrics, shaders, and skipped.
- `src/render/wav-for-specs.ts`: `wavUri`, `toneUri`, `toneFile` for specs.
- `scripts/speak-lyrics.ts`: writes the spoken example (Windows only).
