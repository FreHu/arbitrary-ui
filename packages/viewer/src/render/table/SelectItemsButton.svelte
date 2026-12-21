<script lang="ts">
	import IconListChecks from '~icons/lucide/list-checks';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { RowSelection } from './selection.svelte';
	import { ICON_BUTTON } from './table-view';
	import { tooltip } from '../tooltip.svelte.ts';

	/** Turns picking items on and off, the same button in a table's toolbar and above tiles. */
	let { sel }: { sel: RowSelection } = $props();
</script>

<button
	class={[`${ICON_BUTTON} tool`, { on: sel.on }]}
	aria-pressed={sel.on}
	onclick={() => sel.setOn(!sel.on)}
	aria-label={t('table.selectItems')}
	{@attach tooltip(() => t('table.selectItems'))}
>
	<IconListChecks aria-hidden="true" />
</button>
