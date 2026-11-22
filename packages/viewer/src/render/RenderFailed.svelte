<script lang="ts">
	import { messageOf } from '@arbitrary-ui/core/infer/guards';
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from './tooltip';

	/** Shows a value that threw while it rendered: as it is in the data, and why in the tooltip. */
	let { value, error }: { value: unknown; error: unknown } = $props();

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
		return text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}…` : text;
	});
	const reason = $derived(messageOf(error));
</script>

<span
	class="au-render-failed failed"
	use:tooltip={t('value.renderFailed', { reason })}
>
	{raw}
</span>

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
