// A block of a markdown file has one box: the tint under the pointer is where the open field's is, and no text moves.
import { beforeAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { LONG, showMarkdownFile, wordPlaces } from './words-testing';
import '../layout.css';

beforeAll(() => import('./live-markdown'));

const KINDS: Record<string, string> = {
	'heading 1': '# Target head',
	'heading 2': '## Target head',
	'heading 3': '### Target head',
	'heading 4': '#### Target head',
	'heading 6': '###### Target head',
	paragraph: `Target ${LONG}`,
	list: '- Target\n- Bread\n  - Rye',
	'list of tasks': '- [ ] Target\n- [x] Bread',
	quote: `> Target ${LONG}`,
	'quote in a quote': '> > Target text',
	callout: '> [!NOTE]\n> Target text',
	'code block': '```js\nlet Target = 1;\nlet b = 2;\n```'
};

/** Gives an element's painted box: its own, and the ring its shadow draws around it. */
function painted(el: Element) {
	const { x, y, right, bottom } = el.getBoundingClientRect();
	const s = getComputedStyle(el);
	const ring = Number(/ ([\d.]+)px(?:,|$)/.exec(s.boxShadow)?.[1]);
	return {
		left: x - ring,
		top: y - ring,
		right: right + ring,
		bottom: bottom + ring,
		corners: s.borderRadius,
		tint: s.backgroundColor
	};
}

/** Finds where the words of the document are. */
const words = () => wordPlaces(document.querySelector('.au-markdown-doc')!);

const settled = async () => {
	for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
};
const target = () =>
	[...document.querySelectorAll<HTMLElement>('.au-prose-editable')].find((e) =>
		e.textContent.includes('Target')
	);
/** Puts the mouse on the block's first word. */
async function overTarget(act: 'hover' | 'click') {
	const el = target()!;
	const box = el.getBoundingClientRect();
	const word = words().get('Target')!;
	await userEvent[act](page.elementLocator(el), {
		position: { x: word.x - box.x + 3, y: word.y - box.y + word.height / 2 }
	});
	await settled();
}

async function shown(text: string) {
	await page.viewport(1000, 900);
	await showMarkdownFile(text);
	await expect.poll(target).toBeTruthy();
	await settled();
}

const around: [string, (block: string) => string][] = [
	['among others', (b) => `Lead text.\n\n${b}\n\nTail text.\n`],
	['after a heading', (b) => `### Lead gyp\n\n${b}\n\nTail text.\n`],
	['alone in the file', (b) => `${b}\n`]
];

describe.each(around)('a block %s opens in its own box', (_, doc) => {
	it.each(Object.entries(KINDS))('%s', async (kind, block) => {
		await shown(doc(block));
		const before = words();
		await overTarget('hover');
		const hovered = painted(target()!);
		await overTarget('click');
		const field = document.querySelector('.au-prose-field')!;
		const open = painted(field);
		for (const side of ['left', 'top', 'right', 'bottom'] as const)
			expect(Math.abs(open[side] - hovered[side]), side).toBeLessThan(0.6);
		expect(open.corners).toBe(hovered.corners);
		expect(open.tint).toBe(hovered.tint);

		const after = words();
		const moved = [...before].flatMap(([word, was]) => {
			const now = after.get(word);
			// A callout's title is the text of its list of kinds, as its markup.
			if (!now) return [];
			const right = now.x - was.x;
			const down = now.y + now.height / 2 - was.y - was.height / 2;
			// A heading's marks stand in front of its text.
			const pushed = kind.startsWith('heading') && field.contains(target()!);
			const headed =
				kind.startsWith('heading') && !/^(?:Lead|Tail|text|gyp)/.test(word);
			return (Math.abs(right) < 0.6 || pushed || headed) && Math.abs(down) < 0.6
				? []
				: [`${word}: ${right.toFixed(1)} right, ${down.toFixed(1)} down`];
		});
		expect(moved).toEqual([]);
	});
});

it('front matter opens in a box as wide and as round, starting where it was', async () => {
	await shown('---\ntitle: Target\nowner: Ann\n---\n\nTail text.\n');
	await overTarget('hover');
	const hovered = painted(target()!);
	await overTarget('click');
	const open = painted(document.querySelector('.au-prose-field')!);
	// Its lines as written are as high as they are, not as its fields were.
	expect({ ...open, bottom: 0 }).toEqual({ ...hovered, bottom: 0 });
});

it.each(['# ', '## ', '### ', '#### ', '', '- ', '> '])(
	'the + after a block written with “%s” covers no letters',
	async (marks) => {
		await shown(`${marks}Target gyp\n\nTail text.\n\nEnd.\n`);
		await overTarget('click');
		const plus = document
			.querySelector('.au-prose-field ~ .au-prose-insert svg')!
			.getBoundingClientRect();
		const { fontSize } = getComputedStyle(
			document.querySelector('.au-prose-field .cm-line')!
		);
		const at = words();
		const line = at.get('gyp')!;
		// The letters' own room: down to a `g`'s tail, and from a capital's top.
		const middle = line.y + line.height / 2;
		expect(plus.top).toBeGreaterThan(middle + 0.55 * parseFloat(fontSize));
		const tail = at.get('Tail')!;
		expect(plus.bottom).toBeLessThan(tail.y + tail.height / 2 - 0.35 * 16);
	}
);
