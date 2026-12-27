<script lang="ts">
	/**
	 * Says once that the page froze on an earlier visit, offering the recorder's report to copy, and
	 * starts the recorder for this visit.
	 */
	import { onMount } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { copyText } from '@arbitrary-ui/viewer/render/clipboard';
	import { startFreezeRecorder } from '#web/debug/freeze.ts';
	import {
		reportText,
		takeReport,
		type Report
	} from '#web/debug/freeze-store.ts';

	/** Holds a freeze the recorder caught on an earlier visit, shown once. */
	let frozeLast = $state<Report>();
	onMount(() => {
		takeReport()
			.then((r) => {
				if (!r) return;
				frozeLast = r;
				// In dev the server already has it: the recorder posted it to /__freeze when it saved it.
				console.warn(`[freeze recorder]\n${reportText(r)}`);
			})
			.catch(() => {})
			.finally(() => startFreezeRecorder());
	});
</script>

{#if frozeLast}
	{const time = $derived(frozeLast.at.slice(11, 19))}
	{const action = $derived(
		frozeLast.crumbs.at(-1)?.what ?? t('app.frozeNoAction')
	)}
	<div
		class="au-freeze-report banner warn screen-only freeze"
		role="alert"
	>
		<span class="freeze-text">
			{frozeLast.recoveredAfterMs === undefined
				? t('app.frozeNever', { time, action })
				: t('app.frozeRecovered', {
						time,
						seconds: Math.round(frozeLast.recoveredAfterMs / 1000),
						action
					})}
		</span>
		<button
			class="freeze-action framed"
			onclick={(e) => {
				copyText(reportText(frozeLast!), e.currentTarget);
			}}
		>
			{t('app.copyReport')}
		</button>
		<button
			class="freeze-action"
			onclick={() => (frozeLast = undefined)}
		>
			{t('app.dismiss')}
		</button>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.freeze {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.freeze-text {
			min-width: 0;
			flex: 1;
		}
		.freeze-action {
			padding: 0.125rem 0.5rem;
			border-radius: var(--radius-sm);
			&.framed {
				border: 1px solid var(--color-warn-line);
			}
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-warn-tint);
				}
			}
		}
	}
</style>
