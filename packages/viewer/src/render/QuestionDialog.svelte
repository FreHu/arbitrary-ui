<!-- A question that waits for an answer: the safe answer first, which Escape gives too, and focused unless
     the question holds a field. Closed, it gives the focus back to what had it. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { activeElement } from './active-element';

	let {
		title,
		body,
		no,
		yes,
		children,
		onanswer
	}: {
		title: string;
		body?: string;
		/** Words the safe answer's button. */
		no: string;
		/** Draws the other answer's button, which calls what it is given; none where filling in the field answers. */
		yes?: Snippet<[answer: () => void]>;
		/** Draws what the question asks to fill in, which takes the focus itself. */
		children?: Snippet;
		onanswer: (yes: boolean) => void;
	} = $props();

	const heading = $props.id();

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
	class="modal question"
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
			justify-content: flex-end;
			gap: 0.5rem;
		}
	}
</style>
