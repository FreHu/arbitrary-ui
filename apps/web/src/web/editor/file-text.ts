// Holds a file's text beside the editor's document of it. The document counts every line end as one
// character, the text a Windows one (\r\n) as two: places are converted here, and an edit gives the
// text back with the line ends the file had.
import type { ChangeSet, Text } from '@codemirror/state';

type LineEnds =
	/** Has no \r: the text and the document count alike. */
	| 'lf'
	/** Ends every line with \r\n. */
	| 'crlf'
	/** Mixes them, or has a \r alone. */
	| 'mixed';

function lineEndsOf(text: string): LineEnds {
	if (!text.includes('\r')) return 'lf';
	return /\r(?!\n)|(?<!\r)\n/.test(text) ? 'mixed' : 'crlf';
}

/** Counts the \r\n that end at or before `end`. */
function pairsBefore(text: string, end: number): number {
	let n = 0;
	for (let i = text.indexOf('\r\n'); i >= 0 && i + 2 <= end;) {
		n++;
		i = text.indexOf('\r\n', i + 2);
	}
	return n;
}

/** Holds one text of a file. `doc` in its methods is always the editor's document of this text. */
export class FileText {
	readonly text: string;
	#ends: LineEnds | undefined;

	constructor(text: string, ends?: LineEnds) {
		this.text = text;
		this.#ends = ends;
	}

	/** Finds how the lines end, on the first ask: only a place or an edit needs it. */
	get #lineEnds(): LineEnds {
		return (this.#ends ??= lineEndsOf(this.text));
	}

	/** Tells whether `doc` can be this text's document, by its length. */
	fits(doc: Text): boolean {
		const { length } = this.text;
		switch (this.#lineEnds) {
			case 'lf':
				return doc.length === length;
			case 'crlf':
				return doc.length + doc.lines - 1 === length;
			case 'mixed':
				return doc.length === length - pairsBefore(this.text, length);
		}
	}

	/** Turns an offset in the text into its place in the document; one inside a \r\n, into the line's end. */
	toDoc(doc: Text, offset: number): number {
		const at = Math.max(0, Math.min(offset, this.text.length));
		if (this.#lineEnds === 'lf') return at;
		if (this.#lineEnds === 'mixed') {
			const inside = this.text[at - 1] === '\r' && this.text[at] === '\n';
			return at - pairsBefore(this.text, at) - (inside ? 1 : 0);
		}
		// Line n starts n - 1 characters further on in the text.
		let lo = 1;
		let hi = doc.lines;
		while (lo < hi) {
			const mid = (lo + hi + 1) >> 1;
			if (doc.line(mid).from + mid - 1 <= at) lo = mid;
			else hi = mid - 1;
		}
		return Math.min(at - (lo - 1), doc.line(lo).to);
	}

	/** Turns a place in the document into its offset in the text. */
	toText(doc: Text, place: number): number {
		if (this.#lineEnds === 'lf') return place;
		if (this.#lineEnds === 'crlf') return place + doc.lineAt(place).number - 1;
		let offset = place;
		for (
			let i = this.text.indexOf('\r\n');
			i >= 0 && i < offset;
			i = this.text.indexOf('\r\n', i + 2)
		)
			offset++;
		return offset;
	}

	/** Gives the text after an edit, from the document before it and after: its other lines end as they did. */
	edited(before: Text, changes: ChangeSet, after: Text): FileText {
		if (this.#lineEnds === 'lf') return new FileText(after.toString(), 'lf');
		if (this.#lineEnds === 'crlf')
			return new FileText(after.sliceString(0, after.length, '\r\n'), 'crlf');
		const eol = /\r\n|\r|\n/.exec(this.text)![0];
		let text = '';
		let kept = 0;
		changes.iterChanges((from, to, _from, _to, inserted) => {
			text +=
				this.text.slice(kept, this.toText(before, from))
				+ inserted.sliceString(0, inserted.length, eol);
			kept = this.toText(before, to);
		});
		return new FileText(text + this.text.slice(kept));
	}
}

/**
 * Finds the one range `now` differs from `was` in: from `start`, to `endWas` in `was` and to
 * `endNow` in `now`. Whatever lies before and after it is the same in both, and no \r\n is cut in two.
 */
export function changedRange(was: string, now: string) {
	const shorter = Math.min(was.length, now.length);
	let start = 0;
	while (start < shorter && was.charCodeAt(start) === now.charCodeAt(start))
		start++;
	if (start && was[start - 1] === '\r') start--;
	let endWas = was.length;
	let endNow = now.length;
	while (
		endWas > start
		&& endNow > start
		&& was.charCodeAt(endWas - 1) === now.charCodeAt(endNow - 1)
	) {
		endWas--;
		endNow--;
	}
	if (
		was[endWas] === '\n'
		&& (was[endWas - 1] === '\r' || now[endNow - 1] === '\r')
	) {
		endWas++;
		endNow++;
	}
	return { start, endWas, endNow };
}
