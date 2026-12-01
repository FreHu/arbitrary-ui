// Reads the links note apps write between notes, as a micromark text construct:
//
//   [[Shelf plan]]               Obsidian, Foam, Logseq, Dendron: a link to the note `Shelf plan.md`,
//   [[Shelf plan|the plan]]      shown as its name, or as the text after `|`; `#` names a heading in it
//   [[Shelf plan#Zone C]]        (`[[#Zone C]]` one in this note), `#^` a block, which nothing here
//   ![[floor.png]]               keeps. With `!` the file shows in place: a picture as itself, a note
//   ![[floor.png|300]]           or a data file as an embed when alone in its paragraph. A picture's
//                                `|300` or `|300x200` is its size.
//
// Apart from wiki-links-html.ts, which turns them into HTML, so that a worker timing the reading
// carries no more than this. In a table, a `|` splits the cell: note apps write `\|` there.
import { markdownLineEnding } from 'micromark-util-character';
import type {
	Code,
	Construct,
	Effects,
	Extension,
	State,
	TokenizeContext
} from 'micromark-util-types';

declare module 'micromark-util-types' {
	interface TokenTypeMap {
		/** Marks a link between notes, `[[…]]`. */
		wikiLink: 'wikiLink';
		/** Marks a file shown in place, `![[…]]`. */
		wikiEmbed: 'wikiEmbed';
		/** Marks `[[`, `![[`, `]]`. */
		wikiLinkMarker: 'wikiLinkMarker';
		/** Marks the note or file it names, with its `#heading` if any. */
		wikiLinkTarget: 'wikiLinkTarget';
		/** Marks the `|` (or `\|`) before the text it shows. */
		wikiLinkSeparator: 'wikiLinkSeparator';
		/** Marks the text it shows instead of the target: `the plan` in `[[Shelf plan|the plan]]`. */
		wikiLinkAlias: 'wikiLinkAlias';
	}
}

const BANG = 33;
const LEFT = 91;
const RIGHT = 93;
const PIPE = 124;
const BACKSLASH = 92;

/** Matches a table of contents other tools write in double brackets, which names no note. */
const CONTENTS = /^\s*(?:_toc_|_tosp_|toc)\s*$/i;

const wikiLink: Construct = { name: 'wikiLink', tokenize, add: 'before' };

/** Provides the syntax for micromark's `extensions`: before links and images, which `[` and `![` also start. */
export const wikiLinks = (): Extension => ({
	text: { [LEFT]: wikiLink, [BANG]: wikiLink }
});

function tokenize(
	this: TokenizeContext,
	effects: Effects,
	ok: State,
	nok: State
): State {
	let type: 'wikiLink' | 'wikiEmbed' = 'wikiLink';
	let size = 0;
	/** Holds the target as read so far. */
	let written = '';
	return start;

	function start(code: Code): State | undefined {
		if (code === BANG) type = 'wikiEmbed';
		else if (code !== LEFT) return nok(code);
		effects.enter(type);
		effects.enter('wikiLinkMarker');
		if (code === BANG) {
			effects.consume(code);
			return firstBracket;
		}
		return firstBracket(code);
	}
	function firstBracket(code: Code): State | undefined {
		if (code !== LEFT) return nok(code);
		effects.consume(code);
		return secondBracket;
	}
	function secondBracket(code: Code): State | undefined {
		if (code !== LEFT) return nok(code);
		effects.consume(code);
		effects.exit('wikiLinkMarker');
		return targetStart;
	}
	function targetStart(code: Code): State | undefined {
		if (ends(code) || code === PIPE || code === RIGHT) return nok(code);
		effects.enter('wikiLinkTarget');
		return target(code);
	}
	function target(code: Code): State | undefined {
		if (ends(code)) return nok(code);
		if (code === RIGHT) {
			effects.exit('wikiLinkTarget');
			return close(code);
		}
		if (code === PIPE) {
			effects.exit('wikiLinkTarget');
			return separator(code);
		}
		if (code === BACKSLASH) return escapedPipe(code);
		if (code !== null && code > 0) written += String.fromCodePoint(code);
		effects.consume(code);
		return target;
	}
	/** Reads `\|`, the separator inside a table's cell; any other backslash is the target's. */
	function escapedPipe(code: Code): State | undefined {
		return effects.check(
			{ tokenize: tokenizeEscapedPipe, partial: true },
			(c) => {
				effects.exit('wikiLinkTarget');
				return separator(c);
			},
			(c) => {
				effects.consume(c);
				return target;
			}
		)(code);
	}
	function separator(code: Code): State | undefined {
		effects.enter('wikiLinkSeparator');
		if (code === BACKSLASH) {
			effects.consume(code);
			return (c: Code) => {
				effects.consume(c);
				effects.exit('wikiLinkSeparator');
				return aliasStart;
			};
		}
		effects.consume(code);
		effects.exit('wikiLinkSeparator');
		return aliasStart;
	}
	function aliasStart(code: Code): State | undefined {
		if (ends(code)) return nok(code);
		if (code === RIGHT) return close(code);
		effects.enter('wikiLinkAlias');
		return alias(code);
	}
	function alias(code: Code): State | undefined {
		if (ends(code)) return nok(code);
		if (code === RIGHT) {
			effects.exit('wikiLinkAlias');
			return close(code);
		}
		effects.consume(code);
		return alias;
	}
	function close(code: Code): State | undefined {
		if (code !== RIGHT) return nok(code);
		if (size === 0) {
			// A table of contents other tools write in brackets (Azure DevOps' `[[_TOC_]]`,
			// VitePress' `[[toc]]`) names no note.
			if (CONTENTS.test(written)) return nok(code);
			effects.enter('wikiLinkMarker');
		}
		effects.consume(code);
		size++;
		if (size < 2) return close;
		effects.exit('wikiLinkMarker');
		effects.exit(type);
		return ok;
	}
}

/** Tells whether a link between notes can't go on here: its line ended, or the text did. */
const ends = (code: Code) =>
	code === null || markdownLineEnding(code) || code === LEFT;

/** Matches `\|`. */
function tokenizeEscapedPipe(
	this: TokenizeContext,
	effects: Effects,
	ok: State,
	nok: State
): State {
	return (code) => {
		if (code !== BACKSLASH) return nok(code);
		effects.consume(code);
		return (c: Code) => (c === PIPE ? ok(c) : nok(c));
	};
}
