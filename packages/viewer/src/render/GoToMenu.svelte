<!-- Picks where the data diagram starts: any object something refers to, found by its name. -->
<script lang="ts">
	import { floating } from './floating';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { pathPattern } from '@arbitrary-ui/core/infer/hints';
	import { placeLabel, type Place, type RefTargetPlace } from './data-layout';
	import IconUsedBy from '~icons/lucide/arrow-left';

	let {
		x,
		y,
		targets,
		atTop,
		format,
		onpick,
		onclose
	}: {
		x: number;
		y: number;
		/** Lists what references point to, the most referred to first. */
		targets: RefTargetPlace[];
		/** Tells whether the diagram starts at the top: else it offers to go back there. */
		atTop: boolean;
		/** Formats a count in the reader's numbers. */
		format: (n: number) => string;
		onpick: (place: Place) => void;
		onclose: () => void;
	} = $props();

	/** Limits the lines listed at once: typing narrows the rest. */
	const SHOWN = 100;
	let search = $state('');
	const matching = $derived.by(() => {
		const q = search.trim().toLowerCase();
		if (!q) return targets;
		return targets.filter(
			(x) =>
				x.name.toLowerCase().includes(q)
				|| placeLabel(x.place).toLowerCase().includes(q)
		);
	});
	let list = $state<HTMLElement>();

	function pick(place: Place) {
		onpick(place);
		onclose();
	}
	/** Moves the keyboard through the list: Down from the field into it, Up and Down along it. */
	function onkeydown(e: KeyboardEvent) {
		const items = [...(list?.querySelectorAll<HTMLElement>('button') ?? [])];
		const at = items.indexOf(document.activeElement as HTMLElement);
		if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
			const first = matching[0];
			if (first) pick(first.place);
			e.preventDefault();
			return;
		}
		const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
		if (!step) return;
		e.preventDefault();
		const next = items[Math.max(0, Math.min(items.length - 1, at + step))];
		next?.focus();
	}
</script>

<div
	role="dialog"
	aria-label={t('structure.goTo')}
	tabindex="-1"
	use:floating={{ x, y, onclose, focus: 'input' }}
	class="au-structure-go-to popup go-to"
	{onkeydown}
>
	<input
		class="form-control field"
		type="search"
		placeholder={t('structure.goToSearch')}
		aria-label={t('structure.goToSearch')}
		bind:value={search}
	/>
	<ul
		class="targets"
		bind:this={list}
	>
		{#if !atTop}
			<li>
				<button
					class="target top"
					onclick={() => pick([])}
				>
					{t('structure.goToTop')}
				</button>
			</li>
		{/if}
		{#each matching.slice(0, SHOWN) as x (pathPattern(x.place))}
			<li>
				<button
					class="target"
					onclick={() => pick(x.place)}
				>
					<span class="name">{x.name}</span>
					<!-- How many places refer to it: an arrow and the count, as on its box. -->
					<span
						class="hint count"
						aria-label={t('structure.usedByHeading', {
							count: x.count,
							n: format(x.count)
						})}
					>
						<IconUsedBy
							class="icon"
							aria-hidden="true"
						/>{format(x.count)}
					</span>
					<span class="hint path">{placeLabel(x.place.slice(0, -1))}</span>
				</button>
			</li>
		{:else}
			<li class="hint none">{t('structure.goToNone')}</li>
		{/each}
	</ul>
	{#if matching.length > SHOWN}
		<p class="hint">
			{t('structure.goToMore', {
				count: matching.length - SHOWN,
				n: format(matching.length - SHOWN)
			})}
		</p>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.go-to {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			width: 22rem;
			max-width: calc(100vw - 1rem);
			max-height: min(70vh, 28rem);
			padding: 0.75rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.field {
			width: 100%;
			min-width: 0;
			border-radius: var(--radius-sm);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.targets {
			overflow-y: auto;
			min-height: 0;
			margin: 0;
			padding: 0;
			list-style: none;
		}
		/* A name, how many refer to it, and where it is, on two lines. */
		.target {
			display: grid;
			grid-template-columns: 1fr auto;
			width: 100%;
			padding: 0.25rem 0.5rem;
			border-radius: var(--radius-sm);
			text-align: start;
			&:hover,
			&:focus-visible {
				background-color: var(--color-subtle);
			}
		}
		.name {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-family: var(--font-mono);
		}
		.path {
			grid-column: 1 / -1;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.top {
			color: var(--color-accent);
		}
		.hint {
			margin: 0;
			color: var(--color-muted);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.count {
			font-variant-numeric: tabular-nums;
			& :global(.icon) {
				/* In the line of text, not above it: the reset makes an svg a block. */
				display: inline-block;
				width: 0.75rem;
				height: 0.75rem;
				margin-inline-end: 0.25rem;
				vertical-align: -0.125rem;
			}
		}
		.none {
			padding: 0.25rem 0.5rem;
		}
	}
</style>
