// Reads formulas in markdown, as GitHub, GitLab, Obsidian, Jupyter and Pandoc write them, in TeX:
//
//   $x^2$            inline: no space just inside the dollars, no digit right after the closing
//                    one, so "it costs $5 and $10" stays text (Pandoc's rule, which GitHub follows)
//   $`x^2`$          inline, GitLab's form, which GitHub also reads
//   $$x^2$$          displayed, within a paragraph
//   $$               displayed, as a block of its own: lines between two `$$` lines
//   x^2
//   $$
//
// Written as code the viewer's plugin draws: `<code class="language-math">` in a line,
// `language-math-display` when displayed there, and a block as a fenced `math` block is.
import {
	markdownLineEnding,
	markdownLineEndingOrSpace,
	asciiDigit
} from 'micromark-util-character';
import type {
	Code,
	CompileContext,
	Construct,
	Effects,
	Extension,
	HtmlExtension,
	State,
	TokenizeContext
} from 'micromark-util-types';

declare module 'micromark-util-types' {
	interface TokenTypeMap {
		mathText: 'mathText';
		mathFlow: 'mathFlow';
		mathFlowFence: 'mathFlowFence';
		mathFlowValue: 'mathFlowValue';
	}
}

const DOLLAR = 36;
const BACKSLASH = 92;
const BACKTICK = 96;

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

function tokenizeMathText(
	this: TokenizeContext,
	effects: Effects,
	ok: State,
	nok: State
): State {
	let open = 0;
	let ticks = 0;
	/** Holds the last character of the formula so far: no space may come before the closing dollar. */
	let last: Code = null;
	return start;

	function start(code: Code): State | undefined {
		effects.enter('mathText');
		return opening(code);
	}
	function opening(code: Code): State | undefined {
		if (code === DOLLAR && open < 2) {
			effects.consume(code);
			open++;
			return opening;
		}
		if (open === 1 && code === BACKTICK) return tick(code);
		if (code === null) return nok(code);
		// `$ x$` isn't a formula; `$$ x $$` is.
		if (open === 1 && markdownLineEndingOrSpace(code)) return nok(code);
		return inside(code);
	}
	function tick(code: Code): State | undefined {
		if (code === BACKTICK) {
			effects.consume(code);
			ticks++;
			return tick;
		}
		return insideTicks(code);
	}
	function insideTicks(code: Code): State | undefined {
		if (code === null) return nok(code);
		if (code === BACKTICK) return closingTicks(code, 0);
		effects.consume(code);
		return insideTicks;
	}
	function closingTicks(code: Code, seen: number): State | undefined {
		if (code === BACKTICK) {
			effects.consume(code);
			return (next: Code) => closingTicks(next, seen + 1);
		}
		if (seen === ticks && code === DOLLAR) {
			effects.consume(code);
			effects.exit('mathText');
			return ok;
		}
		return insideTicks(code);
	}
	function inside(code: Code): State | undefined {
		if (code === null) return nok(code);
		if (code === DOLLAR) return closing(code);
		if (code === BACKSLASH) {
			effects.consume(code);
			last = code;
			return escaped;
		}
		if (markdownLineEnding(code)) {
			effects.enter('lineEnding');
			effects.consume(code);
			effects.exit('lineEnding');
		} else effects.consume(code);
		last = code;
		return inside;
	}
	function escaped(code: Code): State | undefined {
		if (code === null || markdownLineEnding(code)) return inside(code);
		effects.consume(code);
		last = code;
		return inside;
	}
	function closing(code: Code): State | undefined {
		if (open === 2) {
			effects.consume(code);
			return (next: Code) => {
				if (next !== DOLLAR) {
					last = DOLLAR;
					return inside(next);
				}
				effects.consume(next);
				effects.exit('mathText');
				return ok;
			};
		}
		if (markdownLineEndingOrSpace(last)) {
			effects.consume(code);
			last = code;
			return inside;
		}
		effects.consume(code);
		return (next: Code) => {
			// `$5 and $10`: a digit after it makes it a price.
			if (asciiDigit(next)) {
				last = DOLLAR;
				return inside(next);
			}
			effects.exit('mathText');
			return ok(next);
		};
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
				const m =
					/^\$`(`*)([\s\S]*?)`\1\$$/.exec(written)
					?? /^\$(\$?)([\s\S]*)\1\$$/.exec(written)!;
				const lang = m[1] === '$' ? 'math-display' : 'math';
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
				this.tag('<pre><code class="language-math">');
				this.raw(this.encode(tex));
				this.tag('</code></pre>');
			}
		}
	};
};
