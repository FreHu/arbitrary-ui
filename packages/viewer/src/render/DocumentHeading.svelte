<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { ViewChoices } from '../document/view-choices.svelte';
	import { inBackground } from './in-background';
	import RenameField from './table/RenameField.svelte';
	import type { FieldClose } from './table/row-commands';
	import { tooltip } from './tooltip.svelte.ts';

	/**
	 * Shows the document's heading (the `heading` option), which a click or F2 turns into a field. A
	 * document without one shows nothing until the View menu opens the field (ViewChoices.editHeading).
	 */
	let {
		heading,
		written,
		choices,
		editable
	}: {
		/** Holds the heading as shown, the reader's choice over the file's; empty for none. */
		heading: string;
		/** Holds the heading the file sets. */
		written: string | undefined;
		choices: ViewChoices;
		/** Lets the reader change it, where the host keeps what they change in the view. */
		editable: boolean;
	} = $props();

	let editing = $state(false);
	let button = $state<HTMLButtonElement>();

	$effect(() => {
		const to = choices;
		if (!editable) return;
		return untrack(() => to.offerHeadingField(() => (editing = true)));
	});

	/** Keeps what was typed; an empty one takes the heading away, also one the file sets. */
	const save = (text: string) => {
		choices.set(
			[],
			'heading',
			text || (written === undefined ? undefined : null)
		);
		return Promise.resolve(undefined);
	};

	/** Closes the field; after Enter or Esc, the keyboard goes back to the heading. */
	async function close(how: FieldClose) {
		editing = false;
		if (how === 'away') return;
		await tick();
		button?.focus();
	}
</script>

{#if editing}
	<div class="au-heading">
		<RenameField
			edit={{
				column: 'heading',
				value: heading,
				label: t('document.headingLabel'),
				save
			}}
			ondone={(how) => inBackground(close(how))}
		/>
	</div>
{:else if heading}
	<h1 class="au-heading">
		{#if editable}
			<button
				bind:this={button}
				class="edit"
				onclick={() => (editing = true)}
				onkeydown={(e) => {
					if (e.key !== 'F2') return;
					e.preventDefault();
					editing = true;
				}}
				{@attach tooltip(() => t('document.headingEdit'))}
			>
				{heading}
			</button>
		{:else}{heading}{/if}
	</h1>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		/* The field's text stays where the heading's was: its padding and border reach outside. */
		.au-heading :global(.rename > .field) {
			margin: calc(-0.125rem - 1px) calc(-0.375rem - 1px);
			width: calc(100% + 0.75rem + 2px);
			letter-spacing: inherit;
		}
		/* The heading's own text, in its place: only the pointer and the tint say it can be changed. */
		.edit {
			max-width: 100%;
			border-radius: var(--radius-md);
			letter-spacing: inherit;
			text-align: start;
			text-wrap: inherit;
			overflow-wrap: anywhere;
			cursor: text;
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
				}
			}
		}
	}
</style>
