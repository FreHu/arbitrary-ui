import { describe, expect, it } from 'vitest';
import { isPanelState } from './protocol';

describe('isPanelState', () => {
	it('takes the states the webview saves', () => {
		expect(isPanelState({ kind: 'follow', uri: 'file:///a.json' })).toBe(true);
		expect(
			isPanelState({
				kind: 'compare',
				uris: ['file:///a.json'],
				title: 'a + b'
			})
		).toBe(true);
	});

	it('refuses what another version might have saved', () => {
		for (const s of [
			undefined,
			null,
			'follow',
			{ kind: 'follow' },
			{ kind: 'follow', url: 'file:///a.json' },
			{
				kind: 'compare',
				uris: 'file:///a.json',
				title: 'a'
			},
			{
				kind: 'compare',
				uris: [1],
				title: 'a'
			},
			{ kind: 'compare', uris: [] },
			{ kind: 'split', uris: [] }
		])
			expect(isPanelState(s), JSON.stringify(s)).toBe(false);
	});
});
