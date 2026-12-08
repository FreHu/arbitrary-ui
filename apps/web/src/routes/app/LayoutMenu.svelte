<!-- Shows the header's layout controls: side by side or one above the other, and what each pane shows. -->
<script lang="ts">
	import IconColumns2 from '~icons/lucide/columns-2';
	import IconRows2 from '~icons/lucide/rows-2';
	import IconX from '~icons/lucide/x';
	import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import { PANES, type Pane } from './pane-layout.ts';
	import './segments.css';

	let {
		panes = $bindable(),
		stackedChoice = $bindable(),
		stacked,
		hidden
	}: {
		/** Holds what the two panes show: left and right, or top and bottom. */
		panes: [Pane, Pane];
		/** Holds the reader's pick: one above the other rather than side by side. */
		stackedChoice: boolean;
		/** Says whether the panes are one above the other as shown: always on a narrow screen. */
		stacked: boolean;
		hidden: boolean;
	} = $props();

	const PANE_LABEL: Record<Exclude<Pane, 'none'>, PlainKey> = {
		files: 'app.paneFiles',
		editor: 'app.paneEditor',
		preview: 'app.preview',
		outline: 'app.paneOutline',
		structure: 'app.paneStructure'
	};
	/** Lists what a pane can show: a left-out pane is closed with its ×, not picked. */
	const SHOWN = PANES.filter((p) => p !== 'none');
	/** Names each select, by where its pane is. */
	const PANE_NAME: Record<'side' | 'stacked', [PlainKey, PlainKey]> = {
		side: ['app.paneLeft', 'app.paneRight'],
		stacked: ['app.paneTop', 'app.paneBottom']
	};
	const ARRANGEMENTS = [
		{
			stacked: false,
			label: 'app.layoutSide',
			icon: IconColumns2
		},
		{
			stacked: true,
			label: 'app.layoutStacked',
			icon: IconRows2
		}
	] satisfies {
		stacked: boolean;
		label: PlainKey;
		icon: typeof IconColumns2;
	}[];

	function setPane(i: number, kind: Pane) {
		panes = panes.with(i, kind) as [Pane, Pane];
	}
</script>

<div
	class="layout"
	role="group"
	aria-label={t('app.layout')}
	{hidden}
>
	<!-- A phone has no room side by side: there the panes are always one above the other. One pane has
	     nothing to arrange. -->
	<div
		class="arrangements"
		hidden={panes.includes('none')}
	>
		{#each ARRANGEMENTS as a (a.label)}
			<button
				id={a.stacked ? 'layout-stacked' : 'layout-side'}
				class="segment small-label"
				aria-pressed={stackedChoice === a.stacked}
				use:tooltip={t(a.label)}
				onclick={() => (stackedChoice = a.stacked)}
			>
				<a.icon
					class="header-icon"
					aria-hidden="true"
				/>
				<span class="sr-only">{t(a.label)}</span>
			</button>
		{/each}
	</div>
	{#each panes as pane, i (i)}
		<span class="pane-picker">
			{#if pane === 'none'}
				<!-- The left-out pane's place: picking a view shows it in a second pane. -->
				<select
					id="pane-{i + 1}"
					class="form-control add"
					aria-label={t('app.addPane')}
					value=""
					onchange={(e) => setPane(i, e.currentTarget.value as Pane)}
				>
					<option
						value=""
						disabled
					>
						{t('app.addPane')}
					</option>
					{#each SHOWN as p (p)}
						<option value={p}>{t(PANE_LABEL[p])}</option>
					{/each}
				</select>
			{:else}
				<select
					id="pane-{i + 1}"
					class="form-control"
					aria-label={t(PANE_NAME[stacked ? 'stacked' : 'side'][i])}
					value={pane}
					onchange={(e) => setPane(i, e.currentTarget.value as Pane)}
				>
					{#each SHOWN as p (p)}
						<option value={p}>{t(PANE_LABEL[p])}</option>
					{/each}
				</select>
				<!-- One pane always shows something: the last one has no ×. -->
				{#if panes[1 - i] !== 'none'}
					<button
						class="icon-button close"
						aria-label={t('app.closePane', { name: t(PANE_LABEL[pane]) })}
						use:tooltip={t('app.closePane', { name: t(PANE_LABEL[pane]) })}
						onclick={() => setPane(i, 'none')}
					>
						<IconX aria-hidden="true" />
					</button>
				{/if}
			{/if}
		</span>
	{/each}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.layout {
			display: flex;
			align-items: center;
			gap: 0.375rem;
		}
		.pane-picker {
			display: flex;
			align-items: center;
		}
		/* The × belongs to the dropdown before it: small and quiet beside it. */
		.close {
			padding: 0.25rem;
			color: var(--color-muted);
			:global(svg) {
				width: 0.875rem;
				height: 0.875rem;
			}
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink);
				}
			}
		}
		.arrangements {
			display: none;
			@media (width >= 48rem) {
				display: flex;
			}
		}
	}
</style>
