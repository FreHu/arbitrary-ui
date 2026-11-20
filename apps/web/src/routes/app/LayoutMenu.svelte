<!-- Shows the header's layout controls: side by side or one above the other, and what each pane shows. -->
<script lang="ts">
	import IconColumns2 from '~icons/lucide/columns-2';
	import IconRows2 from '~icons/lucide/rows-2';
	import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import { PANES, type Pane } from './pane-layout.ts';

	let {
		panes = $bindable(),
		stackedChoice = $bindable(),
		stacked,
		clicked,
		hidden
	}: {
		/** Holds what the two panes show: left and right, or top and bottom. */
		panes: [Pane, Pane];
		/** Holds the reader's pick: one above the other rather than side by side. */
		stackedChoice: boolean;
		/** Says whether the panes are one above the other as shown: always on a narrow screen. */
		stacked: boolean;
		/** Says, per pane, whether it shows the file clicked in a folder, which leaves nothing to pick. */
		clicked: [boolean, boolean];
		hidden: boolean;
	} = $props();

	const PANE_LABEL: Record<Pane, PlainKey> = {
		editor: 'app.paneEditor',
		preview: 'app.preview',
		outline: 'app.paneOutline',
		structure: 'app.paneStructure',
		none: 'app.paneNothing'
	};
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
	<!-- A phone has no room side by side: there the panes are always one above the other. -->
	<div class="arrangements">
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
		<!-- In a folder the pane beside it shows the clicked file: nothing else to pick. -->
		<span
			class="pane-picker"
			use:tooltip={clicked[i] ? t('app.paneClickedFileTitle') : undefined}
		>
			<select
				id="pane-{i + 1}"
				class="form-control"
				aria-label={t(PANE_NAME[stacked ? 'stacked' : 'side'][i])}
				value={clicked[i] ? 'detail' : pane}
				disabled={clicked[i]}
				onchange={(e) => setPane(i, e.currentTarget.value as Pane)}
			>
				{#if clicked[i]}
					<option value="detail">{t('app.paneClickedFile')}</option>
				{/if}
				{#each PANES as p (p)}
					<!-- One pane always shows something. -->
					<option
						value={p}
						disabled={p === 'none' && panes[1 - i] === 'none'}
					>
						{t(PANE_LABEL[p])}
					</option>
				{/each}
			</select>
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
		.arrangements {
			display: none;
			@media (width >= 48rem) {
				display: flex;
			}
		}
		/* Beside a folder: the clicked file's pane, nothing to pick. */
		.pane-picker select:disabled {
			opacity: 0.6;
		}
	}
</style>
