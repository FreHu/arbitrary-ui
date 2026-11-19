// Reads callouts as documentation sites write them, as micromark blocks holding markdown:
//
//   ::: warning Ladder needed      VitePress, Docusaurus, markdown-it-container: a fence of three
//   Zone C's top shelves.          or more colons, the type, a title (`:::note[Title]` too), and
//   :::                            a fence at least as long to close it.
//
//   !!! warning "Almost full"      MkDocs (Python-Markdown's admonitions): the type, a quoted
//       Zone C is over 95 %.       title, and the lines indented under it. `???` folds it,
//                                  `???+` folds it open.
import { factorySpace } from 'micromark-factory-space';
import {
	asciiAlpha,
	asciiAlphanumeric,
	markdownLineEnding,
	markdownSpace
} from 'micromark-util-character';
import type {
	Code,
	CompileContext,
	Construct,
	Effects,
	Extension,
	HtmlExtension,
	State,
	Token,
	TokenizeContext
} from 'micromark-util-types';
import { calloutBox, type CalloutKind } from './callouts';

declare module 'micromark-util-types' {
	interface TokenTypeMap {
		calloutFenced: 'calloutFenced';
		calloutIndented: 'calloutIndented';
		/** Marks the opening line, or a fenced one's closing line. */
		calloutFence: 'calloutFence';
		/** Marks `:::`, `!!!`, `???`, `???+`. */
		calloutSequence: 'calloutSequence';
		calloutType: 'calloutType';
		calloutTitle: 'calloutTitle';
		calloutTitleMarker: 'calloutTitleMarker';
		/** Marks what MkDocs reads after the type and title (its classes), shown nowhere. */
		calloutRest: 'calloutRest';
		calloutContent: 'calloutContent';
	}
}

const COLON = 58;
const BANG = 33;
const QUESTION = 63;
const PLUS = 43;
const QUOTE = 34;
const DASH = 45;
const UNDERSCORE = 95;

/** Provides both syntaxes for micromark's `extensions`. */
export const calloutContainers = (): Extension => ({
	flow: {
		[COLON]: fenced,
		[BANG]: indented,
		[QUESTION]: indented
	}
});

const fenced: Construct = {
	name: 'calloutFenced',
	tokenize: tokenizeFenced,
	concrete: true
};
const indented: Construct = {
	name: 'calloutIndented',
	tokenize: tokenizeIndented,
	concrete: true
};
/** Matches when the next line belongs to the block around (a quote, a list) and isn't lazy. */
const nonLazyLine: Construct = { tokenize: tokenizeNonLazyLine, partial: true };
/** Matches when an indented line follows, blank lines between allowed. */
const indentedLineAhead: Construct = {
	tokenize: tokenizeIndentedLineAhead,
	partial: true
};

/** Reads the type after the marker: a letter, then letters, digits, `-` and `_`. */
function typeName(effects: Effects, ok: State, nok: State): State {
	return (code) => {
		if (!asciiAlpha(code)) return nok(code);
		effects.enter('calloutType');
		effects.consume(code);
		return rest;
	};
	function rest(code: Code): State | undefined {
		if (asciiAlphanumeric(code) || code === DASH || code === UNDERSCORE) {
			effects.consume(code);
			return rest;
		}
		effects.exit('calloutType');
		return ok(code);
	}
}

/** Reads text up to `end` (or the line's end) as a title, as markdown. */
function titleText(effects: Effects, ok: State, end?: number): State {
	return (code) => {
		effects.enter('calloutTitle');
		effects.enter('chunkText', { contentType: 'text' });
		return text(code);
	};
	function text(code: Code): State | undefined {
		if (code === null || markdownLineEnding(code) || code === end) {
			effects.exit('chunkText');
			effects.exit('calloutTitle');
			return ok(code);
		}
		effects.consume(code);
		return text;
	}
}

function tokenizeFenced(
	this: TokenizeContext,
	effects: Effects,
	ok: State,
	nok: State
): State {
	const tail = this.events.at(-1);
	const indent =
		tail?.[1].type === 'linePrefix'
			? tail[2].sliceSerialize(tail[1], true).length
			: 0;
	const interrupt = () => this.interrupt;
	let size = 0;
	const chunks = documentChunks(
		effects,
		this.parser.lazy,
		nonLazyLine,
		lineStart,
		(code) => {
			effects.exit('calloutContent');
			return after(code);
		}
	);
	return start;

	function start(code: Code): State | undefined {
		effects.enter('calloutFenced');
		effects.enter('calloutFence');
		effects.enter('calloutSequence');
		return sequence(code);
	}
	function sequence(code: Code): State | undefined {
		if (code === COLON) {
			effects.consume(code);
			size++;
			return sequence;
		}
		if (size < 3) return nok(code);
		effects.exit('calloutSequence');
		return factorySpace(
			effects,
			typeName(effects, afterType, nok),
			'whitespace'
		)(code);
	}
	function afterType(code: Code): State | undefined {
		return factorySpace(effects, titleStart, 'whitespace')(code);
	}
	function titleStart(code: Code): State | undefined {
		if (code === null || markdownLineEnding(code)) return openAfter(code);
		return titleText(effects, openAfter)(code);
	}
	function openAfter(code: Code): State | undefined {
		effects.exit('calloutFence');
		if (code === null) return after(code);
		if (interrupt()) return ok(code);
		return effects.attempt(nonLazyLine, contentStart, after)(code);
	}
	function contentStart(code: Code): State | undefined {
		effects.enter('calloutContent');
		return lineStart(code);
	}
	function lineStart(code: Code): State | undefined {
		return effects.attempt(
			{ tokenize: tokenizeClosingFence, partial: true },
			(next) => {
				effects.exit('calloutContent');
				return after(next);
			},
			indent ? factorySpace(effects, chunks, 'linePrefix', indent + 1) : chunks
		)(code);
	}
	function after(code: Code): State | undefined {
		effects.exit('calloutFenced');
		return ok(code);
	}

	function tokenizeClosingFence(
		this: TokenizeContext,
		effects: Effects,
		ok: State,
		nok: State
	): State {
		let closing = 0;
		return factorySpace(effects, fenceStart, 'linePrefix', 4);
		function fenceStart(code: Code): State | undefined {
			effects.enter('calloutFence');
			effects.enter('calloutSequence');
			return fence(code);
		}
		function fence(code: Code): State | undefined {
			if (code === COLON) {
				effects.consume(code);
				closing++;
				return fence;
			}
			if (closing < size) return nok(code);
			effects.exit('calloutSequence');
			return factorySpace(effects, end, 'whitespace')(code);
		}
		function end(code: Code): State | undefined {
			if (code !== null && !markdownLineEnding(code)) return nok(code);
			effects.exit('calloutFence');
			return ok(code);
		}
	}
}

function tokenizeIndented(
	this: TokenizeContext,
	effects: Effects,
	ok: State,
	nok: State
): State {
	const interrupt = () => this.interrupt;
	let marker: Code = null;
	let size = 0;
	const chunks = documentChunks(
		effects,
		this.parser.lazy,
		indentedLineAhead,
		lineStart,
		(code) => {
			effects.exit('calloutContent');
			return after(code);
		}
	);
	return start;

	function start(code: Code): State | undefined {
		marker = code;
		effects.enter('calloutIndented');
		effects.enter('calloutFence');
		effects.enter('calloutSequence');
		return sequence(code);
	}
	function sequence(code: Code): State | undefined {
		if (code === marker && size < 3) {
			effects.consume(code);
			size++;
			return sequence;
		}
		if (size < 3) return nok(code);
		if (marker === QUESTION && code === PLUS) {
			effects.consume(code);
			effects.exit('calloutSequence');
			return space;
		}
		effects.exit('calloutSequence');
		return space(code);
	}
	function space(code: Code): State | undefined {
		if (!markdownSpace(code)) return nok(code);
		return factorySpace(
			effects,
			typeName(effects, afterType, nok),
			'whitespace'
		)(code);
	}
	function afterType(code: Code): State | undefined {
		if (code !== null && !markdownLineEnding(code) && !markdownSpace(code))
			return nok(code);
		return factorySpace(effects, titleStart, 'whitespace')(code);
	}
	function titleStart(code: Code): State | undefined {
		if (code !== QUOTE) return restStart(code);
		effects.enter('calloutTitleMarker');
		effects.consume(code);
		effects.exit('calloutTitleMarker');
		return titleText(effects, titleEnd, QUOTE);
	}
	function titleEnd(code: Code): State | undefined {
		if (code !== QUOTE) return nok(code);
		effects.enter('calloutTitleMarker');
		effects.consume(code);
		effects.exit('calloutTitleMarker');
		return factorySpace(effects, restStart, 'whitespace');
	}
	function restStart(code: Code): State | undefined {
		if (code === null || markdownLineEnding(code)) return openAfter(code);
		effects.enter('calloutRest');
		return rest(code);
	}
	/** Reads class names, as Python-Markdown takes them: words, nothing else. */
	function rest(code: Code): State | undefined {
		if (code === null || markdownLineEnding(code)) {
			effects.exit('calloutRest');
			return openAfter(code);
		}
		if (
			!asciiAlphanumeric(code)
			&& !markdownSpace(code)
			&& code !== DASH
			&& code !== UNDERSCORE
		)
			return nok(code);
		effects.consume(code);
		return rest;
	}
	function openAfter(code: Code): State | undefined {
		effects.exit('calloutFence');
		if (code === null) return after(code);
		if (interrupt()) return ok(code);
		return effects.check(indentedLineAhead, contentStart, after)(code);
	}
	function contentStart(code: Code): State | undefined {
		effects.enter('lineEnding');
		effects.consume(code);
		effects.exit('lineEnding');
		effects.enter('calloutContent');
		return lineStart;
	}
	function lineStart(code: Code): State | undefined {
		return factorySpace(effects, chunks, 'linePrefix', 5)(code);
	}
	function after(code: Code): State | undefined {
		effects.exit('calloutIndented');
		return ok(code);
	}
}

/**
 * Reads a container's lines as markdown, each a chunk of one document, from where a line's own text
 * starts: on while `ahead` says the next line belongs, to `nextLine`; else to `done`.
 */
function documentChunks(
	effects: Effects,
	lazy: Record<number, boolean>,
	ahead: Construct,
	nextLine: State,
	done: State
): State {
	let previous: Token | undefined;
	const end = () => {
		const token = effects.exit('chunkDocument');
		lazy[token.start.line] = false;
	};
	return start;

	function start(code: Code): State | undefined {
		if (code === null) return done(code);
		const token = effects.enter('chunkDocument', {
			contentType: 'document',
			previous
		});
		if (previous) previous.next = token;
		previous = token;
		return chunk(code);
	}
	function chunk(code: Code): State | undefined {
		if (code === null) {
			end();
			return done(code);
		}
		if (markdownLineEnding(code))
			return effects.check(ahead, lineEndInside, lineEndAfter)(code);
		effects.consume(code);
		return chunk;
	}
	function lineEndInside(code: Code): State | undefined {
		effects.consume(code);
		end();
		return nextLine;
	}
	function lineEndAfter(code: Code): State | undefined {
		end();
		return done(code);
	}
}

function tokenizeNonLazyLine(
	this: TokenizeContext,
	effects: Effects,
	ok: State,
	nok: State
): State {
	const lazy = () => this.parser.lazy[this.now().line];
	return (code) => {
		effects.enter('lineEnding');
		effects.consume(code);
		effects.exit('lineEnding');
		return (next: Code) => (lazy() ? nok(next) : ok(next));
	};
}

function tokenizeIndentedLineAhead(
	this: TokenizeContext,
	effects: Effects,
	ok: State,
	nok: State
): State {
	const lazy = () => this.parser.lazy[this.now().line];
	let spaces = 0;
	return lineEnd;

	function lineEnd(code: Code): State | undefined {
		effects.enter('lineEnding');
		effects.consume(code);
		effects.exit('lineEnding');
		spaces = 0;
		return (next: Code) => (lazy() ? nok(next) : indent(next));
	}
	function indent(code: Code): State | undefined {
		if (markdownSpace(code)) {
			if (spaces === 0) effects.enter('linePrefix');
			effects.consume(code);
			spaces++;
			return indent;
		}
		if (spaces) effects.exit('linePrefix');
		if (code === null) return nok(code);
		// A blank line: the block goes on if an indented line comes after it.
		if (markdownLineEnding(code)) return lineEnd(code);
		return spaces >= 4 ? ok(code) : nok(code);
	}
}

/**
 * Turns the containers into callouts: the same box and title as a quote's `[!type]`
 * (`calloutsHtml`). `title` words a kind for the reader.
 */
export function calloutContainersHtml(
	title: (kind: CalloutKind) => string
): HtmlExtension {
	interface Open {
		type: string;
		fold: '' | '-' | '+';
		heading?: string;
		close?: string;
	}
	const open: Open[] = [];
	const top = () => open.at(-1)!;
	function enterBlock(this: CompileContext): undefined {
		open.push({ type: '', fold: '' });
	}
	function exitBlock(this: CompileContext): undefined {
		this.tag(open.pop()!.close ?? '');
	}
	return {
		enter: {
			calloutFenced: enterBlock,
			calloutIndented: enterBlock,
			calloutTitle() {
				this.buffer();
			}
		},
		exit: {
			calloutSequence(token) {
				const s = this.sliceSerialize(token);
				if (s.startsWith('???')) top().fold = s.endsWith('+') ? '+' : '-';
			},
			calloutType(token) {
				const box = top();
				// VitePress's `::: details` is a folded block of no kind of its own.
				if (box.close === undefined) {
					box.type = this.sliceSerialize(token);
					if (box.type.toLowerCase() === 'details') box.fold = '-';
				}
			},
			calloutTitle() {
				const html = this.resume();
				// Docusaurus writes the title in brackets: `:::note[Title]`.
				top().heading = /^\[(.*)\]$/.exec(html)?.[1] ?? html;
			},
			calloutFence() {
				const box = top();
				if (box.close !== undefined) return;
				const { open: tags, close } = calloutBox(
					box.type.toLowerCase() === 'details' ? 'note' : box.type,
					box.fold,
					box.heading,
					title
				);
				box.close = close;
				this.tag(tags);
			},
			calloutFenced: exitBlock,
			calloutIndented: exitBlock
		}
	};
}
