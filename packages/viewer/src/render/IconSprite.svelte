<script lang="ts">
	import { SPRITE } from './sprite';
</script>

<!-- Holds the symbols SpriteIcon draws; out of the layout, still there for <use> to reach. -->
<svg
	class="au-sprite"
	aria-hidden="true"
	style="position: absolute; width: 0; height: 0; overflow: hidden"
>
	{#each Object.entries(SPRITE) as [name, Icon] (name)}
		<symbol
			id="au-icon-{name}"
			viewBox="0 0 24 24"
		>
			<Icon
				width="24"
				height="24"
			/>
		</symbol>
	{/each}
</svg>
