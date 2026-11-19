<!--
	Shows the hints schema beside the Hints tab, drawn by the viewer as the Hints schema example draws it:
	the option under the cursor, its value's line marked; elsewhere, every option.
-->
<script lang="ts">
	import { parseHints } from '@arbitrary-ui/core/infer/hints';
	import { optionAt } from '@arbitrary-ui/core/infer/hints-edit';
	import { hintsSchema } from '@arbitrary-ui/core/infer/hints-schema';
	import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
	import readingHints from '@arbitrary-ui/examples/hints-schema.hints.json?raw';

	let {
		text,
		offset,
		format,
		theme
	}: {
		/** Holds the hints file's text. */
		text: string;
		/** Holds the cursor's offset in it; unset before the cursor first rests. */
		offset: number | undefined;
		format: FormatOptions;
		theme: string;
	} = $props();

	interface Entry {
		markdownDescription?: string;
	}

	// Made once the plugins are installed (the page's layout installs them), with their formats and views.
	const schema = hintsSchema();
	const options = schema.additionalProperties.properties as Record<
		string,
		Entry
	>;
	const hints = parseHints(readingHints).hints;

	const at = $derived(
		offset === undefined ? undefined : optionAt(text, offset)
	);
	const entry = $derived(
		at && Object.hasOwn(options, at.option) ? options[at.option] : undefined
	);

	/** Puts the value's line in the option's list of values in bold. */
	function marked(e: Entry, value: unknown): Entry {
		const line = `- \`${JSON.stringify(value)}\`:`;
		const md = e.markdownDescription;
		if (value === undefined || !md?.includes(line)) return e;
		return {
			...e,
			markdownDescription: md.replace(
				line,
				`- **\`${JSON.stringify(value)}\`**:`
			)
		};
	}

	const shown = $derived(
		entry && at
			? {
					value: marked(entry, at.value),
					hints: { ...hints, $: { heading: at.option } }
				}
			: { value: schema, hints }
	);
</script>

<aside
	class="hint-reference"
	aria-label={t('app.hintReferencePane')}
>
	<Preview
		value={shown.value}
		hints={shown.hints}
		{format}
		{theme}
		maximizable={false}
		searchOpener={!entry}
	/>
</aside>

<style>
	@layer reset, base, components;
	@layer components {
		.hint-reference {
			min-width: 0;
			min-height: 0;
			overflow: auto;
		}
		/* Padded as the hosts pad the preview, so the text keeps off the box's edges. */
		.hint-reference :global(.au-root) {
			min-height: 100%;
			padding: 0.75rem 1rem;
		}
	}
</style>
