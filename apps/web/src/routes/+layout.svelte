<script lang="ts">
	import '@arbitrary-ui/shipped/layout.css';
	import './site.css';
	import './app/sidebar.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

{@render children()}
