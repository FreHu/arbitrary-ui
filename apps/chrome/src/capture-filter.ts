import { everyWordIn } from '@arbitrary-ui/core/infer/fold';
import type { Capture } from './capture';

/**
 * Lists the captures whose method, URL or tooltip hold every word of `query`, any case or accent,
 * newest first: `orders get` finds GET …/orders. A query without words lists them all.
 */
export function filterCaptures(captures: Capture[], query: string): Capture[] {
	const holds = everyWordIn(query);
	const newest = [...captures].reverse();
	return holds
		? newest.filter((c) => holds(`${c.method} ${c.url} ${c.tooltip ?? ''}`))
		: newest;
}
