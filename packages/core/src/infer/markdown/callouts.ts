// Reads callouts: a quote whose first line is `[!type]`, as GitHub (alerts: NOTE, TIP, IMPORTANT,
// WARNING, CAUTION) and Obsidian (any type, a title after it, `-` folded or `+` foldable) write
// them. Read from micromark's HTML, where the quote is already one element.
import { escapeHtml } from '../values/escape-html';

/** Maps each type a callout may name to the kind it is drawn as: Obsidian's aliases, GitHub's five. */
const KINDS = {
	note: 'note',
	abstract: 'abstract',
	summary: 'abstract',
	tldr: 'abstract',
	info: 'info',
	todo: 'todo',
	tip: 'tip',
	hint: 'tip',
	important: 'important',
	success: 'success',
	check: 'success',
	done: 'success',
	question: 'question',
	help: 'question',
	faq: 'question',
	warning: 'warning',
	attention: 'warning',
	// Obsidian's alias of warning; GitHub's own alert, in red, and the one more files use.
	caution: 'caution',
	failure: 'failure',
	fail: 'failure',
	missing: 'failure',
	danger: 'danger',
	error: 'danger',
	bug: 'bug',
	example: 'example',
	quote: 'quote',
	cite: 'quote'
} as const;

export type CalloutKind = (typeof KINDS)[keyof typeof KINDS];

/** Returns the kind a type is drawn as, and whether it's one of ours: a type of the author's own is a note. */
export function calloutKind(type: string): {
	kind: CalloutKind;
	known: boolean;
} {
	const lower = type.toLowerCase();
	return Object.hasOwn(KINDS, lower)
		? { kind: KINDS[lower as keyof typeof KINDS], known: true }
		: { kind: 'note', known: false };
}

/**
 * Builds a callout's opening tags and its closing one: a box, or a `<details>` when it folds (open when
 * `fold` is `+`). Without `heading`, the kind's title in the reader's words, or the author's type.
 */
export function calloutBox(
	type: string,
	fold: '' | '-' | '+',
	heading: string | undefined,
	title: (kind: CalloutKind) => string
): { open: string; close: string } {
	const { kind, known } = calloutKind(type);
	const shown =
		heading
		?? escapeHtml(
			known ? title(kind) : type.charAt(0).toUpperCase() + type.slice(1)
		);
	const attrs = `class="au-callout" data-callout="${kind}"`;
	return fold
		? {
				open: `<details ${attrs}${fold === '+' ? ' open' : ''}><summary class="au-callout-title">${shown}</summary>`,
				close: '</details>'
			}
		: {
				open: `<div ${attrs}><p class="au-callout-title">${shown}</p>`,
				close: '</div>'
			};
}

/**
 * Matches a quote's opening as micromark writes it, when its first line is a callout's: `[!type]`, a fold
 * marker, a title. The line ends the paragraph or goes on in it.
 */
const START =
	/^\n<p>\[!([a-z][\w-]*)\]([+-]?)(?:[ \t]+([^\n]*?))?[ \t]*(\n|(?=<\/p>))/i;

/**
 * Turns each quote that opens with `[!type]` into a callout: a box of its kind with a title, a `<details>`
 * when it folds. `title` words a kind for the reader; a type of the author's own is its title.
 */
export function calloutsHtml(
	html: string,
	title: (kind: CalloutKind) => string
): string {
	if (!html.includes('<blockquote>\n<p>[!')) return html;
	// micromark escapes `<` in text and code: these are its own tags, well nested.
	const parts = html.split(/(<\/?blockquote>)/);
	const closers: string[] = [];
	let out = '';
	for (let i = 0; i < parts.length; i++) {
		const part = parts[i];
		if (part === '</blockquote>') {
			out += closers.pop() ?? part;
			continue;
		}
		const m = part === '<blockquote>' ? START.exec(parts[i + 1]) : null;
		if (!m) {
			if (part === '<blockquote>') closers.push('</blockquote>');
			out += part;
			continue;
		}
		const [opening, type, fold, own] = m;
		const rest = parts[i + 1].slice(opening.length);
		// The rest of the first paragraph, or its end when the marker was all of it.
		parts[i + 1] = m[4] ? `\n<p>${rest}` : rest.replace(/^<\/p>/, '');
		const box = calloutBox(
			type,
			fold as '' | '-' | '+',
			own || undefined,
			title
		);
		out += box.open;
		closers.push(box.close);
	}
	return out;
}
