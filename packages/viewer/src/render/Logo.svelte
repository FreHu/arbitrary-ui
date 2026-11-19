<script lang="ts">
	// Draws the product's mark: JSON braces around table rows. The same drawing as the web app's icon.svg.
	let { class: className = '' }: { class?: string } = $props();
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	viewBox="0 0 512 512"
	class={className}
	aria-hidden="true"
>
	<rect
		width="512"
		height="512"
		rx="96"
		fill="#18181b"
	/>
	<g
		fill="none"
		stroke="#38bdf8"
		stroke-width="28"
		stroke-linecap="round"
		stroke-linejoin="round"
	>
		<path
			d="M168 136h-16c-22 0-32 12-32 34v52c0 18-10 30-28 34 18 4 28 16 28 34v52c0 22 10 34 32 34h16"
		/>
		<path
			d="M344 136h16c22 0 32 12 32 34v52c0 18 10 30 28 34-18 4-28 16-28 34v52c0 22-10 34-32 34h-16"
		/>
	</g>
	<g fill="#e4e4e7">
		<rect
			x="186"
			y="186"
			width="140"
			height="28"
			rx="14"
		/>
		<rect
			x="186"
			y="242"
			width="140"
			height="28"
			rx="14"
			opacity="0.75"
		/>
		<rect
			x="186"
			y="298"
			width="140"
			height="28"
			rx="14"
			opacity="0.5"
		/>
	</g>
</svg>
