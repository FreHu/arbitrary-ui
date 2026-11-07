import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { builtInThemes } from '@arbitrary-ui/viewer/themes/index';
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
			{ kind: 'compare', uris: 'file:///a.json', title: 'a' },
			{ kind: 'compare', uris: [1], title: 'a' },
			{ kind: 'compare', uris: [] },
			{ kind: 'split', uris: [] }
		])
			expect(isPanelState(s), JSON.stringify(s)).toBe(false);
	});
});

describe('arbitraryUi.theme setting', () => {
	it("offers the viewer's built-in themes, by their names", () => {
		const setting = JSON.parse(
			readFileSync(new URL('../package.json', import.meta.url), 'utf8')
		).contributes.configuration.properties['arbitraryUi.theme'] as {
			enum: string[];
			enumItemLabels: string[];
		};
		const offered = setting.enum
			.map((id, i) => [id, setting.enumItemLabels[i]])
			.sort();
		expect(offered).toEqual(
			[
				['', 'Plain'],
				...builtInThemes.map((t) => [t.id.replace(/^builtin:/, ''), t.name])
			].sort()
		);
	});
});
