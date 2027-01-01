<!-- A question that waits for an answer: the safe answer first, which Escape gives too, and focused unless
     the question holds a field. Closed, it gives the focus back to what had it. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { activeElement } from './active-element';
	import { composing } from './typing';

	let {
		title,
		body,
		details,
		no,
		yes,
		children,
		class: dialogClass,
		onanswer
	}: {
		title: string;
		body?: string;
		/** Draws more of what the question says, under `body`. */
		details?: Snippet;
		/** Words the safe answer's button. */
		no: string;
		/** Draws the other answers' buttons, the main one calling what it is given; none where filling in the field answers. */
		yes?: Snippet<[answer: () => void]>;
		/** Draws what the question asks to fill in, which takes the focus itself. */
		children?: Snippet;
		/** Names the dialog for a question's own styles. */
		class?: string;
		onanswer: (yes: boolean) => void;
	} = $props();

	const heading = $props.id();

	/** Keeps Enter held down, as from the button that asked, from pressing one here: each answer is a press of its own. */
	function heldEnter(e: KeyboardEvent) {
		if (composing(e) || !e.repeat || e.key !== 'Enter') return;
		if ((e.target as Element).closest('button, [role=tree]'))
			e.preventDefault();
	}

	/** Puts the dialog in the top layer, above everything, until it goes. */
	function modal(node: HTMLDialogElement) {
		const before = activeElement();
		node.showModal();
		return () => {
			// Taken off the page rather than closed, a dialog leaves the focus nowhere.
			if (before?.isConnected) before.focus();
		};
	}
</script>

<dialog
	{@attach modal}
	onkeydowncapture={heldEnter}
	class={['modal question', dialogClass]}
	aria-labelledby={heading}
	onclose={() => onanswer(false)}
>
	<h2
		id={heading}
		class="question-title"
	>
		{title}
	</h2>
	{#if body}<p class="question-body">{body}</p>{/if}
	{@render details?.()}
	{@render children?.()}
	<div class="answers">
		<!-- svelte-ignore a11y_autofocus -->
		<button
			class="secondary-button"
			autofocus={!children}
			onclick={() => onanswer(false)}
		>
			{no}
		</button>
		{@render yes?.(() => onanswer(true))}
	</div>
</dialog>

<style>
	@layer reset, base, components;
	@layer components {
		/* What the question asks to fill in. */
		.question :global(.form-control) {
			width: 100%;
			/* Safari on a phone zooms the page into a field with smaller text. */
			@media (pointer: coarse) {
				font-size: 1rem;
			}
		}
		.answers {
			display: flex;
			flex-wrap: wrap;
			justify-content: flex-end;
			gap: 0.5rem;
			/* A long site name breaks inside its button on a narrow screen. */
			overflow-wrap: anywhere;
		}
	}
</style>
