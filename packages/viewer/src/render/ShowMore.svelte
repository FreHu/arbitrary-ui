<script lang="ts">
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { settings } from './context';

	let {
		left,
		step,
		onmore
	}: {
		/** Holds how many items are still hidden. */
		left: number;
		/** Holds how many items one click shows. */
		step: number;
		onmore: () => void;
	} = $props();

	const s = settings();
	const count = (n: number) => formatCount(n, s.format.locale);
</script>

<!-- Reveals the next step of a long list: the rest at once when it's no more than a step. -->
<button
	class="link more"
	onclick={onmore}
>
	{left <= step
		? t('value.showMore', { n: count(left), count: left })
		: t('value.showMoreOf', { step: count(step), n: count(left) })}
</button>

<style>
	@layer reset, base, components;
	@layer components {
		/* On a line of its own, even after an inline run of numbers. */
		.more {
			display: block;
			width: fit-content;
			margin-top: 0.5rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
	}
</style>
