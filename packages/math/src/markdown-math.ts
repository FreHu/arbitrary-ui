// Micromark extension for TeX math ($x^2$, $`x^2`$, $$x^2$$) -> <code class="language-math">, the
// language naming the dollars it was written with (DOLLARS in Formula.svelte).
import {
	markdownLineEnding,
	markdownLineEndingOrSpace,
	asciiAlphanumeric
} from 'micromark-util-character';
import type {
	Code,
	CompileContext,
	Construct,
	Effects,
	Extension,
	HtmlExtension,
	State,
	TokenType,
	TokenizeContext
} from 'micromark-util-types';

declare module 'micromark-util-types' {
	interface TokenTypeMap {
		mathText: 'mathText';
		mathTextData: 'mathTextData';
		mathFlow: 'mathFlow';
		mathFlowFence: 'mathFlowFence';
		mathFlowValue: 'mathFlowValue';
	}
}

const DOLLAR = 36;
const BACKSLASH = 92;
const BACKTICK = 96;
const OPEN_PAREN = 40;
const OPEN_BRACE = 123;
const CLOSE_BRACE = 125;
const UNDERSCORE = 95;

export const mathSyntax = (): Extension => ({
	text: { [DOLLAR]: mathText },
	flow: { [DOLLAR]: mathFlow }
});

const mathText: Construct = {
	name: 'mathText',
	tokenize: tokenizeMathText,
	// After a backslash it's an escaped dollar; after a dollar, part of a longer run.
	previous: (code) => code !== DOLLAR && code !== BACKSLASH
};

const mathFlow: Construct = {
	name: 'mathFlow',
	tokenize: tokenizeMathFlow,
	concrete: true
};

/** Lists what a formula may directly follow besides a space: markup that ends or opens a run of text. */
const MARKUP = new Set<TokenType>([
	'autolink',
	'codeText',
	'htmlText',
	'image',
	'link',
	'strikethroughSequenceTemporary'
]);

/**
 * Tells whether a formula may open here, as GitHub decides it: at the start of a text, after a space or
 * `(`, or right after markup. After anything else a dollar is a price's (`US$5`) or a placeholder's
 * (`{$name}`).
 */
function mayOpen(context: TokenizeContext): boolean {
	const { previous, events } = context;
	if (
		previous === null
		|| markdownLineEndingOrSpace(previous)
		|| previous === OPEN_PAREN
	)
		return true;
	const token = events.at(-1)?.[1];
	if (!token) return true;
	// `**` opens strong text; a lone `*` before a dollar may as well be a multiplication sign.
	if (token.type === 'attentionSequence')
		return !!token._close || token.end.offset - token.start.offset > 1;
	return MARKUP.has(token.type);
}

/** Matches a code span from its first backtick: a formula that opened before it doesn't reach into it. */
const codeSpan: Construct = {
	partial: true,
	tokenize(effects, ok, nok) {
		let size = 0;
		return (code) => {
			effects.enter('codeText');
			return opening(code);
		};
		function opening(code: Code): State | undefined {
			if (code !== BACKTICK) return inside(code);
			effects.consume(code);
			size++;
			return opening;
		}
		function inside(code: Code): State | undefined {
			if (code === null) return nok(code);
			if (code === BACKTICK) return closing(code, 0);
			effects.consume(code);
			return inside;
		}
		function closing(code: Code, seen: number): State | undefined {
			if (code === BACKTICK) {
				effects.consume(code);
				return (next: Code) => closing(next, seen + 1);
			}
			if (seen !== size) return inside(code);
			effects.exit('codeText');
			return ok(code);
		}
	}
};

/**
 * Reads `$…$`, `$$…$$` and `` $`…`$ `` in a line. What may stand on either side of the dollars is
 * GitHub's rule, and braces that don't balance make no TeX: both keep placeholders and prices as text.
 */
function tokenizeMathText(
	this: TokenizeContext,
	effects: Effects,
	ok: State,
	nok: State
): State {
	const opens = mayOpen(this);
	let open = 0;
	let ticks = 0;
	/** Counts the braces open so far. */
	let depth = 0;
	/** Holds the last character of the formula so far: no space may come before the closing dollar. */
	let last: Code = null;
	/** Marks a line of the formula after its first, a token of its own. */
	let line = false;
	return start;

	/** Takes a character: a line ending is a token of its own, and so is the text after one. */
	function read(code: Code): void {
		if (markdownLineEnding(code)) {
			if (line) effects.exit('mathTextData');
			effects.enter('lineEnding');
			effects.consume(code);
			effects.exit('lineEnding');
			effects.enter('mathTextData');
			line = true;
		} else effects.consume(code);
	}
	function exit(): void {
		if (line) effects.exit('mathTextData');
		effects.exit('mathText');
	}
	function start(code: Code): State | undefined {
		effects.enter('mathText');
		return opening(code);
	}
	function opening(code: Code): State | undefined {
		if (code === DOLLAR && open < 2) {
			read(code);
			open++;
			return opening;
		}
		// The backticks say it's a formula, whatever stands around it.
		if (open === 1 && code === BACKTICK) return tick(code);
		if (!opens) return nok(code);
		// `$ x$` isn't a formula; `$$ x $$` is.
		if (open === 1 && markdownLineEndingOrSpace(code)) return nok(code);
		return inside(code);
	}
	function tick(code: Code): State | undefined {
		if (code === BACKTICK) {
			read(code);
			ticks++;
			return tick;
		}
		return insideTicks(code);
	}
	function insideTicks(code: Code): State | undefined {
		if (code === null) return nok(code);
		if (code === BACKTICK) return closingTicks(code, 0);
		return content(code, insideTicks);
	}
	function closingTicks(code: Code, seen: number): State | undefined {
		if (code === BACKTICK) {
			read(code);
			return (next: Code) => closingTicks(next, seen + 1);
		}
		if (seen === ticks && code === DOLLAR && depth === 0) {
			read(code);
			exit();
			return ok;
		}
		return insideTicks(code);
	}
	function inside(code: Code): State | undefined {
		if (code === null) return nok(code);
		if (code === DOLLAR) return closing(code);
		if (code === BACKTICK && last !== BACKTICK)
			return effects.check(codeSpan, nok, (c) => content(c, inside))(code);
		return content(code, inside);
	}
	/** Takes one character of the formula, or two after a backslash, then goes on with `next`. */
	function content(code: Code, next: State): State | undefined {
		if (code === CLOSE_BRACE && depth === 0) return nok(code);
		if (code === OPEN_BRACE) depth++;
		if (code === CLOSE_BRACE) depth--;
		last = code;
		read(code);
		if (code !== BACKSLASH) return next;
		return (escaped: Code) => {
			if (
				escaped === null
				|| markdownLineEnding(escaped)
				|| escaped === BACKTICK
			)
				return next(escaped);
			read(escaped);
			last = escaped;
			return next;
		};
	}
	function closing(code: Code): State | undefined {
		if (open === 1 && markdownLineEndingOrSpace(last)) return nok(code);
		read(code);
		if (open === 1) return closed;
		return (next: Code) => {
			if (next !== DOLLAR) {
				last = DOLLAR;
				return inside(next);
			}
			read(next);
			return closed;
		};
	}
	function closed(code: Code): State | undefined {
		// `$5 and $10`, `"$a","$b"`: before a letter or a digit, the dollar opens a word.
		if (depth || asciiAlphanumeric(code) || code === UNDERSCORE)
			return nok(code);
		exit();
		return ok(code);
	}
}

function tokenizeMathFlow(
	this: TokenizeContext,
	effects: Effects,
	ok: State,
	nok: State
): State {
	const interrupt = () => this.interrupt;
	const lazy = () => this.parser.lazy[this.now().line];
	let size = 0;
	return start;

	function start(code: Code): State | undefined {
		effects.enter('mathFlow');
		effects.enter('mathFlowFence');
		return sequence(code);
	}
	function sequence(code: Code): State | undefined {
		if (code === DOLLAR) {
			effects.consume(code);
			size++;
			return sequence;
		}
		if (size < 2) return nok(code);
		return afterSequence(code);
	}
	// Only spaces after it: `$$ x $$` on one line is a formula in a paragraph.
	function afterSequence(code: Code): State | undefined {
		if (code === 32 || code === 9 || code === -1 || code === -2) {
			effects.consume(code);
			return afterSequence;
		}
		if (code !== null && !markdownLineEnding(code)) return nok(code);
		effects.exit('mathFlowFence');
		if (interrupt()) return ok(code);
		return lineEnd(code);
	}
	function lineEnd(code: Code): State | undefined {
		if (code === null) return done(code);
		effects.enter('lineEnding');
		effects.consume(code);
		effects.exit('lineEnding');
		return lineStart;
	}
	function lineStart(code: Code): State | undefined {
		// A line of the block around (a quote's `>` gone) that isn't its own: the block ends.
		if (lazy()) return done(code);
		return effects.attempt(
			{ tokenize: tokenizeClosing, partial: true },
			done,
			valueStart
		)(code);
	}
	function valueStart(code: Code): State | undefined {
		if (code === null) return done(code);
		if (markdownLineEnding(code)) return lineEnd(code);
		effects.enter('mathFlowValue');
		return value(code);
	}
	function value(code: Code): State | undefined {
		if (code === null || markdownLineEnding(code)) {
			effects.exit('mathFlowValue');
			return lineEnd(code);
		}
		effects.consume(code);
		return value;
	}
	function done(code: Code): State | undefined {
		effects.exit('mathFlow');
		return ok(code);
	}

	function tokenizeClosing(
		this: TokenizeContext,
		effects: Effects,
		ok: State,
		nok: State
	): State {
		let closing = 0;
		return (code) => {
			effects.enter('mathFlowFence');
			return fence(code);
		};
		function fence(code: Code): State | undefined {
			if (code === DOLLAR) {
				effects.consume(code);
				closing++;
				return fence;
			}
			if (closing < size) return nok(code);
			return end(code);
		}
		function end(code: Code): State | undefined {
			if (code === 32 || code === 9 || code === -1 || code === -2) {
				effects.consume(code);
				return end;
			}
			if (code !== null && !markdownLineEnding(code)) return nok(code);
			effects.exit('mathFlowFence');
			return ok(code);
		}
	}
}

/** Turns the formulas into code for the viewer's plugin to draw: TeX, escaped. */
export const mathHtml = (): HtmlExtension => {
	function buffer(this: CompileContext): undefined {
		this.buffer();
	}
	return {
		enter: { mathText: buffer, mathFlow: buffer },
		exit: {
			mathText(token) {
				// What micromark wrote of it (its line endings) gives way to the formula.
				this.resume();
				const written = this.sliceSerialize(token);
				const ticks = /^\$`(`*)([\s\S]*?)`\1\$$/.exec(written);
				const m = ticks ?? /^\$(\$?)([\s\S]*)\1\$$/.exec(written)!;
				let lang = m[1] === '$' ? 'math-display' : 'math';
				if (ticks) lang = 'math-ticks';
				this.tag(`<code class="language-${lang}">`);
				this.raw(this.encode(m[2]));
				this.tag('</code>');
			},
			mathFlow(token) {
				this.resume();
				// The lines between the `$$` lines, blank ones too.
				const tex = this.sliceSerialize(token)
					.replace(/^\$\$+[ \t]*(?:\r?\n|$)/, '')
					.replace(/(?:^|\r?\n)[ \t]*\$\$+[ \t]*$/, '');
				this.tag('<pre><code class="language-math-display">');
				this.raw(this.encode(tex));
				this.tag('</code></pre>');
			}
		}
	};
};
