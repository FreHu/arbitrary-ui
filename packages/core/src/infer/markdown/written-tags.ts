// Tells text in angle brackets from HTML: `<repository-url>`, `List<int>` and `@<Logistics Team>` are HTML tags to
// markdown, and an HTML page shows nothing for a tag it doesn't know. Here they are the text they are.
//
// Only a name that no element has is text. A tag that is known but not allowed (`<script>`, `<iframe>`) stays a tag,
// for the sanitizer to remove, and so does a component's of a docs site (`<Tabs>`, `<Badge type="tip" />`).
import { htmlFlow, htmlText } from 'micromark-core-commonmark';
import type {
	Construct,
	Extension,
	HtmlExtension,
	TokenizeContext
} from 'micromark-util-types';
import { escapeHtml } from '../values/escape-html';

const names = (list: string) => new Set(list.trim().split(/\s+/));

/**
 * Lists the elements of HTML in lower case, the ones it had once that a page may still use among them. Not those it
 * gave up that are words for a placeholder: `<dir>`, `<command>`, `<content>`, `<element>`.
 */
const HTML_ELEMENTS = names(
	`a abbr acronym address applet area article aside audio b base basefont bdi bdo bgsound big blink blockquote body br
	button canvas caption center cite code col colgroup data datalist dd del details dfn dialog div
	dl dt em embed fencedframe fieldset figcaption figure font footer form frame frameset h1 h2 h3 h4 h5 h6 head
	header hgroup hr html i iframe image img input ins isindex kbd keygen label legend li link listing main map mark
	marquee math menu menuitem meta meter multicol nav nextid nobr noembed noframes noscript object ol optgroup option
	output p param picture plaintext portal pre progress q rb rbc rp rt rtc ruby s samp script search section select
	selectedcontent slot small source spacer span strike strong style sub summary sup svg table tbody td template
	textarea tfoot th thead time title tr track tt u ul var video wbr xmp`
);

/** Lists SVG's and MathML's, which draw only inside an `<svg>` or a `<math>`: alone, `<path>` is a placeholder. */
const DRAWN_ELEMENTS = names(
	`animate animatemotion animatetransform circle clippath cursor defs desc ellipse feblend fecolormatrix
	fecomponenttransfer fecomposite feconvolvematrix fediffuselighting fedisplacementmap fedistantlight fedropshadow
	feflood fefunca fefuncb fefuncg fefuncr fegaussianblur feimage femerge femergenode femorphology feoffset
	fepointlight fespecularlighting fespotlight fetile feturbulence filter foreignobject g glyph glyphref hatch hatchpath
	hkern line lineargradient marker mask mesh meshgradient meshpatch meshrow metadata missing-glyph mpath path pattern
	polygon polyline radialgradient rect set solidcolor stop switch symbol text textpath tref tspan use view vkern
	altglyph altglyphdef altglyphitem animatecolor color-profile font-face font-face-format font-face-name font-face-src
	font-face-uri
	annotation annotation-xml maction maligngroup malignmark menclose merror mfenced mfrac mglyph mi mlabeledtr mlongdiv
	mmultiscripts mn mo mover mpadded mphantom mprescripts mroot mrow ms mscarries mscarry msgroup msline mspace msqrt
	msrow mstack mstyle msub msubsup msup mtable mtd mtext mtr munder munderover none semantics`
);

/** Matches a whole tag, as CommonMark reads one: its slash, its name, its attributes, its slash at the end. */
const TAG =
	/<(\/?)([a-z][a-z\d-]*)((?:\s+[a-z_:][\w.:-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/iy;
/** Limits how long a tag is looked at as text: a longer one is markup. */
const LONGEST = 2000;

/** Tells of the `<` at a place of a text whether it opens a tag that is text. */
export type WrittenTags = (at: number) => boolean;

/** Reads the tags of `text`. Which names are a component's is told from all of it: one is opened and closed. */
export function writtenTags(text: string): WrittenTags {
	const draws = /<(?:svg|math)\b/i.test(text);
	const isElement = (name: string) =>
		HTML_ELEMENTS.has(name) || (draws && DRAWN_ELEMENTS.has(name));
	/** Holds the names written in tags that open, in those that set something and in tags that close, once one asks. */
	let names: Record<'opened' | 'setting' | 'closed', Set<string>> | undefined;
	const pairs = () => {
		if (names) return names;
		names = { opened: new Set(), setting: new Set(), closed: new Set() };
		for (const [, slash, name, sets] of text.matchAll(
			/<(\/?)([a-z][a-z\d-]*)(\s+[\w.:-]+\s*=)?/gi
		)) {
			(slash ? names.closed : names.opened).add(name);
			if (sets) names.setting.add(name);
		}
		return names;
	};
	/**
	 * Tells a component's tag from a placeholder in brackets: a name in capitals or with a hyphen that closes itself or
	 * sets something (`<my-widget size="2">`), or one in capitals with its other half (`<Tabs>` … `</Tabs>`). A pair
	 * with a hyphen is mostly a prompt's own (`<seed-file>` … `</seed-file>`).
	 */
	const isComponent = (tag: RegExpExecArray) => {
		const [, slash, name, attributes, self] = tag;
		if (!/^[A-Z]|-/.test(name)) return false;
		if (self || attributes.includes('=')) return true;
		const { opened, setting, closed } = pairs();
		if (name.includes('-')) return !!slash && setting.has(name);
		return (slash ? opened : closed).has(name);
	};
	return (at) => {
		const name = /^<\/?([a-z][a-z\d-]*)/i.exec(text.slice(at, at + 100))?.[1];
		if (!name || isElement(name.toLowerCase())) return false;
		TAG.lastIndex = 0;
		const tag = TAG.exec(text.slice(at, at + LONGEST));
		return !!tag && !isComponent(tag);
	};
}

/** Holds a construct of markdown's HTML back where its tag is text: what is left reads as any text does. */
function unlessWritten(html: Construct, written: WrittenTags): Construct {
	return {
		...html,
		// The one it stands for is off by its name.
		name: `${html.name}Known`,
		tokenize(this: TokenizeContext, effects, ok, nok) {
			const start = html.tokenize.call(this, effects, ok, nok);
			return (code) => (written(this.now().offset) ? nok(code) : start?.(code));
		}
	};
}

const LESS_THAN = 60;

/** Reads the HTML of the markdown `text` as micromark does, but for tags that are text. */
export function writtenTagsSyntax(text: string): Extension {
	// micromark counts a byte order mark as nothing.
	const written = writtenTags(text.replace(/^\uFEFF/, ''));
	return {
		disable: { null: ['htmlFlow', 'htmlText'] },
		flow: { [LESS_THAN]: unlessWritten(htmlFlow, written) },
		text: { [LESS_THAN]: unlessWritten(htmlText, written) }
	};
}

/** Shows tags that are text inside a block of HTML of the markdown `text` too: `<td>List<int></td>`. */
export function writtenTagsHtml(text: string): HtmlExtension {
	const written = writtenTags(text.replace(/^\uFEFF/, ''));
	return {
		exit: {
			htmlFlowData(token) {
				const line = this.sliceSerialize(token);
				this.raw(
					this.options.allowDangerousHtml
						? shownInHtml(line, (at) => written(token.start.offset + at))
						: this.encode(line)
				);
			}
		}
	};
}

/** Escapes the tags in a line of HTML that are text. */
function shownInHtml(line: string, written: WrittenTags): string {
	let out = '';
	for (let at = 0; at < line.length;) {
		const next = line.indexOf('<', at);
		if (next < 0) return out + line.slice(at);
		out += line.slice(at, next);
		// Whole: a `<` in an attribute's text is none of its own.
		TAG.lastIndex = next;
		const tag = TAG.exec(line)?.[0] ?? '<';
		out += written(next) ? escapeHtml(tag) : tag;
		at = next + tag.length;
	}
	return out;
}
