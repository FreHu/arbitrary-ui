<script lang="ts">
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { shorten } from '@arbitrary-ui/core/infer/shorten';

	/**
	 * Shows a value that threw while it rendered, as it is in the data. The error is a bug, so the
	 * boundary that caught it logs it and the reader isn't told.
	 */
	let { value }: { value: unknown } = $props();

	/** Past this, the raw value is cut: the place it stands in is one value's, not the page's. */
	const MAX_CHARS = 300;
	const raw = $derived.by(() => {
		let text: string;
		try {
			text = typeof value === 'string' ? value : stringify(value);
		} catch {
			text = String(value);
		}
		text ??= String(value);
		return shorten(text, MAX_CHARS + 1);
	});
</script>

<span class="au-render-failed failed">{raw}</span>

<style>
	@layer reset, base, components;
	@layer components {
		.failed {
			font-family: var(--font-mono);
			font-size: 0.92em;
			word-break: break-all;
			color: var(--color-bad-ink);
		}
	}
</style>
