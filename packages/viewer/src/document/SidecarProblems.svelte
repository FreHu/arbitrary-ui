<script lang="ts">
	/**
	 * Says what the aui file being edited and the other files beside the data say wrong, the first few
	 * of each, above the document.
	 */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
	import ProblemLines from './ProblemLines.svelte';

	let {
		file,
		auiErrors = [],
		problems
	}: {
		/** Names the aui file being edited, `orders.aui.json`. */
		file?: string;
		/** Lists what is wrong in `file`, for a host that edits it. */
		auiErrors?: readonly string[];
		/** Lists what the other files beside the data say wrong, by file: its folders' aui files, the schema. */
		problems: readonly SkippedFile[];
	} = $props();
</script>

{#if auiErrors.length}
	<ProblemLines
		about={file ?? ''}
		lines={auiErrors.map((error) =>
			t('app.fileProblem', { file: file ?? '', error })
		)}
	/>
{/if}
{#if problems.length}
	<ProblemLines
		about={[...new Set(problems.map((p) => p.name))].join('\n')}
		lines={problems.map((p) =>
			t('app.fileProblem', { file: p.name, error: p.error })
		)}
	/>
{/if}
