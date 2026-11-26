<script lang="ts">
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { SharedLabel } from '@arbitrary-ui/core/infer/hints';

	/**
	 * Lists the fields a folder's shared labels.json labels, read only, with the file each comes from: the
	 * Labels tab's editor holds only the data's own file, and these would otherwise show nowhere.
	 */
	let {
		shared,
		locale
	}: {
		shared: SharedLabel[];
		/** Writes the count in this locale: the reader's number format. */
		locale: string | undefined;
	} = $props();

	const n = $derived(formatCount(shared.length, locale));
</script>

<details class="shared">
	<summary>
		{t('app.sharedLabels', { count: shared.length, n })}
	</summary>
	<div class="body">
		<p class="note">{t('app.sharedLabelsNote')}</p>
		<table>
			<tbody>
				{#each shared as s (s.field)}
					<tr>
						<td class="field">{s.field}</td>
						<td class="label">
							{s.label ?? t('app.sharedLabelsValues')}
						</td>
						<td class="from">{s.from}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</details>

<style>
	@layer reset, base, components;
	@layer components {
		.shared {
			flex-shrink: 0;
			border-bottom: 1px solid var(--color-line);
			background-color: var(--color-subtle);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		summary {
			padding: 0.375rem 0.75rem;
			color: var(--color-ink-soft);
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink);
				}
			}
		}
		.body {
			max-height: 12rem;
			overflow: auto;
			padding: 0 0.75rem 0.5rem;
		}
		.note {
			margin-bottom: 0.375rem;
			color: var(--color-muted);
		}
		table {
			width: 100%;
		}
		td {
			padding-block: 0.125rem;
		}
		.field,
		.label {
			padding-right: 0.75rem;
		}
		.field {
			font-family: var(--font-mono);
			color: var(--color-ink-soft);
		}
		.label {
			color: var(--color-ink);
		}
		.from {
			font-family: var(--font-mono);
			color: var(--color-muted);
		}
	}
</style>
