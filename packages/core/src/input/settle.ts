import { messageOf } from '../infer/guards';
import type { SkippedFile } from './combine';

/**
 * Reads every item, each on its own: one that fails is listed with why, and the rest still
 * arrive, where Promise.all would drop them all for it.
 */
export async function settleAll<T, R>(
	items: readonly T[],
	nameOf: (item: T) => string,
	read: (item: T) => Promise<R>
): Promise<{ read: R[]; unreadable: SkippedFile[] }> {
	const settled = await Promise.allSettled(items.map(read));
	const out: R[] = [];
	const unreadable: SkippedFile[] = [];
	settled.forEach((s, i) => {
		if (s.status === 'fulfilled') out.push(s.value);
		else
			unreadable.push({
				name: nameOf(items[i]),
				error: messageOf(s.reason)
			});
	});
	return { read: out, unreadable };
}
