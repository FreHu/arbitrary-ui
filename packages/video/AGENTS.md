# Video plugin

- Only the file's ends are read (`VIDEO_READS`) — video files can be gigabytes, and the player streams the rest via `localFile`.
- What plays depends on codecs, not container: show a note under the player only when the browser fails (error, no picture); never guess Dolby/DTS support from codec name.
- `src/infer/video-testing.ts`: `matroskaWithLines`, `mp4WithLines`, and read-counting test reader.
- Playwright's Chromium lacks H.264, HEVC, and AAC decoders — browser specs test VP8/VP9 in WebM (built with `MediaRecorder`).
