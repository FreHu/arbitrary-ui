// What lines from the clipboard become on a list's item, as texts before and after.
import { describe, expect, it } from 'vitest';
import { pasteItems } from './list-paste';
import { press } from './list-testing';

const rows: [
	string,
	clipboard: string,
	before: string,
	after: string | undefined
][] = [
	[
		'plain lines on an empty item',
		'Apples\nPears\nPlums',
		'- [ ] Milk\n- [ ] |',
		'- [ ] Milk\n- [ ] Apples\n- [ ] Pears\n- [ ] Plums|'
	],
	[
		'plain lines after text',
		'Apples\nPears',
		'- [ ] Buy |\n- [ ] Milk',
		'- [ ] Buy Apples\n- [ ] Pears|\n- [ ] Milk'
	],
	[
		'plain lines inside text',
		'red\ngreen ',
		'- a |apples',
		'- a red\n- green|apples'
	],
	[
		'todos, their ticks kept',
		'- [x] Apples\n- [ ] Pears\n',
		'* [ ] |',
		'* [x] Apples\n* [ ] Pears|'
	],
	[
		'todos after an item’s text',
		'- [x] Apples\n- [ ] Pears',
		'- [ ] Milk|\n- [ ] Bread',
		'- [ ] Milk\n- [x] Apples\n- [ ] Pears|\n- [ ] Bread'
	],
	['one todo on an empty item', '- [ ] Apples', '- [ ] |', '- [ ] Apples|'],
	['one line of text', 'Apples', '- [ ] |', undefined],
	['one todo inside text', '- [ ] Apples', '- [ ] a|', undefined],
	['bullets into a list of todos', '* a\n* b', '- [ ] |', '- [ ] a\n- [ ] b|'],
	['todos into a list of bullets', '- [x] a\n- b', '- |', '- [x] a\n- b|'],
	[
		'bullets from another program',
		'•\tApples\r\n•\tPears\r\n',
		'- [ ] |',
		'- [ ] Apples\n- [ ] Pears|'
	],
	['boxes from another program', '☐ a\n☑ b', '- [ ] |', '- [ ] a\n- [x] b|'],
	[
		'nested items, indented as the file does',
		'- a\n  - b\n    - c\n- d',
		'- x\n    - y\n- |',
		'- x\n    - y\n- a\n    - b\n        - c\n- d|'
	],
	[
		'nested items under a sub-item',
		'- a\n  - b',
		'- x\n  - |',
		'- x\n  - a\n    - b|'
	],
	['lines nested by tabs', 'a\n\tb\nc', '- |', '- a\n  - b\n- c|'],
	['numbers go on', 'b\nc', '1. a\n2. |\n3. d', '1. a\n2. b\n3. c|\n4. d'],
	['numbered lines into bullets', '1. a\n2. b', '- |', '- a\n- b|'],
	[
		'Windows line ends, blank lines between',
		'a\r\n\r\nb\r\n',
		'- |',
		'- a\n- b|'
	],
	['an item that wraps', '- one\n  more\n- two', '- |', '- one more\n- two|'],
	['over a selection', 'c\nd', '- a«b»', '- ac\n- d|'],
	[
		'a list with blank lines between',
		'b\nc',
		'- a\n\n- |',
		'- a\n\n- b\n\n- c|'
	],
	['code', '```\na\n```', '- |', undefined],
	['outside a list', 'a\nb', 'x|', undefined],
	['a sum that starts with a minus', '-5 °C\n-7 °C', '- |', '- -5 °C\n- -7 °C|']
];

describe('pasting on an item', () => {
	it.each(rows)('%s', (_, clipboard, before, after) =>
		expect(press(pasteItems(clipboard), before)).toBe(after)
	);
});
