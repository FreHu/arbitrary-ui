<script lang="ts">
	/**
	 * Says what the hints, the labels file being edited and the other files beside the data say wrong,
	 * the first few of each.
	 */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
	import Banner from './Banner.svelte';

	/** Sets how many of each kind are listed. */
	const FIRST = 5;

	let {
		hintErrors,
		labels,
		problems
	}: {
		hintErrors: readonly string[];
		/** Holds the edited labels file's errors, and its language unless it is the data's own. */
		labels: { errors: readonly string[]; lang?: string };
		/** Lists what the other files beside the data say wrong, by file. */
		problems: readonly SkippedFile[];
	} = $props();
</script>

{#if hintErrors.length}
	<Banner
		tone="warn"
		mono
	>
		{#each hintErrors.slice(0, FIRST) as e, i (i)}<div>
				{t('app.hintsError', { error: e })}
			</div>{/each}
		{#if hintErrors.length > FIRST}<div>
				{t('app.moreErrors', { count: hintErrors.length - FIRST })}
			</div>{/if}
	</Banner>
{/if}
{#if labels.errors.length || problems.length}
	<Banner
		tone="warn"
		mono
	>
		{#each labels.errors.slice(0, FIRST) as e, i (i)}<div>
				{labels.lang !== undefined
					? t('app.labelsError', { lang: labels.lang, error: e })
					: t('app.labelsAllError', { error: e })}
			</div>{/each}
		{#each problems.slice(0, FIRST) as p, i (i)}<div>
				{t('app.fileProblem', { file: p.name, error: p.error })}
			</div>{/each}
	</Banner>
{/if}
