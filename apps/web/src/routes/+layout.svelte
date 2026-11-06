<script lang="ts">
	import '@arbitrary-ui/viewer/render/layout.css';
	import favicon from '../assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link
		rel="icon"
		href={favicon}
	/>
</svelte:head>

{@render children()}
