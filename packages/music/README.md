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

  Tags are read from MP3 (ID3), FLAC and WAV. A 150 MB FLAC plays and draws in seconds, and nothing is written back to the file.

- **Sounds inside data** play too: `data:audio/…` URIs, base64 from text-to-speech APIs, and links to audio on the web, which play from where they live, once the reader agrees: each asks before it first plays, as loading it tells that site the reader's IP address, unless **Load images and sounds from the web** is on in the display settings.
- **Paths to sound files beside the data** (`clips/voice_123.mp3`, as a dataset lists its clips) play when the data is opened from a folder.
- **Waveforms** in the data (BBC audiowaveform JSON, a `peaks` or `waveform` list of levels) are drawn, not listed.
- **Notes** (`{ time, duration, midi }` events, Tone.js MIDI JSON) draw as a piano roll that plays on a small synth. A MIDI number under a `midi` key, or a `pitch` beside a duration, reads as a note name: 60 is C4.

## Playlists

Open several songs together, or use the play button on a sidebar folder that holds songs. The list is in file-name order:

- The track playing fills the page.
- The songs are listed beside it.
- Click one to play it. The next starts when one ends.
- **Check the songs' quality** checks them one after another (a downloaded album: is it the lossless it says?) and writes what each turned out to be under its title; the song playing shows its full result.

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
  - the song's own tags (ID3 `SYLT`/`USLT`, FLAC `LYRICS`)
  - a `song.lrc` beside `song.mp3`, which wins over the tags
- The **Spoken lyrics** example is read aloud by Windows' speech engine, so you can hear the timing match.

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
| `.au-quality`, `.au-quality-report`                      | A song's quality check, and what it found                                      |
| `.au-quality-badge`, `.au-quality-picture`               | The verdict's tag (`.good`, `.doubtful`, `.bad`), the whole track's picture    |

## Translations

Music's words are in [src/i18n](src/i18n/en.yaml), under `music:`, in every language the app ships. A translation of your own can cover them too: copy that section into your `xx.ui.yaml`.

## Inside

- `src/core.ts`: what it recognises (values, structures, files) and its words: all a host without the viewer needs.
- `src/viewer.ts`: the whole plugin, with its components, icons, the layout of a song's fields and its examples.
- `src/styles.css`: its global rules (its components' own are in their `<style>`).
- `src/examples/`: its examples, written by `scripts/generate-examples.ts` (run by `npm run examples`); `scripts/speak-lyrics.ts` writes the spoken one (Windows only).
