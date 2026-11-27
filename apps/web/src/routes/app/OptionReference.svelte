<!--
	Shows the options schema beside the aui file's editor, drawn by the viewer as the Aui file schema example draws it:
	the option under the cursor, its value's line marked; elsewhere, every option.
-->
<script lang="ts">
	import { parseAui } from '@arbitrary-ui/core/infer/aui';
	import { optionAt } from '@arbitrary-ui/core/infer/aui-edit';
	import { auiSchema } from '@arbitrary-ui/core/infer/aui-schema';
	import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
	import readingOptions from '@arbitrary-ui/examples/aui-schema.aui.json?raw';

	let {
		text,
		offset,
		format,
		theme
	}: {
		/** Holds the aui file's text. */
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
	const schema = auiSchema();
	const options = schema.additionalProperties.properties as Record<
		string,
		Entry
	>;
	const auiOptions = parseAui(readingOptions).auiOptions;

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
					auiOptions: { ...auiOptions, $: { heading: at.option } }
				}
			: { value: schema, auiOptions }
	);
</script>

<aside
	class="option-reference"
	aria-label={t('app.optionReferencePane')}
>
	<Preview
		value={shown.value}
		auiOptions={shown.auiOptions}
		{format}
		{theme}
		maximizable={false}
		searchOpener={!entry}
	/>
</aside>

<style>
	@layer reset, base, components;
	@layer components {
		.option-reference {
			min-width: 0;
			min-height: 0;
			overflow: auto;
		}
		/* Padded as the hosts pad the preview, so the text keeps off the box's edges. */
		.option-reference :global(.au-root) {
			min-height: 100%;
			padding: 0.75rem 1rem;
		}
	}
</style>
