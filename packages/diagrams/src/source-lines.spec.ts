import { describe, expect, it } from 'vitest';
import {
	decodeCodes,
	lineBreaks,
	statementsOf,
	takeDescribed
} from './source-lines';

describe("Mermaid's text", () => {
	it('resolves codes by number and by name, and leaves an unknown name', () => {
		expect(decodeCodes('#35;1 #quot;a#quot; #amp; #semi; #infin;')).toBe(
			'#1 "a" & ; #infin;'
		);
	});

	it('breaks lines at <br>, <br/> and <BR />', () => {
		expect(lineBreaks('a<br>b<br/>c<BR />d')).toBe('a\nb\nc\nd');
	});

	it('splits statements at ; outside quotes and brackets', () => {
		expect(statementsOf('A --> B; B["x;y"] ; C[a;b];;')).toEqual([
			'A --> B',
			'B["x;y"]',
			'C[a;b]'
		]);
	});
});

describe('lines for screen readers', () => {
	it('come out of any diagram: a title, a description on a line or in a block', () => {
		expect(
			takeDescribed(
				'pie\n  accTitle: Pets we own\n  accDescr: How many of each\n  "Dogs" : 3'
			)
		).toEqual({
			text: 'pie\n  "Dogs" : 3',
			described: { title: 'Pets we own', description: 'How many of each' }
		});
		const block = takeDescribed(
			'flowchart LR\n  accDescr {\n    Orders go from the shop\n    to the warehouse\n  }\n  A --> B'
		);
		expect(block.text).toBe('flowchart LR\n  A --> B');
		expect(block.described).toEqual({
			description: 'Orders go from the shop to the warehouse'
		});
		expect(
			takeDescribed('graph TD\n  accDescr { One line }\n  A').described
		).toEqual({
			description: 'One line'
		});
	});
});
