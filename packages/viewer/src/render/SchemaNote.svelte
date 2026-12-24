<script lang="ts">
	/* eslint-disable svelte/no-navigation-without-resolve -- a schema's address on the web, never an app route */
	import {
		schemaNoteParts,
		type SchemaLeftOut
	} from '@arbitrary-ui/core/input/schema-note';

	/** Says that the data isn't checked against the schema it goes by, or only partly, each address a link. */
	let { left }: { left: SchemaLeftOut } = $props();
</script>

{#each schemaNoteParts(left) as part, i (i)}{#if part.href}<a
			href={part.href}
			target="_blank"
			rel="noreferrer"
		>
			{part.text}
		</a>{:else}{part.text}{/if}{/each}
