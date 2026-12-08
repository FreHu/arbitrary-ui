/**
 * Writes packages/music/scripts/spoken-lyrics.json: lyrics read aloud by Windows' own
 * speech engine (SAPI, offline), with enhanced LRC (a time per word) taken from where the engine
 * says each word starts, so the lyrics on screen match what plays. Windows only; run it again
 * only to change the words: `node packages/music/scripts/speak-lyrics.ts`.
 *
 * SAPI reports a word's audio position as if the output were 16 kHz 16-bit whatever it is, so it
 * speaks at that rate, where the times are true, and the audio is shrunk to 8 kHz 8-bit here,
 * which moves no word.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const VOICE = 'Microsoft Zira Desktop';
const LINES = [
	'Rows of numbers wake at dawn,',
	'every column finds its name.',
	'Dates remember where they went,',
	'totals never stay the same.',
	'Open files and let them sing,',
	'nothing leaves the page tonight.',
	'Every value, everything,',
	'drawn in waves of sound and light.'
];
/** Sets the pause between lines, as a singer breathes. */
const PAUSE_MS = 500;

const dir = mkdtempSync(join(tmpdir(), 'speak-lyrics-'));
try {
	const wavPath = join(dir, 'speech.wav');
	const linesPath = join(dir, 'lines.json');
	writeFileSync(linesPath, JSON.stringify(LINES));
	const ps = `
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SelectVoice('${VOICE}')
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$s.SetOutputToWaveFile('${wavPath}', $fmt)
$words = New-Object System.Collections.ArrayList
$s.add_SpeakProgress({ param($sender, $e) [void]$words.Add(@{ ms = $e.AudioPosition.TotalMilliseconds; text = $e.Text }) })
$p = New-Object System.Speech.Synthesis.PromptBuilder
foreach ($line in (Get-Content -Raw '${linesPath}' | ConvertFrom-Json)) {
	$p.AppendText($line)
	$p.AppendBreak([TimeSpan]::FromMilliseconds(${PAUSE_MS}))
}
$s.Speak($p)
$s.Dispose()
$words | ConvertTo-Json -Compress
`;
	const words = JSON.parse(
		execFileSync('powershell', ['-NoProfile', '-Command', ps], {
			encoding: 'utf8'
		})
	) as { ms: number; text: string }[];

	// The engine says the words in order: each line takes as many as it has.
	const perLine = LINES.map((l) => l.split(/\s+/).filter(Boolean));
	const count = perLine.reduce((n, w) => n + w.length, 0);
	if (words.length !== count)
		throw new Error(`${words.length} words spoken, ${count} written`);
	let next = 0;
	const stamp = (ms: number) => {
		const cs = Math.round(ms / 10);
		const m = Math.floor(cs / 6000);
		const s = ((cs % 6000) / 100).toFixed(2).padStart(5, '0');
		return `${String(m).padStart(2, '0')}:${s}`;
	};
	const lrc = [
		'[ti:Spoken lyrics]',
		`[ar:${VOICE.replace(/ Desktop$/, '')}]`,
		'[by:scripts/speak-lyrics.ts, from where the speech engine said each word starts]',
		...perLine.map((ws) => {
			const timed = ws.map((w) => {
				const at = words[next++].ms;
				return `<${stamp(at)}>${w}`;
			});
			return `[${timed[0].slice(1, 9)}]${timed.join(' ')}`;
		})
	].join('\n');

	const wav = shrink(readFileSync(wavPath));
	// Beside this script: the songs-and-notes example is made from it (generate-examples.ts).
	const out = join(import.meta.dirname, 'spoken-lyrics.json');
	writeFileSync(
		out,
		`${JSON.stringify(
			{
				title: 'Spoken lyrics',
				artist: `${VOICE.replace(/ Desktop$/, '')}, Windows speech`,
				sound: `data:audio/wav;base64,${wav.toString('base64')}`,
				lyrics: lrc
			},
			null,
			'\t'
		)}\n`
	);
	console.log(
		`wrote ${out}: ${words.length} words, ${wav.length} bytes of WAV`
	);
} finally {
	rmSync(dir, { recursive: true, force: true });
}

/** Turns a 16 kHz 16-bit mono WAV into 8 kHz 8-bit: every other sample, its top byte, unsigned. */
function shrink(wav: Buffer): Buffer {
	let at = 12;
	while (wav.toString('latin1', at, at + 4) !== 'data')
		at += 8 + wav.readUInt32LE(at + 4);
	const pcm = wav.subarray(at + 8, at + 8 + wav.readUInt32LE(at + 4));
	const n = Math.floor(pcm.length / 4);
	const out = Buffer.alloc(44 + n);
	out.write('RIFF', 0);
	out.writeUInt32LE(36 + n, 4);
	out.write('WAVEfmt ', 8);
	out.writeUInt32LE(16, 16);
	out.writeUInt16LE(1, 20);
	out.writeUInt16LE(1, 22);
	out.writeUInt32LE(8000, 24);
	out.writeUInt32LE(8000, 28);
	out.writeUInt16LE(1, 32);
	out.writeUInt16LE(8, 34);
	out.write('data', 36);
	out.writeUInt32LE(n, 40);
	for (let i = 0; i < n; i++)
		// The average of the two samples, so the drop to half the rate doesn't fold highs down as hiss.
		out[44 + i] =
			Math.round(
				(pcm.readInt16LE(i * 4) + pcm.readInt16LE(i * 4 + 2)) / 2 / 256
			) + 128;
	return out;
}
