import { describe, expect, it } from 'vitest';
import { decodeCodes, lineBreaks, statementsOf } from './source-lines';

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
