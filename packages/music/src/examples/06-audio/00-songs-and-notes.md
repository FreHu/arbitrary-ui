# Songs and notes

Arbitrary UI can also play sound files and sound inside data. The music player is more of a tech demo than something you need to have, but it is a fully featured gimmick competent enough to play your local music library. A folder of music files becomes a playlist, it will display synchronized lyrics, and render MIDI data as a live piano roll.

All of it also works inside markdown documents such as this one.

## A song with its lyrics

```music
songs-and-notes/spoken-lyrics.wav
songs-and-notes/spoken-lyrics.lrc
```

The song is a WAV file beside your document, a recording made by Windows' speech engine. Its lyrics are an LRC file beside it, timed word by word from where the engine said each word starts.

- Play it: the line being sung lights up word by word, and shows large under the waveform. A click on a line plays from there.
- The waveform marks where each line starts; a click on it jumps.
- Over the song, the spectrogram scrolls as it plays. There are a few alternative visualizations built in - **Bars**, **Scope**, **Tunnel**, **Stars** and **Birds**. They can be extended with custom shader files, you can get them from Shadertoy or write your own if you dare.
- You can **Full screen** the visualizer with lyrics on it.
- In the app, it plays on while you read and edit, and in the status bar once you open something else.

## A tune as notes

Four chords, as a MIDI file reads into JSON (Tone.js's format): each note a time, a length and a MIDI number, a track for each instrument. You don't configure anything, just open the right file. A MIDI song as data has a recognizable structure and the app knows it. So it draws as a piano roll, one row per pitch, and play on a small synth; 60 is middle C, C4. The individual notes are still data you can filter or make pie charts from, if that's your thing. Though I don't think the term "sheet music" originates from "spreadsheet".

```json
{
	"header": {
		"name": "Four chords",
		"ppq": 480,
		"tempos": [
			{
				"bpm": 110,
				"ticks": 0
			}
		]
	},
	"tracks": [
		{
			"name": "Melody",
			"channel": 0,
			"instrument": {
				"name": "electric piano"
			},
			"notes": [
				{
					"midi": 72,
					"time": 0.818,
					"duration": 0.273,
					"velocity": 0.811762179248035
				},
				{
					"midi": 76,
					"time": 1.364,
					"duration": 0.273,
					"velocity": 0.8900228582555428
				},
				{
					"midi": 78,
					"time": 1.636,
					"duration": 0.273,
					"velocity": 0.8891108068870381
				},
				{
					"midi": 79,
					"time": 1.909,
					"duration": 0.273,
					"velocity": 0.6404642848530784
				},
				{
					"midi": 81,
					"time": 2.182,
					"duration": 0.273,
					"velocity": 0.7410489627392962
				},
				{
					"midi": 79,
					"time": 2.455,
					"duration": 0.273,
					"velocity": 0.7174703274155035
				},
				{
					"midi": 71,
					"time": 2.727,
					"duration": 0.273,
					"velocity": 0.8492830082075671
				},
				{
					"midi": 73,
					"time": 3.545,
					"duration": 0.273,
					"velocity": 0.7963144907495007
				},
				{
					"midi": 71,
					"time": 3.818,
					"duration": 0.273,
					"velocity": 0.7991524380398914
				},
				{
					"midi": 71,
					"time": 4.091,
					"duration": 0.273,
					"velocity": 0.6410416483646258
				},
				{
					"midi": 72,
					"time": 4.364,
					"duration": 0.273,
					"velocity": 0.748335266369395
				},
				{
					"midi": 72,
					"time": 4.909,
					"duration": 0.273,
					"velocity": 0.7841408433392644
				},
				{
					"midi": 72,
					"time": 5.182,
					"duration": 0.273,
					"velocity": 0.7532179900445044
				},
				{
					"midi": 71,
					"time": 5.455,
					"duration": 0.273,
					"velocity": 0.6402527511119842
				},
				{
					"midi": 72,
					"time": 5.727,
					"duration": 0.273,
					"velocity": 0.8436206138692797
				},
				{
					"midi": 69,
					"time": 6,
					"duration": 0.273,
					"velocity": 0.8090233443304896
				},
				{
					"midi": 69,
					"time": 6.273,
					"duration": 0.273,
					"velocity": 0.8062895243056118
				},
				{
					"midi": 72,
					"time": 6.545,
					"duration": 0.273,
					"velocity": 0.6420149322599172
				},
				{
					"midi": 72,
					"time": 6.818,
					"duration": 0.273,
					"velocity": 0.6939802679233253
				},
				{
					"midi": 69,
					"time": 7.091,
					"duration": 0.273,
					"velocity": 0.8282837206497788
				},
				{
					"midi": 77,
					"time": 7.364,
					"duration": 0.273,
					"velocity": 0.6351258815266192
				},
				{
					"midi": 72,
					"time": 7.636,
					"duration": 0.273,
					"velocity": 0.8941844992339611
				},
				{
					"midi": 72,
					"time": 7.909,
					"duration": 0.273,
					"velocity": 0.8555165796540678
				},
				{
					"midi": 69,
					"time": 8.182,
					"duration": 0.273,
					"velocity": 0.6969253292307258
				},
				{
					"midi": 72,
					"time": 8.455,
					"duration": 0.273,
					"velocity": 0.8937294420786202
				},
				{
					"midi": 79,
					"time": 8.727,
					"duration": 0.273,
					"velocity": 0.8118722308427095
				},
				{
					"midi": 76,
					"time": 9,
					"duration": 0.273,
					"velocity": 0.7103081013076007
				},
				{
					"midi": 74,
					"time": 9.273,
					"duration": 0.273,
					"velocity": 0.6136038707569241
				},
				{
					"midi": 72,
					"time": 10.091,
					"duration": 0.273,
					"velocity": 0.8166239863727242
				},
				{
					"midi": 74,
					"time": 10.364,
					"duration": 0.273,
					"velocity": 0.7963841458316893
				},
				{
					"midi": 79,
					"time": 10.636,
					"duration": 0.273,
					"velocity": 0.6483811635989696
				},
				{
					"midi": 71,
					"time": 11.455,
					"duration": 0.273,
					"velocity": 0.6829469134099782
				},
				{
					"midi": 74,
					"time": 11.727,
					"duration": 0.273,
					"velocity": 0.7006320219486952
				},
				{
					"midi": 74,
					"time": 12,
					"duration": 0.273,
					"velocity": 0.7290452021174133
				},
				{
					"midi": 74,
					"time": 12.273,
					"duration": 0.273,
					"velocity": 0.6664562741294503
				},
				{
					"midi": 71,
					"time": 12.545,
					"duration": 0.273,
					"velocity": 0.7695148036815226
				},
				{
					"midi": 71,
					"time": 12.818,
					"duration": 0.273,
					"velocity": 0.7795623578131199
				},
				{
					"midi": 72,
					"time": 14.182,
					"duration": 0.273,
					"velocity": 0.7619532560929656
				},
				{
					"midi": 76,
					"time": 14.455,
					"duration": 0.273,
					"velocity": 0.7852578562684357
				},
				{
					"midi": 71,
					"time": 15,
					"duration": 0.273,
					"velocity": 0.677192773972638
				},
				{
					"midi": 72,
					"time": 15.273,
					"duration": 0.273,
					"velocity": 0.8302406331757084
				},
				{
					"midi": 72,
					"time": 15.818,
					"duration": 0.273,
					"velocity": 0.6669640980195254
				},
				{
					"midi": 77,
					"time": 16.091,
					"duration": 0.273,
					"velocity": 0.683988236496225
				},
				{
					"midi": 77,
					"time": 16.364,
					"duration": 0.273,
					"velocity": 0.6945230608340353
				},
				{
					"midi": 74,
					"time": 16.636,
					"duration": 0.273,
					"velocity": 0.6603662614244967
				},
				{
					"midi": 77,
					"time": 16.909,
					"duration": 0.273,
					"velocity": 0.896339439181611
				},
				{
					"midi": 72,
					"time": 17.182,
					"duration": 0.273,
					"velocity": 0.8027038770262152
				}
			]
		},
		{
			"name": "Bass",
			"channel": 1,
			"instrument": {
				"name": "synth bass"
			},
			"notes": [
				{
					"midi": 36,
					"time": 0,
					"duration": 1.091,
					"velocity": 0.9
				},
				{
					"midi": 36,
					"time": 1.091,
					"duration": 1.091,
					"velocity": 0.7
				},
				{
					"midi": 35,
					"time": 2.182,
					"duration": 1.091,
					"velocity": 0.9
				},
				{
					"midi": 35,
					"time": 3.273,
					"duration": 1.091,
					"velocity": 0.7
				},
				{
					"midi": 33,
					"time": 4.364,
					"duration": 1.091,
					"velocity": 0.9
				},
				{
					"midi": 33,
					"time": 5.455,
					"duration": 1.091,
					"velocity": 0.7
				},
				{
					"midi": 33,
					"time": 6.545,
					"duration": 1.091,
					"velocity": 0.9
				},
				{
					"midi": 33,
					"time": 7.636,
					"duration": 1.091,
					"velocity": 0.7
				},
				{
					"midi": 36,
					"time": 8.727,
					"duration": 1.091,
					"velocity": 0.9
				},
				{
					"midi": 36,
					"time": 9.818,
					"duration": 1.091,
					"velocity": 0.7
				},
				{
					"midi": 35,
					"time": 10.909,
					"duration": 1.091,
					"velocity": 0.9
				},
				{
					"midi": 35,
					"time": 12,
					"duration": 1.091,
					"velocity": 0.7
				},
				{
					"midi": 33,
					"time": 13.091,
					"duration": 1.091,
					"velocity": 0.9
				},
				{
					"midi": 33,
					"time": 14.182,
					"duration": 1.091,
					"velocity": 0.7
				},
				{
					"midi": 33,
					"time": 15.273,
					"duration": 1.091,
					"velocity": 0.9
				},
				{
					"midi": 33,
					"time": 16.364,
					"duration": 1.091,
					"velocity": 0.7
				}
			]
		},
		{
			"name": "Chords",
			"channel": 2,
			"instrument": {
				"name": "pad"
			},
			"notes": [
				{
					"midi": 60,
					"time": 0,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 64,
					"time": 0,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 67,
					"time": 0,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 59,
					"time": 2.182,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 62,
					"time": 2.182,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 67,
					"time": 2.182,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 57,
					"time": 4.364,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 60,
					"time": 4.364,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 64,
					"time": 4.364,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 57,
					"time": 6.545,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 60,
					"time": 6.545,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 65,
					"time": 6.545,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 60,
					"time": 8.727,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 64,
					"time": 8.727,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 67,
					"time": 8.727,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 59,
					"time": 10.909,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 62,
					"time": 10.909,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 67,
					"time": 10.909,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 57,
					"time": 13.091,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 60,
					"time": 13.091,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 64,
					"time": 13.091,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 57,
					"time": 15.273,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 60,
					"time": 15.273,
					"duration": 2.182,
					"velocity": 0.35
				},
				{
					"midi": 65,
					"time": 15.273,
					"duration": 2.182,
					"velocity": 0.35
				}
			]
		}
	]
}
```

## Bringing your own

- A sound file (MP3, FLAC, WAV, Ogg, Opus, M4A) opens as a player with its tags, its cover and its lyrics.
- A folder of songs plays as a playlist.
- A `.lrc` beside a song gives it lyrics, over the ones in its tags.
- A `.frag` in a music block is a visualizer of your own: the **CLAUDE.md with a soundtrack** example has one.
- A **Check quality** button that tries to determine if the file has the quality it claims to have. It's not audiophile grade but it can certainly point out accurately that the song you got from a free youtube downloader site has bad quality.
- There is also a video player. It will serve you if you need to quickly watch a screen recording from a bug report without opening another program. I'd still recomend VLC for your TV shows, because the app will only play what your browser can decode, which can differ by browser and OS.
