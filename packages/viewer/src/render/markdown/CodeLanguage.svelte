<script lang="ts">
	// Shows a code block's language over its top corner, in the field a markdown block opens in
	// (live-markdown.ts): a quiet name to type over, with a list of the languages the page colors,
	// narrowed by what is typed. Enter or a click picks; leaving it keeps what is typed; Esc puts back
	// the name it had. The arrows walk the list.
	import { untrack } from 'svelte';
	import Listbox from '../Listbox.svelte';

	let {
		lang,
		label,
		languages,
		onwrite,
		ondone
	}: {
		lang: string;
		/** Names the field for a screen reader, and stands in for an empty one. */
		label: string;
		languages: readonly string[];
		/** Writes the language over the fence's. */
		onwrite: (to: string) => void;
		/** Hands the keyboard back to the code. */
		ondone: () => void;
	} = $props();

	const id = $props.id();
	let text = $state(untrack(() => lang));
	let open = $state(false);
	let active = $state(0);
	let input = $state<HTMLInputElement>();

	/** Lists the languages that start with what is typed, then those that hold it; all while it is the name it had. */
	const shown = $derived.by(() => {
		const q = text.trim().toLowerCase();
		if (!q || q === lang) return languages;
		return [
			...languages.filter((l) => l.startsWith(q)),
			...languages.filter((l) => !l.startsWith(q) && l.includes(q))
		];
	});

	function openList() {
		active = Math.max(0, shown.indexOf(text.trim()));
		open = true;
	}

	function write(to: string) {
		text = to;
		open = false;
		if (to.trim() !== lang) onwrite(to.trim());
	}

	function onkeydown(e: KeyboardEvent) {
		// Its keys are its own, not the code's.
		e.stopPropagation();
		const n = shown.length;
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			if (!open) return openList();
			if (n) active = (active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
		} else if (e.key === 'Enter') {
			e.preventDefault();
			write(open && shown[active] ? shown[active] : text);
			ondone();
		} else if (e.key === 'Escape') {
			e.preventDefault();
			if (open) open = false;
			else {
				text = lang;
				ondone();
			}
		}
	}
</script>

<input
	bind:this={input}
	bind:value={text}
	class="language"
	spellcheck="false"
	placeholder={label}
	role="combobox"
	aria-label={label}
	aria-expanded={open}
	aria-controls="{id}-list"
	aria-activedescendant={open && shown.length ? `${id}-${active}` : undefined}
	onfocus={openList}
	oninput={() => {
		active = 0;
		open = true;
	}}
	{onkeydown}
	onblur={() => {
		if (open || text.trim() !== lang) write(text);
	}}
/>
{#if open && shown.length}
	<div class="names">
		<Listbox
			{id}
			field={input}
			{label}
			options={shown.map((l) => ({ text: l, current: l === lang }))}
			{active}
			end
			onpick={(i) => {
				write(shown[i]);
				ondone();
			}}
		/>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		/* Over the code's top corner, as wide as the name: quiet until pointed at or typed in. */
		.language {
			position: absolute;
			top: 0;
			inset-inline-end: 0.5rem;
			z-index: 1;
			field-sizing: content;
			min-width: 2ch;
			padding: 0 0.25rem;
			border: 1px solid transparent;
			border-radius: var(--radius-sm);
			background: var(--color-tint);
			color: var(--color-muted);
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			&:hover,
			&:focus {
				border-color: var(--color-line);
				background: var(--color-canvas);
				color: var(--color-ink);
				outline: none;
			}
			/* A block without a language says where one goes only while the field is pointed at. */
			&:placeholder-shown:not(:focus) {
				opacity: 0;
				:global(.cm-content:hover) & {
					opacity: 1;
				}
			}
		}
		/* The names in the code's font. */
		.names {
			display: contents;
			font-family: var(--font-mono);
		}
	}
</style>
