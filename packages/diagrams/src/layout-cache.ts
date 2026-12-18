// Remembers dagre's last layouts, so a layout choice switched back (Right, then Down again) or a
// diagram drawn again (an edit undone) doesn't run dagre a second time.
import { stringify } from '@arbitrary-ui/core/infer/json';
import type { LayoutRequest, LayoutResult } from './dagre-run';

/**
 * Names a request by all it holds: the code's graph, the layout choices and every measured size.
 * So a change of font, which changes the sizes, lays it out again.
 */
export const layoutKey = (r: LayoutRequest): string => stringify(r);

/** Keeps the layouts of the last `size` requests, the one used last kept longest. */
export class LayoutCache {
	#size: number;
	#kept = new Map<string, LayoutResult>();

	constructor(size = 24) {
		this.#size = size;
	}

	get(key: string): LayoutResult | undefined {
		const r = this.#kept.get(key);
		if (r) {
			this.#kept.delete(key);
			this.#kept.set(key, r);
		}
		return r;
	}

	set(key: string, result: LayoutResult) {
		this.#kept.delete(key);
		this.#kept.set(key, result);
		for (const old of this.#kept.keys()) {
			if (this.#kept.size <= this.#size) break;
			this.#kept.delete(old);
		}
	}
}
