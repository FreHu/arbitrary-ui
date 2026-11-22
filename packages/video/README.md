# Video

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)). A video file opens as the video, together with what its file says about it.

## Video files

When you open a video file (`.mkv`, `.webm`, `.mp4`, `.m4v`, `.mov`), the video plays across the pane. It streams from the file as it plays, so the whole file is never read at once. Below it you see:

- its container, file size, length and size in pixels
- the codecs of its picture and sound, and the sound's channels
- every sound track and subtitle track, with its language and title, when there are several tracks or any subtitles

### What plays

What plays is what the browser can decode:

- **Pictures:** H.264, VP8, VP9 and AV1. HEVC plays where the graphics card decodes it.
- **Sound:** AAC, Opus, Vorbis, FLAC and MP3.
- **Doesn't play:** pictures in MPEG-2, DivX/Xvid or ProRes. A note under the player says so.
- **Depends on the browser:** Dolby (AC-3, E-AC-3) and DTS sound. Some browsers decode it through Windows. The details name the codec either way.

### Subtitles

Subtitles inside the file appear in the player's captions menu, named by their title or language. These kinds are read:

- SRT, ASS and WebVTT in MKV
- timed text and WebVTT in MP4

A track is read from the file when you pick it. Through the file's index, this takes a fraction of a second. A forced track, such as signs or a line in another language, shows by itself.

Some MKV files have an index that leaves the subtitles out. Such a file is read through once, and the player shows how much is done.

Picture subtitles (PGS, VobSub) are only listed in the details.

### Other cases

- A `.webm` that holds only sound opens as a song, through the Music plugin.
- A path to a video file in the opened folder, written in data, plays the same way. In a table cell it stays a path.

The headers are read according to the formats' specs: [Matroska](https://www.matroska.org/technical/elements.html) (WebM is a subset of it) and ISO/IEC 14496-12 (MP4, QuickTime).
