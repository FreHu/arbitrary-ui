<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { SharedLabel } from '@arbitrary-ui/core/infer/hints';

	/**
	 * The fields a folder's shared labels.json words, read only, with the file each comes from: the
	 * Labels tab's editor holds only the data's own file, and these would otherwise show nowhere.
	 */
	let { shared }: { shared: SharedLabel[] } = $props();

	const n = $derived(shared.length.toLocaleString());
</script>

<details class="shrink-0 border-b border-line bg-subtle text-xs">
	<summary class="cursor-pointer px-3 py-1.5 text-ink-soft hover:text-ink">
		{t('app.sharedLabels', { count: shared.length, n })}
	</summary>
	<div class="max-h-48 overflow-auto px-3 pb-2">
		<p class="mb-1.5 text-muted">{t('app.sharedLabelsNote')}</p>
		<table class="w-full">
			<tbody>
				{#each shared as s (s.field)}
					<tr>
						<td class="py-0.5 pr-3 font-mono text-ink-soft">{s.field}</td>
						<td class="py-0.5 pr-3 text-ink">
							{s.label ?? t('app.sharedLabelsValues')}
						</td>
						<td class="py-0.5 font-mono text-muted">{s.from}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</details>
