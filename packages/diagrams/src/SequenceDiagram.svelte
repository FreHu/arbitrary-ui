<script lang="ts">
	import type { Described } from './source-lines';
	import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
	import Diagram from './Diagram.svelte';
	import { t } from './i18n/index';
	import { measurer } from '@arbitrary-ui/viewer/render/diagram/measure';
	import type { Head, Sequence } from './sequence';
	import {
		placeSequence,
		type PlacedFrame,
		type PlacedMessage,
		type PlacedParticipant
	} from './sequence-layout';
	import TextLines from '@arbitrary-ui/viewer/render/diagram/TextLines.svelte';

	/**
	 * Draws a sequence diagram in the viewer's colors: a lifeline per participant, messages going
	 * down between them, blocks framed around what they hold. Right-click to number the messages,
	 * leave out the participants at the bottom, show its code or take it along as SVG.
	 */
	let {
		diagram,
		described
	}: {
		diagram: Sequence;
		/** Holds what the code says for screen readers (`accTitle`, `accDescr`). */
		described?: Described;
	} = $props();

	const uid = $props.id();
	let svg = $state<SVGSVGElement>();
	let numbered = $state<boolean>();
	let mirrored = $state(true);

	const placed = $derived(
		svg
			&& placeSequence(
				{ ...diagram, numbered: numbered ?? diagram.numbered },
				measurer(svg)
			)
	);
	/** Holds its height: down to the participants drawn again at the bottom, or just past the last row. */
	const height = $derived.by(() => {
		if (!placed) return 0;
		return mirrored ? placed.height : placed.bottom + 10;
	});

	const items = (): MenuItem[] => [
		{
			label: t('diagrams.numbered'),
			checked: numbered ?? diagram.numbered,
			keepOpen: true,
			onclick: () => (numbered = !(numbered ?? diagram.numbered))
		},
		{
			label: t('diagrams.mirrored'),
			checked: mirrored,
			keepOpen: true,
			onclick: () => (mirrored = !mirrored)
		}
	];

	const MARKER: Record<Head, string | undefined> = {
		none: undefined,
		arrow: 'arrow',
		open: 'open',
		cross: 'cross'
	};
	const marker = (head: Head, side: 'start' | 'end') =>
		MARKER[head] && `url(#${uid}-${MARKER[head]}-${side})`;

	/** Returns a message's line: straight across, or out to the right and back for one to itself. */
	function path(m: PlacedMessage): string {
		if (!m.self) return `M${m.x1},${m.y} H${m.x2}`;
		return `M${m.x1},${m.y} H${m.x1 + 30} V${m.y + 20} H${m.x2}`;
	}

	/** Finds where a message's label sits: above its line, or above and right of a loop. */
	function labelAt(m: PlacedMessage): [number, number] {
		const y = m.y - m.text.height / 2 - 4;
		return m.self ? [m.x1 + 8 + m.text.width / 2, y] : [(m.x1 + m.x2) / 2, y];
	}

	/** Orders outer frames first, so one inside another is drawn over it. */
	const frames = $derived(
		placed ? [...placed.frames].sort((a, b) => a.y - b.y) : []
	);

	/** Returns a block's kind for its corner tab: `loop`, `alt`… (a `rect` is a tint, with none). */
	const tab = (f: PlacedFrame) => (f.kind === 'rect' ? '' : f.kind);
</script>

{#snippet head(p: PlacedParticipant, y: number)}
	<g
		class="participant"
		transform="translate({p.x},{y + p.height / 2})"
	>
		{#if p.kind === 'actor'}
			<!-- Draws a figure above the name, as Mermaid draws an actor. -->
			<g
				class="actor"
				transform="translate(0,{-p.height / 2 + 4})"
			>
				<circle
					cy="6"
					r="6"
				/>
				<path d="M0,12 V24 M-9,16 H9 M0,24 L-8,32 M0,24 L8,32" />
			</g>
			<g transform="translate(0,{17})">
				<TextLines lines={p.text.lines} />
			</g>
		{:else}
			<rect
				class="box"
				x={-p.width / 2}
				y={-p.height / 2}
				width={p.width}
				height={p.height}
				rx="3"
			/>
			<TextLines lines={p.text.lines} />
		{/if}
	</g>
{/snippet}

<Diagram
	bind:svg
	{uid}
	{described}
	label={t('diagrams.sequence', {
		count: diagram.participants.length,
		n: String(diagram.participants.length)
	})}
	width={placed?.width ?? 0}
	{height}
	file="sequence.svg"
	{items}
>
	{#if placed}
		{#each frames as f, i (i)}
			<g class="block {f.kind}">
				<rect
					class={f.kind === 'rect' ? 'tint' : 'outline'}
					x={f.x}
					y={f.y}
					width={f.width}
					height={f.height}
					rx="4"
				/>
				{#if tab(f)}
					<path
						class="tab"
						d="M{f.x},{f.y} h{tab(f).length * 7 + 16} v12 l-6,8 H{f.x} Z"
					/>
					<text
						class="tab-text"
						x={f.x + 6}
						y={f.y + 10}
					>
						{tab(f)}
					</text>
					{#if f.label.lines.join('')}
						<g transform="translate({f.x + f.width / 2},{f.y + 12})">
							<TextLines
								class="label"
								lines={[`[${f.label.lines.join(' ')}]`]}
							/>
						</g>
					{/if}
				{/if}
				{#each f.parts as part, k (k)}
					<line
						class="divider"
						x1={f.x}
						x2={f.x + f.width}
						y1={part.y}
						y2={part.y}
					/>
					{#if part.label.lines.join('')}
						<g
							transform="translate({f.x + f.width / 2},{part.y
								+ part.label.height / 2
								+ 4})"
						>
							<TextLines
								class="label"
								lines={[`[${part.label.lines.join(' ')}]`]}
							/>
						</g>
					{/if}
				{/each}
			</g>
		{/each}
		{#each placed.participants as p (p.id)}
			<line
				class="lifeline"
				x1={p.x}
				x2={p.x}
				y1={placed.top + p.height}
				y2={mirrored ? placed.bottom : placed.bottom - 6}
			/>
		{/each}
		{#each placed.activations as a, i (i)}
			<rect
				class="box activation"
				x={a.x}
				y={a.y}
				width="10"
				height={a.height}
			/>
		{/each}
		{#each placed.notes as note, i (i)}
			<rect
				class="note"
				x={note.x}
				y={note.y}
				width={note.width}
				height={note.height}
				rx="2"
			/>
			<g
				transform="translate({note.x + note.width / 2},{note.y
					+ note.height / 2})"
			>
				<TextLines lines={note.text.lines} />
			</g>
		{/each}
		{#each placed.messages as m, i (i)}
			{const [lx, ly] = $derived(labelAt(m))}
			<g class="message">
				<path
					class="line {m.line}"
					d={path(m)}
					marker-end={marker(m.head, 'end')}
					marker-start={m.both ? marker(m.head, 'start') : undefined}
				/>
				<g transform="translate({lx},{ly})">
					<TextLines
						class="label"
						lines={m.text.lines}
					/>
				</g>
				{#if m.n !== undefined}
					<circle
						class="number"
						cx={m.x1}
						cy={m.y}
						r="8"
					/>
					<text
						class="number-text"
						x={m.x1}
						y={m.y}
					>
						{m.n}
					</text>
				{/if}
			</g>
		{/each}
		{#each placed.participants as p (p.id)}
			{@render head(p, placed.top)}
			{#if mirrored}
				{@render head(p, placed.bottom)}
			{/if}
		{/each}
	{/if}
</Diagram>

<style>
	@layer reset, base, components;
	@layer components {
		.outline {
			fill: none;
			stroke: var(--color-line-strong);
		}
		.tint {
			fill: var(--color-subtle);
			stroke: none;
		}
		.tab {
			fill: var(--color-tint);
			stroke: var(--color-line-strong);
		}
		.tab-text {
			fill: var(--color-ink-soft);
			font-size: var(--text-xs);
			font-weight: 600;
			text-anchor: start;
		}
		.divider {
			stroke: var(--color-line-strong);
			stroke-dasharray: 4 4;
		}
		.lifeline {
			stroke: var(--color-line);
		}
		.activation {
			fill: var(--color-tint);
		}
		.actor :is(circle, path) {
			fill: none;
			stroke: var(--color-ink-soft);
			stroke-width: 1.5;
		}
		.number {
			fill: var(--color-accent-solid);
		}
		.number-text {
			fill: var(--color-on-accent);
			font-size: 10px;
			font-weight: 600;
		}
	}
</style>
