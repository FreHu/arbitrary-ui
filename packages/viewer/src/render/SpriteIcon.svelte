<script lang="ts">
	import type { SpriteName } from './sprite';

	/** Draws an icon from the page's IconSprite: sized and coloured by `class`, like an icon component. */
	let { name, class: className }: { name: SpriteName; class?: string } =
		$props();
</script>

<svg
	class={className}
	aria-hidden="true"
>
	<use href="#au-icon-{name}" />
</svg>
