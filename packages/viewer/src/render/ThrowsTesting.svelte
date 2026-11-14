<!-- For specs: a plugin view that throws while it renders its value, as one with a bug would. -->
<script lang="ts">
	import type { ViewProps } from '../plugins';

	let { value }: ViewProps = $props();

	const show = (v: unknown): string => {
		throw new Error(`this view always fails on ${typeof v}`);
	};
</script>

{show(value)}
