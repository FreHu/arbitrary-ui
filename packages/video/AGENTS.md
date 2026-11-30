# Video plugin

What it does for reader: [README.md](README.md). Plugin layout + what a plugin may do: [docs/plugins.md](../../docs/plugins.md). Specs: [docs/testing.md](../../docs/testing.md).

## Where things are

- `src/core.ts`: file type + value kinds - all a host without viewer needs.
- `src/viewer.ts`: plugin for viewer: player + opened video's layout (player across pane, details below).
- `src/infer/video-format.ts`: what headers say - Matroska/WebM by EBML elements, MP4/QuickTime by boxes.
- `src/infer/video.ts`: document, extensions, codecs Chromium doesn't decode.
- `src/render/VideoValue.svelte`: player, streams file through host (`localFile`). its subtitle tracks' names: `subtitle-label.ts`. `src/i18n/`: its words.
- `src/infer/subtitles.ts`: text subtitles inside a file, read a track at a time: Matroska by Cues index (else one read of whole file), MP4 by sample tables.
  - `src/render/attach-subtitles.ts` adds them to player as its own tracks.
  - `player-subtitles.svelte.ts` keeps whether one is being read.
- `src/infer/ebml.ts`, `src/infer/boxes.ts`: reading Matroska elements + MP4 boxes, for headers + subtitles.
- `src/infer/video-testing.ts`: builds Matroska + MP4 files in specs, headers + subtitle lines (`matroskaWithLines`, `mp4WithLines`), + reader that counts what it reads.

## Rules here

- only file's ends read (`VIDEO_READS`) - video is gigabytes, player streams rest from file.
- what plays depends on codecs, not container.
  - note under player says why only when browser failed (error, no picture).
  - whether Dolby or DTS sound plays depends on browser + computer -> not guessed from codec.

## Testing

- Playwright's Chromium has no H.264, HEVC, AAC decoders -> spec plays VP8 or VP9 in WebM, which a `MediaRecorder` makes.
