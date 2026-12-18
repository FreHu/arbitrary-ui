<script lang="ts">
	import type { PlacedCluster } from './layout';

	/** Draws a frame around boxes that belong together (a subgraph, a namespace), its title at the top. */
	let { cluster: c }: { cluster: PlacedCluster } = $props();
</script>

<g class="cluster">
	<rect
		class="frame"
		x={c.x}
		y={c.y}
		width={c.width}
		height={c.height}
		rx="6"
	/>
	<text
		class="frame-title"
		x={c.x + c.width / 2}
		y={c.y + 16}
	>
		{c.title}
	</text>
</g>
