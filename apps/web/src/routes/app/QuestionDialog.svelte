<!-- A question that waits for an answer: the safe answer first and focused, which Escape gives too. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		body,
		no,
		yes,
		onanswer
	}: {
		title: string;
		body: string;
		/** Words the safe answer's button. */
		no: string;
		/** Draws the other answer's button, which calls what it is given. */
		yes: Snippet<[answer: () => void]>;
		onanswer: (yes: boolean) => void;
	} = $props();

	const heading = $props.id();

	/** Puts the dialog in the top layer, above everything. */
	function modal(node: HTMLDialogElement) {
		node.showModal();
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
	<p class="question-body">{body}</p>
	<div class="answers">
		<!-- svelte-ignore a11y_autofocus -->
		<button
			class="secondary-button"
			autofocus
			onclick={() => onanswer(false)}
		>
			{no}
		</button>
		{@render yes(() => onanswer(true))}
	</div>
</dialog>

<style>
	@layer reset, base, components;
	@layer components {
		.answers {
			display: flex;
			justify-content: flex-end;
			gap: 0.5rem;
		}
	}
</style>
