// Says where a text's lines end, and which line a place is on, so that a log's entry, an error's line and a search
// hit agree. A line ends at `\r\n`, `\n` or a `\r` alone, which logs hold where a progress bar redraws itself.

/** Matches a line break, of any kind. */
export const LINE_BREAK = /\r\n?|\n/;

export interface Line {
	/** Holds the line without its break. */
	text: string;
	/** Holds where the line sits in the whole text, end exclusive. */
	start: number;
	end: number;
}

/**
 * Gives what finds the line breaks of `text` in turn: where each one's last character is, then -1. Two native
 * searches, not LINE_BREAK, whose matches take several times as long over a large file.
 */
function breaksOf(text: string): () => number {
	/** Matches a `\r` that ends a line by itself: one before a `\n` is part of that `\n`'s break. */
	const alone = /\r(?!\n)/g;
	const nextAlone = (from: number) => {
		alone.lastIndex = from;
		return alone.exec(text)?.index ?? -1;
	};
	let lf = text.indexOf('\n');
	let cr = text.includes('\r') ? nextAlone(0) : -1;
	return () => {
		if (cr >= 0 && (lf < 0 || cr < lf)) {
			const at = cr;
			cr = nextAlone(at + 1);
			return at;
		}
		const at = lf;
		if (at >= 0) lf = text.indexOf('\n', at + 1);
		return at;
	};
}

/** Splits `text` into its lines: one more than it has breaks, so a text that ends in one has an empty last line. */
export function linesOf(text: string): Line[] {
	const out: Line[] = [];
	const next = breaksOf(text);
	let start = 0;
	for (let at = next(); at >= 0; at = next()) {
		const end = text[at] === '\n' && text[at - 1] === '\r' ? at - 1 : at;
		out.push({ text: text.slice(start, end), start, end });
		start = at + 1;
	}
	out.push({ text: text.slice(start), start, end: text.length });
	return out;
}

/** Lists where each line of `text` starts: `[0]` and the offset after each break. */
export function lineStarts(text: string): number[] {
	const starts = [0];
	const next = breaksOf(text);
	for (let at = next(); at >= 0; at = next()) starts.push(at + 1);
	return starts;
}

/** Counts the lines up to a place in `text`, on from where the last count stopped. */
export function lineCounter(text: string) {
	const next = breaksOf(text);
	let at = next();
	const counter = {
		line: 1,
		count(to: number) {
			for (; at >= 0 && at < to; at = next()) counter.line++;
		}
	};
	return counter;
}

/** Finds the line the place at `offset` is on, from 1. */
export function lineNumberAt(text: string, offset: number): number {
	const lines = lineCounter(text);
	lines.count(offset);
	return lines.line;
}

/** Gives what finds the line a place in `text` is on, from 1, for places asked in any order. */
export function lineFinder(text: string): (offset: number) => number {
	const starts = lineStarts(text);
	return (offset) => {
		let lo = 0;
		let hi = starts.length - 1;
		while (lo < hi) {
			const mid = (lo + hi + 1) >> 1;
			if (starts[mid] <= offset) lo = mid;
			else hi = mid - 1;
		}
		return lo + 1;
	};
}
