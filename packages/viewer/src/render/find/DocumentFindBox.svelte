<script lang="ts">
	/**
	 * Shows the find box over a DocumentFind: what is typed, the `.*` switch, what was found, and
	 * stepping through the matches all go to `find`. A view gives its own words where they differ.
	 */
	import type { ComponentProps } from 'svelte';
	import type { DocumentFind } from './document-find.svelte.ts';
	import FindBox from './FindBox.svelte';

	let {
		find,
		count = String,
		status,
		canStep,
		onstep,
		stoppable = false,
		input = $bindable(),
		...rest
	}: {
		find: DocumentFind;
		/** Writes a count in the reader's numbers, for what was found. */
		count?: (n: number) => string;
		/** Tells what was found, where the view counts it its own way. */
		status?: string;
		canStep?: boolean;
		/** Steps through the matches the view's own way; `find`'s order otherwise. */
		onstep?: (by: 1 | -1) => void;
		/** Shows Stop while the search runs, which keeps what it found so far. */
		stoppable?: boolean;
		input?: HTMLInputElement;
	} & Omit<
		ComponentProps<typeof FindBox>,
		| 'query'
		| 'regex'
		| 'words'
		| 'status'
		| 'busy'
		| 'problem'
		| 'note'
		| 'canStep'
		| 'onstep'
		| 'onstop'
		| 'input'
	> = $props();
</script>

<FindBox
	bind:query={find.query}
	bind:regex={find.regex}
	bind:words={find.words}
	bind:input
	status={status ?? find.status(count)}
	busy={find.searching}
	problem={find.problem}
	note={find.maskedNote}
	canStep={canStep ?? !!find.found?.paths.length}
	onstep={onstep ?? ((by) => find.step(by))}
	onstop={stoppable ? () => find.stopSearch() : undefined}
	{...rest}
/>
