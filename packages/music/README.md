# Music

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)): sound files and sounds inside data play, synchronized lyrics follow them, note data draws as a piano roll, and folders of songs play as playlists. Its examples are under **Audio** in the example library.

## Sound

- **Sound files** (`.mp3`, `.mpga`, `.mpeg`, `.wav`, `.flac`, `.ogg`, `.opus`, `.aac`, `.m4a`, `.weba`, `.webm`) open as a player across the page:
  - a waveform you can click to jump
  - a spectrogram that scrolls as it plays, up to the highest frequency playback carries (24 kHz at 48 kHz), so a lossy file's cutoff shows, or a visualization picked over it: spectrum **Bars** as old music players had, an oscilloscope (**Scope**), a **Tunnel** of rings flying outward, a flight through **Stars**, **Birds**: a small flock for each band of the spectrum, in its colour, flying as high as its band is loud and rippling on each beat
  - **Full screen** for the picture, with the lyrics sung over it in large type; Esc returns
  - its tags: title, artist, album, year, track, genre, cover, lyrics
  - its stream: length, sample rate, bit depth, channels
  - **Check quality**: whether the file is the quality it claims. It reads and decodes the whole file (seconds; a long MP3 a slice at a time, so a 66-minute one takes about 10) and says what it found: lossless, sound up to 21.9 kHz; a "lossless" file made from a lossy one, nothing above 20 kHz; a hi-res file upsampled from 48 kHz; a lossy file re-encoded from another; 24 bits that hold only 16; where it clips. The whole track draws under it as evidence, frequency linear up to the file's own top, where an encoder's cutoff stands out, marked.

  Tags are read from MP3 (ID3), FLAC, Ogg Vorbis, Opus, M4A and WAV. A 150 MB FLAC plays and draws in seconds, and nothing is written back to the file.

- **Sounds inside data** play too: `data:audio/…` URIs, base64 from text-to-speech APIs, and links to audio on the web, which play from where they live, once the reader agrees: each asks before it first plays, as loading it tells that site the reader's IP address, unless **Load images and sounds from the web** is on in the display settings.
- **Paths to sound files beside the data** (`clips/voice_123.mp3`, as a dataset lists its clips) play when the data is opened from a folder.
- **Waveforms** in the data (BBC audiowaveform JSON, a `peaks` or `waveform` list of levels) are drawn, not listed.
- **Notes** (`{ time, duration, midi }` events, Tone.js MIDI JSON) draw as a piano roll that plays on a small synth. A MIDI number under a `midi` key, or a `pitch` beside a duration, reads as a note name: 60 is C4.

## In a folder's table

A folder's table in the web app can show **Artist**, **Album** and **Length** for its songs: hidden at first, shown from the column list. They're read from each song's tags at its start and its last 64 KB, never the audio between: a folder of FLAC files lists as quickly as one of MP3s.

## Playlists

Open several songs together, or pick **Playlist** among the modes of a folder that holds songs, beside Details and Tree. The list is in file-name order:

- The track playing fills the page.
- The songs are listed beside it, under the playing song's cover when it has one.
- Click one to play it. The next starts when one ends.
- The songs play on while you open other files. In the web app a small player in the status bar shows the song, its time and the lyric line being sung where there's room, with play and pause, the song before and after, and stop. The keyboard's media keys work too. Only the song playing is read from disk, and only as it plays. In the VS Code preview and the Chrome extension, which have no status bar, the songs stop with their page.
- **Check the songs' quality**, under the list, checks them one after another (a downloaded album: is it the lossless it says?) and writes what each turned out to be under its title; the song playing shows its full result.

## Lyrics

- Synchronized lyrics (LRC, as `.lrc` files and lrclib.net write them) show as lines with their times.
- Beside a sound, they follow it:
  - The line being sung lights up, word by word when the file times words.
  - It shows large under the waveform.
  - Click a line to play from there.
  - The waveform marks where each line starts.
  - On a wide page they take a column of their own.
- Lyrics come from:
  - a field in the data
  - the song's own tags (ID3 `SYLT`/`USLT`, `LYRICS` in FLAC, Ogg and Opus, M4A `©lyr`)
  - a `song.lrc` beside `song.mp3`, which wins over the tags
- The **Spoken lyrics** example is read aloud by Windows' speech engine, so you can hear the timing match.
- The **Songs and notes** example puts that song and a MIDI tune in one markdown page, each with what to try.

## In markdown

A ` ```music ` block lists songs by their paths in the opened folder, one per line, from the markdown file's own folder (`songs/intro.mp3`, `../music/intro.flac`, `/music/intro.mp3` from the folder's root):

````md
```music
songs/02 Afternoon.mp3
```
````

- One song plays in the text: its cover, title and artist from its tags, the waveform, and the spectrogram or a visualization once it plays. Its lyrics come from a `.lrc` beside it, or else from its tags, and the line being sung shows under the waveform. It plays on while you edit the markdown, and in the status bar as a playlist does.
- A `.lrc` the block lists shows in full under its song, each line with its time: the line being sung lights up, and a click on one plays from there. It goes with the song of the same name, or with the only song when there's one. Lyrics the block lists for no song show on their own.
- A `.frag` or `.glsl` the block lists is a visualizer of your own: one more choice over the song's picture (each track's, when the block is a playlist), named by its file, full screen included. It's a fragment shader in [Shadertoy](https://www.shadertoy.com)'s terms: `mainImage(out vec4 fragColor, in vec2 fragCoord)` with `iTime`, `iResolution` and the sound as `iChannel0`, its spectrum in the top row (`y` 0.25) and its waveform in the bottom one (`y` 0.75), so a Shadertoy audio shader pastes in as it is. It runs on the graphics card, where it can read only the sound and draw only pixels: nothing on the page, in your files or on the web. Full screen draws at most 720p, stretched to fit; a corner says how many frames a second it keeps up and the size it's drawn at. A shader that doesn't compile shows the error, by its own line numbers. With **Reduce motion** on in your system, a visualizer starts only when you pick it, as it may flash.
- Several songs play as a playlist, which goes on in the status bar as any playlist does.
- Only files in the opened folder play. A link or anything else that isn't such a path is named over the player as not played, and a block of links alone stays code. A link to a song elsewhere in the text stays a link.
- Its tags are read from the file's first 8 MB and last 128 bytes, not the whole of it.

## Hints

- `"format": "audio"`: a player for any link, a `data:audio/…` URI or base64 sound.
- `"view": "playlist"`: plays rows that each hold a sound one after another.

## CSS hooks

As the app's own ([customizing.md](../../docs/customizing.md#custom-css)):

| Hook                                                     | What it is                                                                     |
| -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `.au-audio`, `.au-sung`                                  | A sound's player, and the lyric line being sung under its waveform             |
| `.au-sound-picture`, `.au-spectrogram`, `.au-visualizer` | What plays under the waveform: the picker and the spectrogram or visualization |
| `.au-sung-full`                                          | The lyrics sung over a full-screen picture                                     |
| `.au-lyrics`, `.au-lyric`                                | Synchronized lyrics, each line (`aria-current` on the one being sung)          |
| `.au-playlist`, `.au-tracks`, `.au-track`                | A playlist, its list of songs, each song (`aria-current` on the one playing)   |
| `.au-now-playing`, `.au-now-lyric`                       | The player in the status bar, and the lyric line being sung in it              |
| `.au-music`                                              | A ` ```music ` block's songs in markdown                                       |
| `.au-shader`                                             | A visualizer drawn from a `.frag` a music block lists                          |
| `.au-quality`, `.au-quality-report`                      | A song's quality check, and what it found                                      |
| `.au-quality-badge`, `.au-quality-picture`               | The verdict's tag (`.good`, `.doubtful`, `.bad`), the whole track's picture    |

## Translations

Music's words are in [src/i18n](src/i18n/en.yaml), under `music:`, in every language the app ships. A translation of your own can cover them too: copy that section into your `xx.ui.yaml`.
