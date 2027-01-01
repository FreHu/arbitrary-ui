<script lang="ts">
	/**
	 * Shows the handle on a box's edge that a row's line leaves from: it opens what the row holds (+), or puts it away (−).
	 * The signs are drawn, not written: a font sets them off the middle.
	 */
	let {
		x,
		y,
		closed,
		label,
		place,
		onclick
	}: {
		/** Sets its middle, in the drawing. */
		x: number;
		y: number;
		closed: boolean;
		/** Names it for a screen reader; unset, the row has a button that does the same. */
		label?: string;
		/** Names the row's place, for a menu opened on it (`data-place`). */
		place?: string;
		onclick: () => void;
	} = $props();
</script>

<button
	class={['handle', { closed }]}
	tabindex="-1"
	aria-hidden={label === undefined ? true : undefined}
	aria-label={label}
	aria-expanded={label === undefined ? undefined : !closed}
	data-place={place}
	style:left="{x}px"
	style:top="{y}px"
	{onclick}
>
	<svg
		viewBox="0 0 8 8"
		aria-hidden="true"
	>
		<path d={closed ? 'M0.5 4H7.5M4 0.5V7.5' : 'M0.5 4H7.5'} />
	</svg>
</button>

<style>
	@layer reset, base, components;
	@layer components {
		.handle {
			position: absolute;
			display: grid;
			place-items: center;
			width: 16px;
			height: 16px;
			translate: -50% -50%;
			padding: 0;
			border: 1px solid var(--color-line-strong);
			border-radius: 9999px;
			background-color: var(--color-surface);
			color: var(--color-ink-soft);
			cursor: pointer;
			&.closed {
				border-color: var(--color-accent-solid);
				color: var(--color-key);
			}
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-subtle);
				}
			}
			/* A finger's room around it. */
			&::after {
				content: '';
				position: absolute;
				inset: -0.375rem;
			}
		}
		svg {
			width: 8px;
			height: 8px;
			fill: none;
			stroke: currentColor;
			stroke-width: 1.25;
		}
	}
</style>
