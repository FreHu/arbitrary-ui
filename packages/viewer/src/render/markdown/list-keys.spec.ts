// What each key does to a list, as texts before and after with the cursor as `|` (a selection `«`…`»`).
import { describe, expect, it } from 'vitest';
import {
	eraseBack,
	eraseForward,
	homeOf,
	moveItems,
	nestItems,
	nextItem,
	toggleTodos,
	typedBox,
	unnestItems,
	withNewItem,
	withoutDone,
	withoutEmptyEnd
} from './list-keys';
import { marked, press, shown, table } from './list-testing';

describe('Enter', () => {
	table(nextItem, [
		['starts the next item', '- a|', '- a\n- |'],
		['starts an open one after a done one', '* [x] a|', '* [x] a\n* [ ] |'],
		['counts on, with a box', '2. [x] a|', '2. [x] a\n3. [ ] |'],
		['numbers the rest anew', '1. a|\n2. b\n3. c', '1. a\n2. |\n3. b\n4. c'],
		['keeps a list that repeats its number', '1. a\n1. b|', '1. a\n1. b\n1. |'],
		[
			'leaves other counting alone',
			'1. a\n3. b|\n7. c',
			'1. a\n3. b\n4. |\n7. c'
		],
		['splits an item', '- [ ] one| two', '- [ ] one\n- [ ] |two'],
		[
			'puts an empty one above, the tick staying',
			'- [x] |a',
			'- [ ] \n- [x] |a'
		],
		[
			'goes on after a line that wraps in the file',
			'- a\n  b|',
			'- a\n  b\n- |'
		],
		['keeps blank lines between items', '- a\n\n- b|', '- a\n\n- b\n\n- |'],
		[
			'leaves sub-items where they are',
			'- [ ] a|\n    - [x] b',
			'- [ ] a\n    - [ ] |\n    - [x] b'
		],
		[
			'takes sub-items along when it splits',
			'- a|b\n  - c',
			'- a\n- |b\n  - c'
		],
		['goes on in a quote', '> - [ ] a|', '> - [ ] a\n> - [ ] |'],
		['nested four deep by tabs', '- a\n\t- b|', '- a\n\t- b\n\t- |'],
		['replaces what is selected', '- a«b\n- c»d', '- a\n- |d'],
		['is the editor’s outside a list', 'a|', undefined],
		['is the editor’s in code', '```\n- a|\n```', undefined],
		['isn’t fooled by a line of dashes', '- - -|', undefined]
	]);
	describe('on an empty item', () => {
		table(nextItem, [
			['leaves the list, parted from it', '- a\n- [ ] |', '- a\n\n|'],
			['leaves it at the second item too', '- [ ] a\n- [ ] |', '- [ ] a\n\n|'],
			['leaves it in the middle', '- a\n- |\n- b', '- a\n\n|\n\n- b'],
			['takes back a lone item', '- [ ] |', '|'],
			[
				'goes one level out first',
				'- [ ] a\n  - [ ] b\n  - [ ] |',
				'- [ ] a\n  - [ ] b\n- [ ] |'
			],
			[
				'goes out into a numbered list',
				'1. a\n   - |\n2. b',
				'1. a\n2. |\n3. b'
			],
			['adds no second blank line', '- a\n\n- b\n\n- |', '- a\n\n- b\n\n|']
		]);
	});
});

describe('Tab', () => {
	table(nestItems, [
		['nests under the item above', '- a\n- b|', '- a\n  - b|'],
		[
			'by the width of a number',
			'1. [ ] a\n2. [ ] b|\n3. [ ] c',
			'1. [ ] a\n   1. [ ] b|\n2. [ ] c'
		],
		[
			'as the file indents: four spaces',
			'- a\n    - b\n- c\n- d|',
			'- a\n    - b\n- c\n    - d|'
		],
		[
			'as the file indents: tabs',
			'- a\n\t- b\n- c\n- d|',
			'- a\n\t- b\n- c\n\t- d|'
		],
		[
			'beside the sub-items already there',
			'- a\n   - b\n- c|',
			'- a\n   - b\n   - c|'
		],
		[
			'takes its sub-items along',
			'- a\n- b|\n  - c\n    - d',
			'- a\n  - b|\n    - c\n      - d'
		],
		[
			'takes a wrapped line along',
			'- a\n- b|\n  more',
			'- a\n  - b|\n    more'
		],
		[
			'joins sub-items of another kind',
			'- a\n  1. b\n- c|',
			'- a\n  1. b\n  2. c|'
		],
		['does nothing on the first item', '- a|\n- b', '- a|\n- b'],
		[
			'takes all selected under one',
			'- a\n- «b\n- c»\n- d',
			'- a\n  - «b\n  - c»\n- d'
		],
		[
			'keeps the cursor in the text',
			'- [ ] a\n- [ ] b|c',
			'- [ ] a\n  - [ ] b|c'
		],
		[
			'not under an item of another list',
			'- a\n\ntext\n\n- b|',
			'- a\n\ntext\n\n- b|'
		],
		['in a quote', '> - a\n> - b|', '> - a\n>   - b|'],
		['is the page’s outside a list', 'a|', undefined]
	]);
});

describe('Shift+Tab', () => {
	table(unnestItems, [
		['goes one level out', '- a\n  - b|', '- a\n- b|'],
		[
			'takes its sub-items along',
			'- a\n    - b|\n        - c',
			'- a\n- b|\n    - c'
		],
		['counts on where it lands', '1. a\n   1. b|\n2. c', '1. a\n2. b|\n3. c'],
		[
			'numbers what follows it from one',
			'1. a\n   1. b|\n   2. c',
			'1. a\n2. b|\n   1. c'
		],
		['takes the list’s marker', '- a\n  1. b|', '- a\n- b|'],
		['by tabs', '- a\n\t- b\n\t\t- c|', '- a\n\t- b\n\t- c|'],
		['does nothing on the outermost', '- a|', '- a|'],
		['is the page’s outside a list', 'a|', undefined]
	]);
	it('takes back what Tab did', () => {
		for (const s of [
			'- a\n- b|\n  - c\n- d',
			'1. a\n2. b|\n   - c\n3. d',
			'* [ ] a\n* [x] b|',
			'- a\n\t- x\n- b|\n\t- c'
		])
			expect(press(unnestItems, press(nestItems, s)!)).toBe(s);
	});
});

describe('Backspace', () => {
	table(eraseBack, [
		['takes the box first', '- a\n- [x] |b', '- a\n- |b'],
		['then the marker, parted from the list', '- a\n- |b', '- a\n\n|b'],
		[
			'then the break, and the list is whole again',
			'- a\n\n|b\n\n- c',
			'- a|b\n- c'
		],
		['numbers the list whole again', '1. a\n\n|b\n\n3. c', '1. a|b\n2. c'],
		[
			'joins a sub-item to the line above',
			'- a\n  - |b\n  - c',
			'- a|b\n  - c'
		],
		[
			'at the line’s start joins, no marker left',
			'- [ ] a\n|- [ ] b',
			'- [ ] a|b'
		],
		['inside the marker as at the text', '- [ ] a\n- [| ] b', '- [ ] a\n- |b'],
		['takes a first item’s marker', '- |a\n- b', '|a\n\n- b'],
		['moves what was under it out', '- |a\n  - b', '|a\n\n- b'],
		['is the editor’s in the text', '- ab|', undefined],
		[
			'takes out a selection over items',
			'1. a«b\n2. c\n3. d»e\n4. f',
			'1. a|e\n2. f'
		],
		[
			'takes the marker the selection ends at',
			'- [ ] a«\n»- [ ] b\n- c',
			'- [ ] a|b\n- c'
		],
		[
			'keeps the marker a selection starts at',
			'- a\n«- [ ] b\n- c»\n- d',
			'- a\n- [ ] |\n- d'
		],
		['takes out whole lines', '- a\n«- b\n- c\n»- d', '- a\n|- d'],
		['empties the text', '«- a\n- b»', '|'],
		['is the editor’s on a blank line above', '- a\n\n|- b', undefined],
		['is the editor’s between paragraphs', 'a\n\n|b', undefined]
	]);
});

describe('Delete at a line’s end', () => {
	table(eraseForward, [
		[
			'joins the next item without its markup',
			'- [ ] a|\n- [x] b\n- [ ] c',
			'- [ ] a|b\n- [ ] c'
		],
		['numbers the rest', '1. a|\n2. b\n3. c', '1. a|b\n2. c'],
		['is the editor’s before plain text', '- a|\n  b', undefined],
		['is the editor’s inside a line', '- a|b\n- c', undefined]
	]);
});

describe('Alt+Down', () => {
	table(moveItems(1), [
		['moves past the next item', '- a|\n- b\n- c', '- b\n- a|\n- c'],
		[
			'takes its sub-items along',
			'- [ ] one|\n    - [ ] sub\n    - [ ] sub b\n- [ ] two',
			'- [ ] two\n- [ ] one|\n    - [ ] sub\n    - [ ] sub b'
		],
		[
			'goes past the next one’s sub-items',
			'- a|\n- b\n  - c\n- d',
			'- b\n  - c\n- a|\n- d'
		],
		['takes a wrapped line along', '- a|\n  more\n- b', '- b\n- a|\n  more'],
		['numbers stay in order', '1. a|\n2. b\n3. c', '1. b\n2. a|\n3. c'],
		['stays among its parent’s', '- a\n  - b|\n- c', '- a\n  - b|\n- c'],
		['stops at the list’s end', '- a\n- b|\n\ntext', '- a\n- b|\n\ntext'],
		['keeps the blank lines', '- a|\n\n- b\n\n- c', '- b\n\n- a|\n\n- c'],
		['moves all selected', '- «a\n- b»\n- c', '- c\n- «a\n- b»'],
		['is the editor’s outside a list', 'a|\nb', undefined]
	]);
	it('indents what is under 9. further when it becomes 10.', () => {
		const items = Array.from({ length: 10 }, (_, i) => `${i + 1}. n${i + 1}`);
		items[8] += '|\n   - sub';
		expect(press(moveItems(1), items.join('\n'))).toContain(
			'9. n10\n10. n9|\n    - sub'
		);
	});
});

describe('Alt+Up', () => {
	table(moveItems(-1), [
		[
			'moves before the one above, past its sub-items',
			'- a\n  - b\n- c|',
			'- c|\n- a\n  - b'
		],
		['stops at the list’s start', 'text\n\n- a|\n- b', 'text\n\n- a|\n- b'],
		['numbers stay in order', '1. a\n2. b\n3. c|', '1. a\n2. c|\n3. b']
	]);
});

describe('Ctrl+Shift+9', () => {
	table(toggleTodos, [
		['makes plain text a todo', 'Milk|', '- [ ] Milk|'],
		['makes an empty line one', '|', '- [ ] |'],
		['makes a bullet one', '- a\n  - b|\n- c', '- a\n  - [ ] b|\n- c'],
		['makes a numbered item one', '1. a|', '1. [ ] a|'],
		['ticks a todo', '- [ ] a|', '- [x] a|'],
		['clears a done one', '- [X] a|', '- [ ] a|'],
		['makes a wrapped paragraph one item', 'one\ntwo|', '- [ ] one\n  two|'],
		[
			'makes each line selected one',
			'«one\ntwo\n\nthree»',
			'«- [ ] one\n- [ ] two\n\n- [ ] three»'
		],
		['keeps the ticks there are', '«- a\n- [x] b»', '«- [ ] a\n- [x] b»'],
		['ticks all selected', '«- [ ] a\n- [x] b»', '«- [x] a\n- [x] b»'],
		['then clears all', '«- [x] a\n- [x] b»', '«- [ ] a\n- [ ] b»'],
		['takes the marker of the list above', '* a\n\nb|', '* a\n\n* [ ] b|'],
		['leaves headings and HTML', '«# T\na\n<hr>»', '«# T\n- [ ] a\n<hr>»'],
		['leaves code', '```\na|\n```', '```\na|\n```'],
		['in a quote', '> a|', '> - [ ] a|']
	]);
});

describe('a space after []', () => {
	table(typedBox, [
		['starts a todo', '[]|', '- [ ] |'],
		['before text too', 'a\n\n[]|Milk', 'a\n\n- [ ] |Milk'],
		['after a bullet', '* []|', '* [ ] |'],
		['after a number', '1. []|', '1. [ ] |'],
		['written out, or done', '[x]|', '- [x] |'],
		['stays inside a sentence', 'see []|', undefined],
		['stays in code', '```\n[]|\n```', undefined],
		['stays with a link’s text', '[a]|', undefined]
	]);
});

describe('a new item at the end', () => {
	it.each([
		['- [x] a\n- [ ] b', '- [x] a\n- [ ] b\n- [ ] |'],
		['- [ ] a\n  - [ ] b', '- [ ] a\n  - [ ] b\n- [ ] |'],
		['1. a\n2. b', '1. a\n2. b\n3. |'],
		['* a\n\n* b', '* a\n\n* b\n\n* |']
	])('after %j', (list, after) => {
		expect(shown(withNewItem(list)!)).toBe(after);
	});

	it('goes again when it is left empty, but not one that was there', () => {
		expect(withoutEmptyEnd('- [ ] a\n- [ ] ', '- [ ] a')).toBe('- [ ] a');
		expect(withoutEmptyEnd('- a\n  - \n- ', '- a')).toBe('- a');
		expect(withoutEmptyEnd('- [ ] ')).toBe('');
		expect(withoutEmptyEnd('- a\n- ', '- \n- ')).toBe('- a\n- ');
		expect(withoutEmptyEnd('- a\n-  b', '- a')).toBe('- a\n-  b');
		expect(withoutEmptyEnd('Text\n\n')).toBe('Text\n\n');
	});
});

describe('a list without its done items', () => {
	it.each([
		['- [x] a\n- [ ] b\n- [X] c', '- [ ] b'],
		['- [x] a\n  - note\n  - [x] b\n- [ ] c', '- [ ] c'],
		['- [x] a\n  - [ ] b\n  - [x] c\n- [ ] d', '- [x] a\n  - [ ] b\n- [ ] d'],
		['- [x] a\n  - b\n    - [ ] c', undefined],
		['- a\n  - [x] b\n- c', '- a\n- c'],
		['1. [ ] a\n2. [x] b\n3. [ ] c', '1. [ ] a\n2. [ ] c'],
		['1. [x] a\n2. [ ] b\n3. [ ] c', '1. [ ] b\n2. [ ] c'],
		['- [ ] a\n\n- [x] b\n\n- [ ] c', '- [ ] a\n\n- [ ] c'],
		['- [ ] a\n\n- [x] b', '- [ ] a'],
		['- [x] a\n- [x] b', ''],
		['- [ ] a\n- b', undefined]
	])('of %j', (list, after) => {
		expect(withoutDone(list)).toBe(after);
	});
});

describe('Home', () => {
	const home = (s: string) => {
		const was = marked(s);
		const to = homeOf(was, was.text.lastIndexOf('\n', was.head - 1) + 1);
		return to === undefined
			? undefined
			: shown({ ...was, anchor: to, head: to });
	};
	it('stops after the box, then goes to the line’s start, and back', () => {
		expect(home('- a\n- [ ] bc|')).toBe('- a\n- [ ] |bc');
		expect(home('- a\n- [ ] |bc')).toBe('- a\n|- [ ] bc');
		expect(home('- a\n|- [ ] bc')).toBe('- a\n- [ ] |bc');
		expect(home('text|')).toBeUndefined();
	});
});
