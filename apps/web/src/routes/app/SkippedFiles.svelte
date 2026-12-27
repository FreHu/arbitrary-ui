<script lang="ts">
	/** Lists the files that couldn't be read on the last open or drop, each with why. */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { reasonOf } from '@arbitrary-ui/core/infer/guards';
	import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
	import Banner from './Banner.svelte';

	let { files, ondismiss }: { files: SkippedFile[]; ondismiss: () => void } =
		$props();
</script>

<Banner tone="warn">
	{#each files as f (f.name)}
		{const [before, after] = $derived(
			t('app.skippedFile', {
				name: '\u0000',
				error: reasonOf(f.error)
			}).split('\u0000')
		)}
		<!-- The name goes in as a marker, so it is bold wherever the language puts it. -->
		<div class="skipped">
			<!-- One line: a line break between them shows as a space before the colon. -->
			{before}<strong>{f.name}</strong>{after}
		</div>
	{/each}
	{#snippet actions()}
		<button onclick={ondismiss}>
			{t('app.dismiss')}
		</button>
	{/snippet}
</Banner>

<style>
	@layer reset, base, components;
	@layer components {
		.skipped {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}
</style>
