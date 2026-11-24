<!-- Shows the header's layout controls: side by side or one above the other, and what each pane shows. -->
<script lang="ts">
	import IconColumns2 from '~icons/lucide/columns-2';
	import IconRows2 from '~icons/lucide/rows-2';
	import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import { PANES, type Pane } from './pane-layout.ts';
	import './segments.css';

	let {
		panes = $bindable(),
		stackedChoice = $bindable(),
		stacked,
		folder,
		shown,
		hidden
	}: {
		/** Holds what the two panes show: left and right, or top and bottom. */
		panes: [Pane, Pane];
		/** Holds the reader's pick: one above the other rather than side by side. */
		stackedChoice: boolean;
		/** Says whether the panes are one above the other as shown: always on a narrow screen. */
		stacked: boolean;
		/** Says a folder shows: its pane is the preview, the other the file clicked in it or nothing. */
		folder: boolean;
		/** Holds what each pane shows now, the clicked file (`detail`) among them. */
		shown: [Pane | 'detail', Pane | 'detail'];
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

	/**
	 * Shows the file clicked in a folder in pane `i`, or nothing there. The pane keeps what it held for
	 * after the folder; one that held nothing takes the editor, as a second pane does by default.
	 */
	function setBeside(i: number, on: boolean) {
		if (!on) setPane(i, 'none');
		else if (panes[i] === 'none') setPane(i, 'editor');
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
		{#if folder}
			<!-- Beside a folder: its pane is the preview, the other the file clicked in it or nothing. -->
			<span
				class="pane-picker"
				use:tooltip={t('app.paneClickedFileTitle')}
			>
				<select
					id="pane-{i + 1}"
					class="form-control"
					aria-label={t(PANE_NAME[stacked ? 'stacked' : 'side'][i])}
					value={shown[i]}
					disabled={shown[i] === 'preview'}
					onchange={(e) => setBeside(i, e.currentTarget.value === 'detail')}
				>
					{#if shown[i] === 'preview'}
						<option value="preview">{t(PANE_LABEL.preview)}</option>
					{:else}
						<option value="detail">{t('app.paneClickedFile')}</option>
						<option value="none">{t(PANE_LABEL.none)}</option>
					{/if}
				</select>
			</span>
		{:else}
			<span class="pane-picker">
				<select
					id="pane-{i + 1}"
					class="form-control"
					aria-label={t(PANE_NAME[stacked ? 'stacked' : 'side'][i])}
					value={pane}
					onchange={(e) => setPane(i, e.currentTarget.value as Pane)}
				>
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
		{/if}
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
		/* Beside a folder: the folder's own pane, always its preview. */
		.pane-picker select:disabled {
			opacity: 0.6;
		}
	}
</style>
