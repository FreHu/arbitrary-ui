<script lang="ts">
	// Draws the landing page's opening image: a small file, seen as a house, whose inside reaches
	// wider than its own walls, with the first flight of stairs going down into the descent.
	let { class: className = '' }: { class?: string } = $props();

	/** Draws the stairs from the door down and to the left, as step lines. */
	const stairs = (() => {
		let x = 318;
		let y = 300;
		let d = `M${x} ${y}`;
		for (let i = 0; i < 12; i++) {
			y += 11;
			d += `V${y}`;
			x -= 15;
			d += `H${x}`;
		}
		return d;
	})();
</script>

<svg
	class="house {className}"
	viewBox="0 0 640 460"
	aria-hidden="true"
>
	<g class="lines">
		<!-- The file, small, from outside. -->
		<path d="M250 70h120l40 40v190H250z" />
		<path d="M370 70v40h40" />
		<path d="M272 130h116M272 154h116M272 178h116M272 202h80" />
		<path d="M300 300v-54h38v54" />
		<!-- Inside: wider than the file, with a floor the stairs go on through. -->
		<path d="M250 300H40v140h80M190 440h410V300H410" />
		<path d={stairs} />
		<path
			class="beyond"
			d="M138 440v18M154 444v14M170 448v10"
		/>
	</g>
	<text
		x="272"
		y="98"
	>
		facts.csv
	</text>
</svg>

<style>
	@layer reset, base, components;
	@layer components {
		.house {
			display: block;
			width: 100%;
			height: auto;
		}
		.lines {
			fill: none;
			stroke: var(--house-ink);
			stroke-width: 2;
			stroke-linecap: round;
			stroke-linejoin: round;
		}
		.beyond {
			stroke-dasharray: 3 6;
		}
		text {
			font-family: var(--font-sans);
			font-size: 15px;
			fill: var(--house-ink);
		}
	}
</style>
