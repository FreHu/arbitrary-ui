import { describe, expect, it, vi } from 'vitest';
import { keptInStorage } from './kept';
import { storageHost } from './storage-testing';
import type { HostCall } from './whats-new';

vi.mock('@arbitrary-ui/viewer/render/in-background', () => ({
	inBackground: (work: Promise<unknown>) => work.catch(() => {})
}));

/**
 * Stands in for Orca’s host: the plugin’s storage, which refuses each read while `orca.refusesReads`,
 * as past its limit, and counts the ones sent.
 */
function host(stored: Record<string, unknown>) {
	const orca = { refusesReads: false, sent: 0 };
	const storage = storageHost(stored);
	const call: HostCall = (method, params) => {
		orca.sent++;
		if (orca.refusesReads && method === 'storage.get')
			return Promise.reject(new Error('too many panel requests'));
		return storage(method, params);
	};
	return Object.assign(orca, { call });
}

/** Lets the writes started by `save` finish. */
const written = () => new Promise((done) => setTimeout(done));

describe('what the Orca editor’s toolbar keeps', () => {
	it('keeps every setting in the one entry, and changes only what was picked, so another tab’s pick stays', async () => {
		const stored: Record<string, unknown> = { kept: { theme: 'paper' } };
		const [first, second] = await Promise.all([
			keptInStorage(host(stored).call),
			keptInStorage(host(stored).call)
		]);
		first.save('text-size', 'large');
		await written();
		second.save('dates', 'relative');
		await written();
		expect(stored).toEqual({
			kept: { theme: 'paper', 'text-size': 'large', dates: 'relative' }
		});
	});

	it('writes the settings a tab saves in one go together, so opening files stays within Orca’s limit', async () => {
		const orca = host({});
		const kept = await keptInStorage(orca.call);
		for (let i = 0; i < 20; i++) kept.save(`setting-${i}`, 'default');
		await written();
		// The read as it opens, then one read and one write.
		expect(orca.sent).toBe(3);
	});

	it('reads what another tab picked, its own picks not yet written kept', async () => {
		const stored: Record<string, unknown> = { kept: {} };
		const [here, there] = await Promise.all([
			keptInStorage(host(stored).call),
			keptInStorage(host(stored).call)
		]);
		there.save('editing', 'on');
		await written();
		here.save('dates', 'relative');
		expect(await here.refresh()).toBe(true);
		expect([here.load('editing'), here.load('dates')]).toEqual([
			'on',
			'relative'
		]);
	});

	it('saves nothing in a tab whose read was refused, so defaults never go over what is kept', async () => {
		const stored: Record<string, unknown> = { kept: { 'text-size': 'large' } };
		const orca = host(stored);
		orca.refusesReads = true;
		const kept = await keptInStorage(orca.call);
		orca.refusesReads = false;
		kept.save('text-size', 'default');
		await written();
		expect(stored).toEqual({ kept: { 'text-size': 'large' } });
	});

	it('writes nothing where the read before the write is refused', async () => {
		const stored: Record<string, unknown> = {
			kept: { theme: 'paper', dates: 'absolute' }
		};
		const orca = host(stored);
		const kept = await keptInStorage(orca.call);
		orca.refusesReads = true;
		kept.save('dates', 'relative');
		await written();
		expect(stored).toEqual({ kept: { theme: 'paper', dates: 'absolute' } });
	});
});
