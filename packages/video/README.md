# Video

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)): a video file opens as the video, with what its file says about it.

## Video files

- **Opened** (`.mkv`, `.webm`, `.mp4`, `.m4v`, `.mov`): the video plays across the pane, streamed from the file as it plays; the whole file is never read at once. Below it:
  - its container, file size, length and size in pixels
  - the codecs of its picture and sound, and the sound's channels
  - every sound track and subtitle track, with its language and title, when there are several or any subtitles
- What plays is what the browser decodes: H.264, VP8, VP9 and AV1 pictures, HEVC where the graphics card decodes it; AAC, Opus, Vorbis, FLAC and MP3 sound. A picture in MPEG-2, DivX/Xvid or ProRes doesn't play, and a note under the player says so. Dolby (AC-3, E-AC-3) and DTS sound play where the browser decodes them, which some do through Windows: the details name the codec either way.
- **Subtitles inside the file** (SRT, ASS and WebVTT in MKV; timed text and WebVTT in MP4) are in the player's captions menu, named by their title or language. A track is read from the file when you pick it, in a fraction of a second through the file's index; a forced track (signs, a line in another language) shows on its own. An MKV whose index leaves its subtitles out is read through once, with how much is done under the player. Picture subtitles (PGS, VobSub) are listed in the details only.
- A `.webm` holding only sound opens as a song (the Music plugin's).
- A path to a video file in data, in the opened folder, plays the same way; in a table cell it stays the path.

The headers are read by the formats' specs: [Matroska](https://www.matroska.org/technical/elements.html) (WebM is its subset) and ISO/IEC 14496-12 (MP4, QuickTime).
