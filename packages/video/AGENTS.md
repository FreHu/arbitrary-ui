# Video plugin

What it does for the reader is in [README.md](README.md); what a plugin may do in [docs/plugins.md](../../docs/plugins.md).

## Where things are

- `src/core.ts`: the file type and the value kinds, all a host without the viewer needs.
- `src/viewer.ts`: the plugin for the viewer: the player, and an opened video's layout (the player across the pane, its details below).
- `src/infer/video-format.ts`: what the headers say, Matroska/WebM by EBML elements, MP4/QuickTime by boxes; `src/infer/video.ts`: the document, the extensions, the codecs Chromium doesn't decode.
- `src/render/VideoValue.svelte`: the player, streaming the file through the host (`localFile`); `src/i18n/`: its words.
- `src/infer/video-testing.ts`: builds Matroska and MP4 headers in specs.

## Rules here

- Only the file's ends are read (`VIDEO_READS`): a video is gigabytes, and the player streams the rest from the file.
- What plays depends on the codecs, not the container. A note under the player says why only when the browser failed (an error, no picture): whether Dolby or DTS sound plays depends on the browser and the computer, so it isn't guessed from the codec.

## Testing

- Node specs (`*.spec.ts`): `npx vitest run --project video`.
- Rendering specs (`*.svelte.spec.ts`): `npx vitest run --project browser packages/video`, under the browser lock when other agents run. Playwright's Chromium has no H.264, HEVC or AAC decoders: a spec plays VP8 or VP9 in WebM, which a `MediaRecorder` makes.
