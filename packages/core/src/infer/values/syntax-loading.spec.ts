import { describe, expect, it } from 'vitest';
import { loadSyntax, syntaxTokens } from './syntax';

// Its own file: the grammars load once per module, and this checks the moment before they have.
describe('code colored before the grammars have loaded', () => {
	it('is one plain piece, then colored once they are here; a language without a grammar is neither', async () => {
		expect(syntaxTokens('const a = 1;', 'tsx')).toEqual([
			{ text: 'const a = 1;' }
		]);
		expect(syntaxTokens('PROGRAM-ID. A.', 'cobol')).toBeUndefined();
		await loadSyntax();
		expect(syntaxTokens('const a = 1;', 'tsx')!.map((t) => t.kind)).toContain(
			'keyword'
		);
		expect(syntaxTokens('PROGRAM-ID. A.', 'cobol')).toBeUndefined();
	});
});
