# Music

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)). It covers sound and music:

- Sound files and sounds inside data play.
- Synchronized lyrics follow the sound.
- Note data draws as a piano roll.
- Folders of songs play as playlists.

Its examples are under **Audio** in the example library.

## Sound

### Sound files

Sound files (`.mp3`, `.mpga`, `.mpeg`, `.wav`, `.flac`, `.ogg`, `.opus`, `.aac`, `.m4a`, `.weba`, `.webm`) open as a player across the page. It shows:

- **A waveform.** Click it to jump to that point.
- **A spectrogram** that scrolls as the sound plays. It reaches up to the highest frequency playback carries (24 kHz at 48 kHz), so a lossy file's cutoff shows.
- **Or a visualization** you pick instead of the spectrogram:
  - **Bars**: spectrum bars, as old music players had.
  - **Scope**: an oscilloscope.
  - **Tunnel**: rings flying outward.
  - **Stars**: a flight through stars.
  - **Birds**: a small flock for each band of the spectrum, in its color. Each flock flies as high as its band is loud and ripples on each beat.
- **Full screen** for the picture, with the lyrics sung over it in large type. Esc returns.
- **Its tags:** title, artist, album, year, track, genre, cover and lyrics.
- **Its stream:** length, sample rate, bit depth and channels.
- **Check quality**, described below.

Tags are read from MP3 (ID3), FLAC, Ogg Vorbis, Opus, M4A and WAV. A 150 MB FLAC plays and draws in seconds. Nothing is written back to the file.

### Check quality

**Check quality** tells you whether the file is the quality it claims. It reads and decodes the whole file, which takes seconds. A long MP3 is read a slice at a time, so a 66-minute one takes about 10 seconds.

It says what it found, for example:

- lossless, with sound up to 21.9 kHz
- a "lossless" file made from a lossy one, with nothing above 20 kHz
- a hi-res file upsampled from 48 kHz
- a lossy file re-encoded from another
- 24 bits that hold only 16
- where it clips

Under the result, the whole track is drawn as evidence. Frequency is linear up to the file's own top, so an encoder's cutoff stands out. The cutoff is marked.

### Sounds in data

- **Sounds inside data** play too. That covers `data:audio/…` URIs, base64 from text-to-speech APIs, and links to audio on the web.
- **Links to audio on the web** play from where they live. Each one asks before it first plays, because loading it tells that site your IP address. It doesn't ask if **Load media from URLs in opened files** is on in the display settings.
- **Paths to sound files beside the data** play when you open the data from a folder. For example, a dataset may list its clips as `clips/voice_123.mp3`.
- **Waveforms** in the data are drawn, not listed. That covers BBC audiowaveform JSON and a `peaks` or `waveform` list of levels.
- **Notes** draw as a piano roll that plays on a small synth. That covers `{ time, duration, midi }` events and Tone.js MIDI JSON. A MIDI number under a `midi` key, or a `pitch` beside a duration, reads as a note name: 60 is C4.

## In a folder's table

A folder's table in the web app can show **Artist**, **Album** and **Length** for its songs. These columns are hidden at first; you show them from the column list.

They're read from each song's tags at its start and its last 64 KB, never from the audio between. So a folder of FLAC files lists as quickly as one of MP3s.

## Playlists

To get a playlist, open several songs together. Or, in a folder that holds songs, pick **Playlist** among its modes, beside Tree, Flat and the icons. The songs are in file-name order.

- The track playing fills the page.
- The songs are listed beside it, under the playing song's cover when it has one.
- Click a song to play it. The next one starts when one ends.
- **Check the songs' quality**, under the list, checks the songs one after another. Use it, for example, to see whether a downloaded album is really lossless. It writes what each song turned out to be under its title. The song playing shows its full result.

The songs play on while you open other files. In the web app, a small player in the status bar shows:

- the song and its time
- the lyric line being sung, where there's room
- play and pause, the song before and after, and stop

The keyboard's media keys work too. Only the song playing is read from disk, and only as it plays.

The VS Code preview and the Chrome extension have no status bar. There, the songs stop when you leave their page.

## Lyrics

Synchronized lyrics show as lines with their times. That covers LRC, as `.lrc` files and lrclib.net write them.

Beside a sound, the lyrics follow it:

- The line being sung lights up, word by word when the file times words.
- It shows large under the waveform.
- Click a line to play from there.
- The waveform marks where each line starts.
- On a wide page the lyrics take a column of their own.

Lyrics come from:

- a field in the data
- the song's own tags (ID3 `SYLT`/`USLT`, `LYRICS` in FLAC, Ogg and Opus, M4A `©lyr`)
- a `song.lrc` beside `song.mp3`, which wins over the tags

Two examples show this:

- **Spoken lyrics** is read aloud by Windows' speech engine, so you can hear the timing match.
- **Songs and notes** puts that song and a MIDI tune in one markdown page, each with what to try.

## In markdown

A ` ```music ` block lists songs by their paths in the opened folder, or by their `https:` links on the web, one per line. Paths start from the markdown file's own folder (`songs/intro.mp3`, `../music/intro.flac`). A path that starts with `/` starts from the folder's root (`/music/intro.mp3`).

````md
```music
songs/02 Afternoon.mp3
```
````

### One song

One song plays inside the text. It shows:

- its cover, title and artist from its tags
- the waveform
- the spectrogram or a visualization, once it plays
- the line being sung, under the waveform

Its lyrics come from a `.lrc` beside it, or else from its tags. It plays on while you edit the markdown, and shows in the status bar as a playlist does.

Several songs play as a playlist, which goes on in the status bar as any playlist does.

### Lyrics in the block

A `.lrc` that the block lists shows in full under its song, each line with its time. The line being sung lights up, and a click on a line plays from there.

The `.lrc` goes with the song of the same name, or with the only song when there's one. Lyrics the block lists for no song show by themselves.

### Your own visualizer

A `.frag` or `.glsl` file that the block lists is a visualizer of your own. It is one more choice over the song's picture, named by its file, and works full screen too. In a playlist block, it is offered for each track.

It is a fragment shader in [Shadertoy](https://www.shadertoy.com)'s terms, so a Shadertoy audio shader pastes in as it is:

- The entry point is `mainImage(out vec4 fragColor, in vec2 fragCoord)`.
- It gets `iTime` and `iResolution`.
- The sound comes in as `iChannel0`. Its spectrum is in the top row (`y` 0.25) and its waveform in the bottom one (`y` 0.75).

It runs on the graphics card. There it can read only the sound and draw only pixels. It can't reach anything on the page, in your files or on the web.

- Full screen draws at most 720p, stretched to fit.
- A corner says how many frames a second it keeps up and the size it's drawn at.
- A shader that doesn't compile shows the error, with its own line numbers.
- With **Reduce motion** on in your system, a visualizer starts only when you pick it, because it may flash.

### What plays

- Songs play from the opened folder, and from `https:` links to sound files.
- A song on the web loads only once you agree. Until then the block says which sites its songs are on. Play asks first, as other sounds from the web do, and **Always load from the web** stops the asking. It is named by its file, gets no tags and no waveform, and streams from where it lives.
- Anything else, such as a page link or a Windows path, is named over the player as not played.
- A block of such links alone stays code.
- A link to a song elsewhere in the text stays a link.
- Its tags are read from the file's first 8 MB and last 128 bytes, not the whole file.

## Options

- `"format": "audio"`: a player for any link, a `data:audio/…` URI or base64 sound.
- `"view": "playlist"`: plays rows that each hold a sound, one after another.

## CSS hooks

These work like the app's own hooks ([customizing.md](../../docs/customizing.md#custom-css)):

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
| `.au-web-songs`                                          | A music block's note on songs from the web that wait for you to agree          |
| `.au-quality`, `.au-quality-report`                      | A song's quality check, and what it found                                      |
| `.au-quality-badge`, `.au-quality-picture`               | The verdict's tag (`.good`, `.doubtful`, `.bad`), the whole track's picture    |

## Translations

Music's words are in [src/i18n](src/i18n/en.yaml), under `music:`, in every language the app ships. Your own translation can cover them too: copy that section into your `xx.ui.yaml`.
