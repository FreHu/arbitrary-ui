<script lang="ts">
	/**
	 * Says what the aui file being edited and the other files beside the data say wrong, the first few
	 * of each.
	 */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
	import Banner from './Banner.svelte';

	/** Sets how many of each kind are listed. */
	const FIRST = 5;

	let {
		file,
		auiErrors,
		problems
	}: {
		/** Names the aui file being edited, `orders.aui.json`. */
		file: string;
		auiErrors: readonly string[];
		/** Lists what the other files beside the data say wrong, by file: its folders' aui files, the schema. */
		problems: readonly SkippedFile[];
	} = $props();
</script>

{#if auiErrors.length}
	<Banner
		tone="warn"
		mono
	>
		{#each auiErrors.slice(0, FIRST) as e, i (i)}<div>
				{t('app.fileProblem', { file, error: e })}
			</div>{/each}
		{#if auiErrors.length > FIRST}<div>
				{t('app.moreErrors', { count: auiErrors.length - FIRST })}
			</div>{/if}
	</Banner>
{/if}
{#if problems.length}
	<Banner
		tone="warn"
		mono
	>
		{#each problems.slice(0, FIRST) as p, i (i)}<div>
				{t('app.fileProblem', { file: p.name, error: p.error })}
			</div>{/each}
	</Banner>
{/if}
