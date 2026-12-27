// What Ctrl+B, Ctrl+I and Ctrl+K write, as texts before and after with the cursor as `|` (a selection
// `«`…`»`).
import { markdownLanguage } from '@codemirror/lang-markdown';
import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { marked, shown } from './list-testing';
import { emphasize, linkify, type Target } from './markdown-marks';

type Key = (target: Target) => boolean;
const bold: Key = (target) => emphasize(target, 2);
const italic: Key = (target) => emphasize(target, 1);

/** Presses the keys one after another on `before` and writes what they leave. */
function press(before: string, ...keys: Key[]) {
	const { text, anchor, head } = marked(before);
	let state = EditorState.create({
		doc: text,
		selection: EditorSelection.single(anchor, head),
		extensions: [markdownLanguage]
	});
	for (const key of keys) key({ state, dispatch: (t) => (state = t.state) });
	const { main } = state.selection;
	return shown({
		text: state.doc.toString(),
		anchor: main.from,
		head: main.to
	});
}

const table = (rows: [string, string, string][], ...keys: Key[]) =>
	it.each(rows)('%s: %s', (_, before, after) =>
		expect(press(before, ...keys)).toBe(after)
	);

describe('Ctrl+B', () => {
	table(
		[
			['puts stars around the selection', 'a «big» box', 'a **«big»** box'],
			['takes the word the cursor is in', 'a b|ig box', 'a **b|ig** box'],
			['puts the stars down outside a word', 'a | box', 'a **|** box'],
			['takes stars off around it', 'a **«big»** box', 'a «big» box'],
			['takes stars off selected with it', 'a «**big**» box', 'a «big» box'],
			['leaves the spaces outside the stars', 'a «word »b', 'a **«word»** b'],
			['on both sides', 'a« word »b', 'a **«word»** b'],
			['puts nothing around spaces alone', 'a«  »b', 'a«  »b'],
			[
				'leaves a code block as written',
				'```\nFR«OM» shelf\n```',
				'```\nFR«OM» shelf\n```'
			],
			['leaves inline code as written', 'use `z|one` here', 'use `z|one` here'],
			['makes italic bold too', '*«big»*', '***«big»***'],
			['takes bold off bold italic', '***«big»***', '*«big»*'],
			[
				'puts stars in a link’s text',
				'[a «big» box](u)',
				'[a **«big»** box](u)'
			],
			[
				'around an address selected whole',
				'at «https://x.org»',
				'at **«https://x.org»**'
			],
			[
				'leaves a bare address as written',
				'https://exa|mple.com',
				'https://exa|mple.com'
			],
			[
				'leaves a link’s address as written',
				'[x](https://exa|mple.com)',
				'[x](https://exa|mple.com)'
			],
			['leaves an empty address', '[x](|)', '[x](|)']
		],
		bold
	);

	table(
		[
			['twice in a gap is a gap again', 'a | b', 'a | b'],
			['twice on a word is the word again', 'a b|ig box', 'a b|ig box']
		],
		bold,
		bold
	);
});

describe('Ctrl+I', () => {
	table(
		[
			['puts a star around the selection', 'a «big» box', 'a *«big»* box'],
			['takes it off', 'a *«big»* box', 'a «big» box'],
			['makes bold italic too', '**«big»**', '***«big»***'],
			['takes italic off bold italic', '***«big»***', '**«big»**']
		],
		italic
	);

	table([['twice in a gap is a gap again', 'a | b', 'a | b']], italic, italic);
});

describe('Ctrl+K', () => {
	const address = 'https://en.wikipedia.org/wiki/Bar_(unit)';
	table(
		[
			['makes the selection a link', 'see the «docs»', 'see the [docs](|)'],
			['takes the word the cursor is in', 'see the d|ocs', 'see the [docs](|)'],
			['puts brackets down outside a word', 'see | now', 'see [|]() now'],
			[
				'makes an address the address',
				'at «https://example.com»',
				'at [|](https://example.com)'
			],
			[
				'with the space selected after it',
				'at «https://example.com »',
				'at [|](https://example.com) '
			],
			[
				'takes a link selected whole back to its text',
				'«[docs](https://x.org)»',
				'«docs»'
			],
			['with parentheses in its address', `«[Bar](${address})»`, '«Bar»'],
			['with a title', '«[a](https://x.org "A (1)")»', '«a»'],
			['with a label', '«[a][one]»', '«a»'],
			[
				'selects the address from a word of a link',
				'[wo|rd](https://a.b)',
				'[word](«https://a.b»)'
			],
			[
				'from part of its text',
				'see [a «big» box](u) now',
				'see [a big box](«u») now'
			],
			[
				'from its address',
				'[word](https://a.b/x_(|y)) end',
				'[word](«https://a.b/x_(y)») end'
			],
			['keeps it selected', '[word](«https://a.b»)', '[word](«https://a.b»)'],
			[
				'before a title',
				'[a|b](https://x.org "T")',
				'[ab](«https://x.org» "T")'
			],
			['puts the cursor in an empty address', '[wo|rd]()', '[word](|)'],
			['leaves a link with a label', '[a|b][one]', '[a|b][one]'],
			[
				'leaves a selection that would nest a link',
				'«see [a](b) here»',
				'«see [a](b) here»'
			],
			[
				'leaves a selection that cuts into a link',
				'se«e [a»b](u)',
				'se«e [a»b](u)'
			],
			['leaves an image’s text', '![a b|ox](i.png)', '![a b|ox](i.png)'],
			['links an image selected whole', '«![a](i.png)»', '[![a](i.png)](|)'],
			['takes a bracketed word as written', '[si|c]', '[[sic](|)]'],
			[
				'leaves code as written',
				'```\nFR«OM» shelf\n```',
				'```\nFR«OM» shelf\n```'
			],
			[
				'selects a bare address the cursor is in',
				'see https://en.wiki|pedia.org now',
				'see «https://en.wikipedia.org» now'
			],
			[
				'in angle brackets',
				'<https://exa|mple.com>',
				'<«https://example.com»>'
			],
			['without a scheme', 'www.exa|mple.com', '«www.example.com»'],
			[
				'leaves an address without a scheme, selected',
				'«www.example.com»',
				'«www.example.com»'
			],
			[
				'leaves a selection that cuts into an address',
				'«see https://exa»mple.com',
				'«see https://exa»mple.com'
			],
			[
				'leaves a definition’s address',
				'[one]: https://exa|mple.com',
				'[one]: https://exa|mple.com'
			]
		],
		linkify
	);

	table(
		[
			[
				'twice on a word stays in the address',
				'see the d|ocs',
				'see the [docs](|)'
			],
			['twice in a gap goes on to the address', 'see | now', 'see [](|) now'],
			[
				'twice in a bare address links it',
				'https://a|.org',
				'[|](https://a.org)'
			]
		],
		linkify,
		linkify
	);
});
