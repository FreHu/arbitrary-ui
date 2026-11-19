// Splits JSON into what a highlighter colours: keys, strings, numbers, true/false/null and the
// punctuation between them. Forgiving, as it colours text cut short: a string missing its
// closing quote runs to the end of its line.

export type TokenKind = 'key' | 'string' | 'number' | 'literal' | 'punct';
export interface Token {
	text: string;
	kind?: TokenKind;
}

const TOKEN =
	/("(?:\\.|[^"\\\n])*"?)(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],])/g;

export function jsonTokens(text: string): Token[] {
	const out: Token[] = [];
	let last = 0;
	for (const m of text.matchAll(TOKEN)) {
		if (m.index > last) out.push({ text: text.slice(last, m.index) });
		const [, string, colon, number, literal, punct] = m;
		if (string !== undefined && colon !== undefined) {
			out.push({ text: string, kind: 'key' }, { text: colon, kind: 'punct' });
		} else if (string !== undefined) out.push({ text: string, kind: 'string' });
		else if (number !== undefined) out.push({ text: number, kind: 'number' });
		else if (literal !== undefined)
			out.push({ text: literal, kind: 'literal' });
		else if (punct !== undefined) out.push({ text: punct, kind: 'punct' });
		last = m.index + m[0].length;
	}
	if (last < text.length) out.push({ text: text.slice(last) });
	return out;
}
