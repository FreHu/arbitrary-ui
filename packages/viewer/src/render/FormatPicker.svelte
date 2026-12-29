<!-- Picks the format numbers and dates are written in: a popup with a search box over the list of them, each with an
     example. The settings pick the page's with it, the document's menu its file's. -->
<script lang="ts">
	import { on } from 'svelte/events';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { fold } from '@arbitrary-ui/core/infer/fold';
	import IconCheck from '~icons/lucide/check';
	import { wrapIndex } from './clamp';
	import { floating } from './floating';
	import {
		formatRows,
		isSameFormat,
		searchFormats,
		type FormatRow
	} from './format-list';
	import { composing, plainKey } from './typing';

	let {
		x,
		y,
		anchor,
		label,
		none,
		formats,
		top = [],
		current,
		onpick,
		onclose
	}: {
		x: number;
		y: number;
		/** Holds the button that opened it (see floating). */
		anchor?: HTMLElement;
		/** Says what the format is for. */
		label: string;
		/** Words the first line, which picks no format. */
		none: string;
		/** Lists the formats offered, as tags. One picked that isn't among them is listed too. */
		formats: readonly string[];
		/** Lists those of them to show first. */
		top?: readonly string[];
		/** Holds the format picked; undefined for none. */
		current: string | undefined;
		onpick: (tag: string | undefined) => void;
		onclose: () => void;
	} = $props();

	const id = $props.id();
	let query = $state('');
	let list = $state<HTMLElement>();

	const rows = $derived(
		formatRows(
			current && !formats.some((f) => isSameFormat(f, current))
				? [...formats, current]
				: formats
		)
	);
	/** Lists the lines shown; an undefined one picks no format. */
	const lines = $derived.by((): (FormatRow | undefined)[] => {
		if (query.trim()) {
			const q = fold(query.trim());
			return [
				...(fold(none).includes(q) ? [undefined] : []),
				...searchFormats(rows, query)
			];
		}
		const first = top.flatMap((tag) => rows.find((r) => r.tag === tag) ?? []);
		return [undefined, ...first, ...rows.filter((r) => !first.includes(r))];
	});
	/** Finds the first line under those shown first, drawn apart from them; none while searching. */
	const parted = $derived(query.trim() ? -1 : 1 + top.length);
	const isCurrent = (line: FormatRow | undefined) =>
		isSameFormat(line?.tag, current);

	/** Holds the line the keys are on: the current one as it opens, the best match while searching. */
	let active = $derived(query.trim() ? 0 : lines.findIndex(isCurrent));

	let opened = false;
	$effect(() => {
		void lines;
		list
			?.querySelector(`#${CSS.escape(`${id}-${active}`)}`)
			?.scrollIntoView({ block: opened ? 'nearest' : 'center' });
		opened = true;
	});

	function pick(line: FormatRow | undefined) {
		if (!isCurrent(line)) onpick(line?.tag);
		onclose();
	}

	/**
	 * Moves through the list and picks from it. Listens on the popup itself, not at the page's root as an
	 * `onkeydown` does: its keys mustn't reach a popup it opened from, which Esc would close with it.
	 */
	function onkeydown(e: KeyboardEvent) {
		e.stopPropagation();
		if (composing(e)) return;
		if (e.key === 'Tab') {
			e.preventDefault();
			onclose();
		} else if (e.key === 'Enter') {
			e.preventDefault();
			if (lines.length) pick(lines[active]);
		} else if (plainKey(e) && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
			e.preventDefault();
			if (lines.length)
				active = wrapIndex(
					active + (e.key === 'ArrowDown' ? 1 : -1),
					lines.length
				);
		}
	}
</script>

<div
	role="dialog"
	aria-label={label}
	tabindex="-1"
	class="au-format-picker popup popup-form picker"
	{@attach (node) => on(node, 'keydown', onkeydown)}
	{@attach floating(() => ({ x, y, anchor, onclose, focus: 'input' }))}
>
	<input
		class="form-control popup-field"
		type="search"
		role="combobox"
		spellcheck="false"
		autocomplete="off"
		placeholder={t('settings.formatSearch')}
		aria-label={t('settings.formatSearch')}
		aria-expanded="true"
		aria-controls="{id}-list"
		aria-activedescendant={lines.length ? `${id}-${active}` : undefined}
		bind:value={query}
	/>
	<!-- Picks without taking the keyboard from the search. -->
	<ul
		bind:this={list}
		id="{id}-list"
		class="formats"
		role="listbox"
		aria-label={label}
		onpointerdown={(e) => e.preventDefault()}
	>
		{#each lines as line, i (line?.tag ?? '')}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<li
				id="{id}-{i}"
				role="option"
				aria-selected={i === active}
				class={['format', { current: isCurrent(line), parted: i === parted }]}
				data-tag={line?.tag}
				onclick={() => pick(line)}
			>
				<span class="name">
					{line?.name ?? none}
					{#if line?.country}<span class="muted">{line.country}</span>{/if}
				</span>
				{#if line}
					<span class="muted example">
						<bdi>{line.number}</bdi> · <bdi>{line.day}</bdi>
					</span>
				{/if}
				<span class="check">
					{#if isCurrent(line)}<IconCheck
							role="img"
							aria-label={t('settings.formatCurrent')}
						/>{/if}
				</span>
			</li>
		{/each}
	</ul>
	{#if !lines.length}
		<p
			class="muted nothing"
			role="status"
		>
			{t('settings.formatNone')}
		</p>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.picker {
			width: 24rem;
			padding: 0.5rem;
		}
		/* As tall whatever it lists, so the popup stays where it is while a search narrows it. */
		.formats {
			flex: 0 1 20rem;
			min-height: 0;
			overflow-y: auto;
			margin: 0;
			padding: 0;
			list-style: none;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		/* The name and the example on one line, or one under the other where it is too narrow for both. */
		.format {
			position: relative;
			display: flex;
			flex-wrap: wrap;
			justify-content: space-between;
			gap: 0 0.75rem;
			padding: 0.375rem 1.75rem 0.375rem 0.5rem;
			border-radius: var(--radius-md);
			cursor: pointer;
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
				}
			}
			&[aria-selected='true'] {
				background-color: var(--color-accent-soft);
			}
			&.current .name {
				color: var(--color-accent);
				font-weight: var(--weight-medium);
			}
			&.parted {
				margin-top: 0.5625rem;
				&::before {
					content: '';
					position: absolute;
					inset: -0.3125rem 0 auto;
					border-top: 1px solid var(--color-line);
				}
			}
		}
		.muted {
			color: var(--color-muted);
			font-weight: 400;
		}
		.example {
			font-variant-numeric: tabular-nums;
			white-space: nowrap;
		}
		.check {
			position: absolute;
			inset-block: 0;
			inset-inline-end: 0.5rem;
			display: flex;
			align-items: center;
			color: var(--color-accent);
			& :global(svg) {
				width: 0.875rem;
				height: 0.875rem;
			}
		}
		/* Over the empty list, which keeps its height. */
		.nothing {
			position: absolute;
			top: 3.25rem;
			margin: 0;
			padding: 0.375rem 0.5rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
	}
</style>
