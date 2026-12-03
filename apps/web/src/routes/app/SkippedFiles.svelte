<script lang="ts">
	/** Lists the files that couldn't be read on the last open or drop, each with why. */
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { SkippedFile } from '@arbitrary-ui/core/input/combine';
	import Banner from './Banner.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';

	let { files, ondismiss }: { files: SkippedFile[]; ondismiss: () => void } =
		$props();
</script>

<Banner tone="warn">
	{#each files as f (f.name)}
		{@const [before, after] = (
			f.plain
				? t('app.skippedFileWhy', { name: '\u0000', why: f.error })
				: t('app.skippedFile', { name: '\u0000', error: f.error })
		).split('\u0000')}
		<!-- The name goes in as a marker, so it is bold wherever the language puts it. A reason in the
		     reader's words keeps the reading library's own message as its tooltip. -->
		<div
			class="skipped"
			use:tooltip={f.detail
				? t('app.skippedFileDetail', { detail: f.detail })
				: undefined}
		>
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
