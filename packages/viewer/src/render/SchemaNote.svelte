<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		schemaAction,
		schemaNoteParts,
		type SchemaLeftOut
	} from '@arbitrary-ui/core/input/schema-note';

	/**
	 * Says that the data isn't checked against the schema it goes by, or only partly, each address a link,
	 * with the button that loads it where the host can.
	 */
	let {
		left,
		locale,
		onload
	}: {
		left: SchemaLeftOut;
		locale?: string;
		onload?: (url: string) => void;
	} = $props();

	const action = $derived(onload && schemaAction(left));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- a schema's address on the web, never an app route -->
{#each schemaNoteParts(left, { locale }) as part, i (i)}{#if part.href}<a
			href={part.href}
			target="_blank"
			rel="noreferrer"
			class="link"
		>
			{part.text}
		</a>{:else}{part.text}{/if}{/each}
{#if action}
	<button
		type="button"
		class="link"
		onclick={() => onload?.(action.url)}
	>
		{action.again ? t('schemaNote.again') : t('schemaNote.load')}
	</button>
{/if}
