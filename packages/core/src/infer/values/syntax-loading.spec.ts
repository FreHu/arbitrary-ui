import { describe, expect, it, onTestFinished, vi } from 'vitest';

describe('code colored before the grammars have loaded', () => {
	it('is one plain piece, then colored once they are here; a language without a grammar is neither', async () => {
		// Modules of its own: the grammars load once per module, and this checks the moment before.
		vi.resetModules();
		onTestFinished(() => void vi.resetModules());
		const { loadSyntax, syntaxTokens } = await import('./syntax');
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
