<script lang="ts">
	// A link that writes to the person selling licenses: the one place the address is.
	import type { Snippet } from 'svelte';

	let {
		class: className = '',
		children
	}: { class?: string; children: Snippet } = $props();

	const CONTACT =
		'mailto:frederik.hudak@gmail.com?subject=Arbitrary%20UI%20license';
</script>

<a
	href={CONTACT}
	class={className}
>
	{@render children()}
</a>
