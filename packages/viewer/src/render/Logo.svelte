<script lang="ts">
	// Draws the product's mark: a faceted A with its midline as i under a U sleeve. The same drawing as the web app's icon.svg.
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
		rx="108"
		fill="#0f172a"
	/>
	<path
		d="M110 278 C110 152 170 88 256 88 C342 88 402 152 402 278 L368 262 L256 144 L144 262 Z"
		fill="#2dd4bf"
	/>
	<path
		d="M256 176 L256 248 L224 308 H178 Z"
		fill="#f8fafc"
	/>
	<path
		d="M160 366 H206 L186 412 H138 Z"
		fill="#f8fafc"
	/>
	<path
		d="M256 176 L374 412 H322 L256 248 Z"
		fill="#94a3b8"
	/>
	<circle
		cx="176"
		cy="337"
		r="20"
		fill="#fb7185"
	/>
	<rect
		x="212"
		y="323"
		width="114"
		height="28"
		rx="14"
		fill="#fb7185"
	/>
</svg>
