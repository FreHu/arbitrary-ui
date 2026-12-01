import type { Peaks } from '../infer/sounds';

/**
 * Keeps waveforms already drawn, so a sound shown again (its markdown block redrawn as the text is
 * edited, a playlist's track picked again) skips reading and decoding the whole file: a 6-minute
 * FLAC takes about a second. The most recent few are kept; each is a small outline.
 */
const MAX = 24;
const known = new Map<string, Peaks>();

/** Keys a file beside the data by its path, size and, read from disk, when it last changed. */
export const fileKey = (path: string, b: Blob) =>
	`file\n${path}\n${b.size}\n${b instanceof File ? b.lastModified : ''}`;

/** Keys a sound carried in the data by its length and ends, not the whole (it may be megabytes). */
export const inlineKey = (src: string) =>
	`inline\n${src.length}\n${src.slice(0, 256)}\n${src.slice(-256)}`;

export function knownPeaks(key: string): Peaks | undefined {
	const p = known.get(key);
	if (p) {
		known.delete(key);
		known.set(key, p);
	}
	return p;
}

export function keepPeaks(key: string, p: Peaks) {
	known.delete(key);
	known.set(key, p);
	if (known.size > MAX) known.delete(known.keys().next().value!);
}
