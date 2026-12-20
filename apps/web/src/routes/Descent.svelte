<script lang="ts">
	// Shows the landing page's descent: one record taken down five circles of a mangled export, a
	// floor of the drawn house per circle, the stairs giving way on the last, then the app reading
	// the last one whole.
	import { onMount } from 'svelte';
	import IconFileText from '~icons/lucide/file-text';
	import CodeText from './CodeText.svelte';
	import FileHouse from './FileHouse.svelte';
	import { CIRCLES } from './descent';
	import { whenNear } from './watch';

	/**
	 * Holds the note's module, asked for once the reader scrolls near it: the viewer it shows the
	 * note in is hundreds of KB, which would hold the page's load event back on a slow connection.
	 */
	let note = $state<Promise<typeof import('./CirclesNote.svelte')>>();
	let opened: HTMLElement;
	onMount(() =>
		whenNear(opened, () => {
			note = import('./CirclesNote.svelte');
		})
	);

	/**
	 * Draws one floor's flight of stairs corner to corner, so the flights of all floors join into one
	 * stairwell; a broken flight, the last floor's, stops halfway and falls.
	 */
	function flight(broken: boolean): string {
		const steps = broken ? 5 : 10;
		let x = 0;
		let y = 0;
		let d = `M${x} ${y}`;
		for (let i = 0; i < steps; i++) {
			y += 10;
			d += `V${y}`;
			x += 16;
			d += `H${x}`;
		}
		return d;
	}
</script>

<section
	id="descent"
	class="descent"
>
	<div class="site-section">
		<!-- The file as a house, its stairs going down into the circles under it. -->
		<div class="entrance">
			<div>
				<h2 class="site-heading">The stairway to hell</h2>
				<p class="house-voice">
					The story of a <span class="file-word">file</span> mangled beyond recognition.
				</p>
			</div>
			<FileHouse class="entrance-house" />
		</div>

		<ol class="circles">
			{#each CIRCLES as c, i (c.title)}
				<li class="circle">
					<div
						class="shaft"
						aria-hidden="true"
					>
						<span
							class="numeral"
							class:turn={i % 2 === 1}
						>
							{i + 1}
						</span>
						<svg
							class="flight"
							class:turn={i % 2 === 1}
							viewBox="0 0 160 100"
							preserveAspectRatio="none"
						>
							<path d={flight(i === CIRCLES.length - 1)} />
							{#if i === CIRCLES.length - 1}
								<path
									class="drop"
									d="M80 50V96M66 58v30M94 62v24"
								/>
							{/if}
						</svg>
					</div>
					<div class="circle-body">
						<h3 class="circle-title">{c.title}</h3>
						<p class="circle-text">{c.text}</p>
						{#if c.email}
							<div class="mail house-card">
								<p class="mail-subject">{c.email.subject}</p>
								<dl class="mail-head">
									<dt>From</dt>
									<dd>{c.email.from}</dd>
									<dt>To</dt>
									<dd>{c.email.to}</dd>
								</dl>
								<p class="mail-message">{c.email.message}</p>
								<!-- Opening the attachment goes to it, open in the app below. -->
								<a
									class="mail-attachment"
									href="#opened"
								>
									<IconFileText aria-hidden="true" />
									<span class="attachment-name">{c.email.attachment.name}</span>
									<span class="attachment-size small-note">
										Markdown · {c.email.attachment.size}
									</span>
								</a>
							</div>
						{:else}
							<pre
								class="file"
								class:long={c.long}
								class:tail={c.cut}><span class="file-text"
									><CodeText
										text={c.file}
										lang={c.lang}
									/>{#if c.cut}<span class="tear"></span><span class="tear-note"
											>the export stops here</span
										>{/if}</span
								></pre>
						{/if}
					</div>
				</li>
			{/each}
		</ol>

		<div class="arrival">
			<h2 class="site-heading">But you have Arbitrary UI</h2>
			<p class="house-voice">Which opens it like nothing happened.</p>
			<figure
				bind:this={opened}
				id="opened"
				class="note"
			>
				<!-- Its room kept before and while it loads, so nothing under it moves. -->
				<div class="note-room">
					{#await note}
						<div class="note-placeholder"></div>
					{:then loaded}
						{#if loaded}
							<loaded.default />
						{:else}
							<div class="note-placeholder"></div>
						{/if}
					{/await}
				</div>
				<figcaption>
					Arbitrary UI decodes the base64, reads the CSV with truncated JSON in
					its cells, and shows the records down to where the export stops.
				</figcaption>
			</figure>
			<!-- The punchline, once the reader has seen all five undone. -->
			<h2 class="site-heading slogan">Arbitrary input, reasonable output.</h2>
		</div>
	</div>
</section>

<style>
	@layer reset, base, components;
	@layer components {
		.descent {
			scroll-margin-top: 4rem;
			border-top: 1px solid var(--color-line);
			/* Ends on the slogan, the demo's note right under it as its next line. */
			& > .site-section {
				padding-bottom: 0;
			}
		}
		.entrance {
			display: grid;
			gap: 2rem;
			align-items: end;
			@media (width >= 48rem) {
				grid-template-columns: minmax(0, 1fr) minmax(0, 24rem);
			}
		}
		.entrance :global(.entrance-house) {
			max-width: 24rem;
		}
		.circles {
			margin-top: 3rem;
			border-top: var(--house-stroke) solid var(--house-ink);
		}
		.circle {
			display: grid;
			grid-template-columns: 11rem minmax(0, 1fr);
			gap: 2rem;
			border-bottom: var(--house-stroke) solid var(--house-ink);
			@media (width < 40rem) {
				grid-template-columns: 4.5rem minmax(0, 1fr);
				gap: 1rem;
			}
		}
		/* The stairwell: its walls are the column's borders, a flight of stairs per floor. */
		.shaft {
			position: relative;
			border-inline: var(--house-stroke) solid var(--house-ink);
			min-height: 9rem;
		}
		.numeral {
			position: absolute;
			left: 0.75rem;
			bottom: 0.25rem;
			font-family: var(--house-serif);
			font-style: italic;
			font-size: 3.5rem;
			line-height: 1;
			color: var(--house-ink);
			@media (width < 40rem) {
				font-size: 2.25rem;
				left: 0.5rem;
			}
			/* A flight that turns ends bottom left, so its number moves to the free corner. */
			&.turn {
				left: auto;
				right: 0.75rem;
				@media (width < 40rem) {
					right: 0.5rem;
				}
			}
		}
		/* Stretched over the whole floor, corner to corner, so each flight meets the next one. */
		.flight {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
			fill: none;
			stroke: var(--house-ink);
			stroke-linecap: round;
			stroke-linejoin: round;
			&.turn {
				scale: -1 1;
			}
			& path {
				stroke-width: 1.8;
				vector-effect: non-scaling-stroke;
			}
			& .drop {
				stroke-dasharray: 3 7;
			}
		}
		.circle-body {
			padding: 1.5rem 0 1.75rem;
			min-width: 0;
		}
		.circle-title {
			font-size: var(--text-xl);
			line-height: var(--text-xl--line-height);
			font-weight: 600;
		}
		.circle-text {
			margin-top: 0.25rem;
			color: var(--color-ink-soft);
		}
		/* The email the last file arrives in, as in a mail client: subject, sender, one line, the file attached. */
		.mail {
			padding-bottom: 1rem;
		}
		.mail-subject {
			padding: 0.75rem 1rem;
			border-bottom: 1px solid var(--color-line);
			background-color: var(--color-subtle);
			font-weight: 600;
		}
		.mail-head {
			display: grid;
			grid-template-columns: max-content 1fr;
			gap: 0.125rem 0.75rem;
			padding: 0.75rem 1rem 0;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			& dt {
				color: var(--color-muted);
			}
		}
		.mail-message {
			padding: 0.75rem 1rem 1rem;
		}
		/* The attached file, as in a mail client's list: its icon, its name, what it is and how big. */
		.mail-attachment {
			display: inline-grid;
			grid-template-columns: auto auto;
			align-items: center;
			gap: 0 0.625rem;
			margin-inline: 1rem;
			padding: 0.5rem 0.875rem 0.5rem 0.625rem;
			color: inherit;
			text-decoration: none;
			transition: border-color 150ms;
			@media (hover: hover) {
				&:hover {
					border-color: var(--house-ink);
				}
			}
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
			background-color: var(--color-canvas);
			& :global(svg) {
				grid-row: span 2;
				width: 1.75rem;
				height: 1.75rem;
				color: var(--house-ink);
			}
		}
		.attachment-name {
			font-family: var(--font-mono);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		/* The file as it reads at this circle: plain, the way a text editor would show it. */
		.file {
			margin-top: 1rem;
			padding: 0.875rem 1rem;
			border: 1px solid var(--color-line);
			background-color: var(--color-surface);
			font-family: var(--font-mono);
			font-size: var(--text-sm);
			line-height: 1.6;
			white-space: pre-wrap;
			overflow-wrap: anywhere;
			&.long {
				max-height: 9.5rem;
				overflow: hidden;
				mask-image: linear-gradient(black 60%, transparent);
			}
			/* Shows only the file's end, where the cut is: the start fades out above it. */
			&.tail {
				display: flex;
				flex-direction: column;
				justify-content: flex-end;
				max-height: 9.5rem;
				overflow: hidden;
				mask-image: linear-gradient(transparent, black 45%);
			}
		}
		.tear {
			display: inline-block;
			width: 3px;
			height: 1.2em;
			margin-left: 2px;
			vertical-align: -0.25em;
			background-color: var(--house-cut);
		}
		.tear-note {
			margin-left: 0.5rem;
			font-family: var(--font-sans);
			font-weight: 700;
			white-space: nowrap;
			color: var(--house-cut);
			&::before {
				content: '← ';
			}
		}

		.arrival {
			margin-top: 5rem;
		}
		/* The app reading the note: framed as the demo is, the size of a short page. */
		.note {
			margin-top: 1.5rem;
			scroll-margin-top: 5rem;
		}
		/* The punchline after the reader has seen it all undone: room above, the page's title size. */
		.slogan {
			margin-top: 4rem;
			font-size: var(--text-4xl);
			line-height: var(--text-4xl--line-height);
			@media (width >= 40rem) {
				font-size: var(--text-5xl);
				line-height: var(--text-5xl--line-height);
			}
		}
		/*
			Holds the note's height at each width before its viewer has drawn it, so nothing under it
			moves when it does: the tallest it was measured at in each range, its cards one, two or
			three to a row. Its box stretches to it, ending a little low at some widths. Measured in
			Chromium at the default text size; descent-note.svelte.spec.ts fails when the note outgrows them.
		*/
		.note-room {
			display: grid;
			min-height: calc(1534px + (30rem - 100vw) * 1.6);
			@media (width >= 30rem) {
				min-height: 1534px;
			}
			/* Wider than where two cards fit, with room for a scrollbar. */
			@media (width >= 41rem) {
				min-height: 1335px;
			}
			/* Wider than where three cards fit, with room for a scrollbar. */
			@media (width >= 60rem) {
				min-height: 958px;
			}
		}
		.note-placeholder {
			border-radius: var(--radius-xl);
			background-color: var(--color-surface);
		}
		figcaption {
			margin-top: 0.75rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
		}
	}
</style>
