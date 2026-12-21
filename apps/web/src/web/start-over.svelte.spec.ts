import { describe, expect, it } from 'vitest';
import { LICENSE_KEY } from './license.svelte.ts';
import { inStore } from './idb';
import { startOver } from './start-over';

const names = async () => (await indexedDB.databases()).map((d) => d.name);

describe('starting over', () => {
	it('forgets the settings, layout and remembered files, and keeps the license key and other sites’ keys', async () => {
		localStorage.setItem('arbitrary-ui:theme', 'builtin:paper');
		localStorage.setItem('arbitrary-ui:own-text', '{"text":"$$ x $$"}');
		localStorage.setItem(LICENSE_KEY, 'key');
		localStorage.setItem('someone-else', 'kept');
		await inStore(
			'arbitrary-ui-start-over-spec',
			'entries',
			'readwrite',
			(s) => s.put({ id: 'a', name: 'orders.json' }),
			{ keyPath: 'id' }
		);
		expect(await names()).toContain('arbitrary-ui-start-over-spec');

		await startOver();

		expect(localStorage.getItem('arbitrary-ui:theme')).toBeNull();
		expect(localStorage.getItem('arbitrary-ui:own-text')).toBeNull();
		expect(localStorage.getItem(LICENSE_KEY)).toBe('key');
		expect(localStorage.getItem('someone-else')).toBe('kept');
		expect(await names()).not.toContain('arbitrary-ui-start-over-spec');
		localStorage.removeItem(LICENSE_KEY);
		localStorage.removeItem('someone-else');
	});
});
