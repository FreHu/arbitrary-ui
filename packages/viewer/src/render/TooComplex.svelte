<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Complexity } from '@arbitrary-ui/core/infer/formats/too-complex';
	import { tooltip } from './tooltip.svelte.ts';

	/**
	 * Shows a strip above a file shown as its text because its parser gave up on it: says it is too
	 * complex, and on hover how, that nothing in it runs, and that its only effect is on memory.
	 */
	let { complexity }: { complexity: Complexity } = $props();
</script>

<div
	class="au-too-complex banner warn"
	role="status"
	{@attach tooltip(() =>
		complexity === 'repeats'
			? t('document.tooComplexRepeats')
			: t('document.tooComplexNests')
	)}
>
	{t('document.tooComplex')}
</div>
