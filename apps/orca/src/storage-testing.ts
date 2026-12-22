import type { HostCall } from './whats-new';

/** Stands in for Orca's host: the plugin's storage, as `storage.get` and `storage.set` answer. */
export function storageHost(stored: Record<string, unknown>): HostCall {
	return (method, params) => {
		const { key, value } = params as { key: string; value?: unknown };
		if (method === 'storage.get')
			return Promise.resolve({ value: stored[key] });
		if (method === 'storage.set') return Promise.resolve((stored[key] = value));
		return Promise.reject(new Error(`no ${method}`));
	};
}
