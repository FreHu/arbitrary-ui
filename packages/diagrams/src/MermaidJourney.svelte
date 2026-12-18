<script lang="ts">
	import type { Described } from './source-lines';
	import Diagram from './Diagram.svelte';
	import { t } from './i18n/index';
	import { measurer } from '@arbitrary-ui/viewer/render/diagram/measure';
	import TextLines from '@arbitrary-ui/viewer/render/diagram/TextLines.svelte';
	import {
		seriesVar,
		tailStart
	} from '@arbitrary-ui/viewer/render/charts/palette';
	import '@arbitrary-ui/viewer/render/palette.css';
	import type { Journey } from './journey';
	import { FACE, placeJourney, type Mood } from './journey-layout';

	/**
	 * Draws a user journey in the viewer's colors: its tasks left to right under their sections, a
	 * face under each at a height by its score (5 at the top), and a dot on each task per actor in it,
	 * colored as the actors' legend. Right-click to show its code or take it along as SVG.
	 */
	let {
		journey,
		described
	}: {
		journey: Journey;
		/** Holds what the code says for screen readers (`accTitle`, `accDescr`). */
		described?: Described;
	} = $props();

	const uid = $props.id();
	let svg = $state<SVGSVGElement>();

	const placed = $derived(svg && placeJourney(journey, measurer(svg, 140)));
	const count = $derived(
		journey.sections.reduce((n, s) => n + s.tasks.length, 0)
	);
	const tail = $derived(tailStart(journey.actors.length));
	const color = (slot: number) => `var(${seriesVar(slot, tail)})`;

	/** Returns a face's mouth: a smile, a straight line or a frown. */
	const MOUTH: Record<Mood, string> = {
		good: 'M-5,2.5 Q0,8 5,2.5',
		neutral: 'M-5,4.5 H5',
		bad: 'M-5,6.5 Q0,1 5,6.5'
	};
</script>

<Diagram
	bind:svg
	{uid}
	{described}
	label={t('diagrams.journey', { count, n: String(count) })}
	width={placed?.width ?? 0}
	height={placed?.height ?? 0}
	file="journey.svg"
>
	{#if placed}
		{#if placed.title}
			<g
				class="title"
				transform="translate({placed.title.x},{placed.title.y})"
			>
				<TextLines lines={placed.title.text.lines} />
			</g>
		{/if}
		{#each placed.levels as level (level.score)}
			<line
				class="level"
				x1={placed.scoreX[0]}
				x2={placed.scoreX[1]}
				y1={level.y}
				y2={level.y}
			/>
		{/each}
		{#each placed.sections as s, i (i)}
			<g class="section">
				<rect
					class="frame"
					x={s.x}
					y={s.y}
					width={s.width}
					height={s.height}
					rx="4"
				/>
				<g transform="translate({s.x + s.width / 2},{s.y + s.height / 2})">
					<TextLines lines={s.text.lines} />
				</g>
			</g>
		{/each}
		{#each placed.tasks as task, i (i)}
			<g class="task">
				<line
					class="stem"
					x1={task.face.x}
					x2={task.face.x}
					y1={task.y + task.height}
					y2={task.face.y - FACE}
				/>
				<rect
					class="box"
					x={task.x}
					y={task.y}
					width={task.width}
					height={task.height}
					rx="4"
				/>
				{#each task.dots as dot (dot.name)}
					<circle
						class="actor"
						cx={dot.x}
						cy={dot.y}
						r="5"
						style:fill={color(dot.slot)}
					/>
				{/each}
				<g transform="translate({task.x + task.width / 2},{task.textY})">
					<TextLines lines={task.text.lines} />
				</g>
				<g
					class="face {task.face.mood}"
					transform="translate({task.face.x},{task.face.y})"
				>
					<circle r={FACE} />
					<circle
						class="eye"
						cx="-4"
						cy="-3"
						r="1.4"
					/>
					<circle
						class="eye"
						cx="4"
						cy="-3"
						r="1.4"
					/>
					<path
						class="mouth"
						d={MOUTH[task.face.mood]}
					/>
				</g>
			</g>
		{/each}
		{#each placed.legend as a (a.name)}
			<g
				class="legend"
				transform="translate({a.x},{a.y})"
			>
				<circle
					class="actor"
					cx="5"
					r="5"
					style:fill={color(a.slot)}
				/>
				<text x="18">{a.text.lines.join(' ')}</text>
			</g>
		{/each}
	{/if}
</Diagram>

<style>
	@layer reset, base, components;
	@layer components {
		.title {
			font-weight: 600;
		}
		.level {
			stroke: var(--color-line-faint);
		}
		.stem {
			stroke: var(--color-line);
			stroke-dasharray: 3 3;
		}
		.actor {
			stroke: var(--color-surface);
			stroke-width: 1;
		}
		.legend text {
			text-anchor: start;
		}
		/* Colors a face by its mood; the mouth says it too, for whoever can't tell the colors apart. */
		.face.good {
			--mood: var(--color-good);
			--mood-tint: var(--color-good-tint);
		}
		.face.neutral {
			--mood: var(--color-muted);
			--mood-tint: var(--color-subtle);
		}
		.face.bad {
			--mood: var(--color-bad);
			--mood-tint: var(--color-bad-tint);
		}
		.face > circle:first-child {
			fill: var(--mood-tint);
			stroke: var(--mood);
			stroke-width: 1.5;
		}
		.eye {
			fill: var(--mood);
		}
		.mouth {
			fill: none;
			stroke: var(--mood);
			stroke-width: 1.5;
			stroke-linecap: round;
		}
	}
</style>
