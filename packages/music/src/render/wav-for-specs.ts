// Makes sound for the browser specs: PCM WAV made in the page, as a data: URI the player reads.

/** Encodes `samples` (−1 to 1) as a mono PCM WAV, 8 or 16 bits. */
export function wavUri(
	samples: ArrayLike<number>,
	rate: number,
	bits: 8 | 16
): string {
	const width = bits / 8;
	const n = samples.length;
	const b = new Uint8Array(44 + n * width);
	const v = new DataView(b.buffer);
	const ascii = (at: number, s: string) =>
		[...s].forEach((c, i) => (b[at + i] = c.charCodeAt(0)));
	ascii(0, 'RIFF');
	v.setUint32(4, 36 + n * width, true);
	ascii(8, 'WAVEfmt ');
	v.setUint32(16, 16, true);
	v.setUint16(20, 1, true);
	v.setUint16(22, 1, true);
	v.setUint32(24, rate, true);
	v.setUint32(28, rate * width, true);
	v.setUint16(32, width, true);
	v.setUint16(34, bits, true);
	ascii(36, 'data');
	v.setUint32(40, n * width, true);
	for (let i = 0; i < n; i++)
		if (bits === 8) b[44 + i] = 128 + Math.round(samples[i] * 127);
		else v.setInt16(44 + i * 2, Math.round(samples[i] * 32767), true);
	let text = '';
	for (let i = 0; i < b.length; i += 0x8000)
		text += String.fromCharCode(...b.subarray(i, i + 0x8000));
	return `data:audio/wav;base64,${btoa(text)}`;
}
