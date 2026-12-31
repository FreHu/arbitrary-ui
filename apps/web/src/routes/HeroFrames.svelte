<script lang="ts">
	// Shows the product at work in the home page's first screen: a window stepping through one price
	// list as it opens, sorted, grouped with a chart, and compared with last month's. Pictures, not
	// the viewer, so the first paint waits for nothing. The grouped one with its chart shows first,
	// and a phone sees only it. For a reader who asked for less motion, the frames change only by the
	// dots, without a fade. A click on the picture, or the link under it, goes to the live demo; a dot
	// shows its frame and stops the stepping.
	import { onMount, untrack } from 'svelte';
	import {
		FRAME,
		FRAME_FILE,
		HERO_FRAMES,
		PHONE_FRAME,
		STILL
	} from './hero-frames';
	import { watchForcedScheme } from './site-color-scheme';
	import { afterLoad, watchSeen } from './watch';

	let { class: className = '' }: { class?: string } = $props();

	/** Sets how long each frame shows. */
	const STEP_MS = 3500;
	const PHONE = '(width < 48rem)';
	const DARK = '(prefers-color-scheme: dark)';
	const first = Math.max(
		0,
		HERO_FRAMES.findIndex((f) => f.name === STILL)
	);
	/** Lists the frames in the order they show: the still first, then on round the file's story. */
	const ORDER = [...HERO_FRAMES.slice(first), ...HERO_FRAMES.slice(0, first)];
	const lead = ORDER[0];

	/** Gives a frame's 1x and 2x pictures, as `srcset` takes them. The site has no base path. */
	const srcset = (name: string, scheme: string) =>
		`/hero/${name}-${scheme}.webp 1x, /hero/${name}-${scheme}@2x.webp 2x`;

	let index = $state(0);
	/** Tells whether the window is wide enough for every frame, not only the first. */
	let wide = $state(false);
	/** Tells whether the reader asked for less motion: the frames then don't step by themselves. */
	let still = $state(false);
	/**
	 * Holds the page's light or dark where it differs from the system's: the toggle in the header
	 * set it. Unset, the pictures follow the system's, which the browser knows before any script
	 * runs, so it fetches the right one at once.
	 */
	let forced = $state<'light' | 'dark'>();
	/** Tells whether the page has loaded: frames after the first load only then, one ahead. */
	let loaded = $state(false);
	let hovered = $state(false);
	/** Tells whether the reader picked a frame by its dot: the frames stay on it. */
	let picked = $state(false);
	let focused = $state(false);
	/** Tells whether the frames are on screen with the page's tab shown: they step only then. */
	let seen = $state(true);
	let root = $state<HTMLElement>();

	/**
	 * Holds how many frames are in the page: the first, and once the page has loaded, each up to
	 * the one after the frame shown. A frame stays once in, so the last fades into the first.
	 */
	let mounted = $state(1);
	$effect(() => {
		if (wide && loaded)
			mounted = Math.max(
				untrack(() => mounted),
				Math.min(ORDER.length, index + 2)
			);
	});
	const current = $derived(ORDER[index]);

	let dots = $state<HTMLElement>();
	/** Shows frame `i`, loading it first where it isn't in the page yet, and stops the stepping. */
	function show(i: number) {
		mounted = Math.max(mounted, i + 1);
		index = i;
		picked = true;
	}
	/** Moves between the dots with the arrow keys, Home and End, showing each one's frame. */
	function step(e: KeyboardEvent) {
		const last = ORDER.length - 1;
		const to = {
			ArrowRight: index === last ? 0 : index + 1,
			ArrowLeft: index === 0 ? last : index - 1,
			Home: 0,
			End: last
		}[e.key];
		if (to === undefined) return;
		e.preventDefault();
		show(to);
		dots?.querySelectorAll('button')[to]?.focus();
	}

	onMount(() => {
		const phone = matchMedia(PHONE);
		const motion = matchMedia('(prefers-reduced-motion: reduce)');
		const follow = () => {
			wide = !phone.matches;
			still = motion.matches;
		};
		follow();
		phone.addEventListener('change', follow);
		motion.addEventListener('change', follow);
		const unwatch = watchForcedScheme((scheme) => (forced = scheme));
		const unload = afterLoad(() => (loaded = true));
		const unsee = root ? watchSeen(root, (yes) => (seen = yes)) : undefined;
		return () => {
			phone.removeEventListener('change', follow);
			motion.removeEventListener('change', follow);
			unwatch();
			unload();
			unsee?.();
		};
	});

	$effect(() => {
		if (!wide || still || !loaded) return;
		if (hovered || focused || !seen || picked) return;
		// Read here, not only in the timer: each step starts the next one's timer.
		const next = (index + 1) % ORDER.length;
		const timer = setTimeout(() => (index = next), STEP_MS);
		return () => clearTimeout(timer);
	});
</script>

<!--
	Gives a frame's sources in the system's light, or in the page's where the header's toggle set
	another. One picture per frame: the browser fetches only the source it picks.
-->
{#snippet sources(name: string, media = '', size = FRAME)}
	{const and = $derived(media ? `${media} and ` : '')}
	{#if forced}
		<source
			media={media || undefined}
			srcset={srcset(name, forced)}
			width={size.width}
			height={size.height}
		/>
	{:else}
		<source
			media="{and}{DARK}"
			srcset={srcset(name, 'dark')}
			width={size.width}
			height={size.height}
		/>
		{#if media}
			<source
				{media}
				srcset={srcset(name, 'light')}
				width={size.width}
				height={size.height}
			/>
		{/if}
	{/if}
{/snippet}

<div
	bind:this={root}
	class="frames {className}"
	role="group"
	aria-label={current.caption}
	onmouseenter={() => (hovered = true)}
	onmouseleave={() => (hovered = false)}
	onfocusin={() => (focused = true)}
	onfocusout={() => (focused = false)}
	data-nosnippet
>
	<!-- The pictures are the link's words: the frame on show names where it goes. -->
	<a
		href="#demo"
		class="window"
	>
		<div
			class="bar"
			aria-hidden="true"
		>
			<span class="dots"><i></i><i></i><i></i></span>
			<span class="file">{FRAME_FILE}</span>
		</div>
		<div class="steps">
			{#each ORDER.slice(0, mounted) as f, i (f.name)}
				<div
					class={['step', { shown: i === index }]}
					aria-hidden={i === index ? undefined : 'true'}
				>
					<picture>
						<!--
							The first frame is the largest thing in the first screen: the browser picks its
							source before any script, a narrower one on a phone, and fetches it first.
						-->
						{#if f === lead}
							{@render sources(`${f.name}-phone`, PHONE, PHONE_FRAME)}
						{/if}
						{@render sources(f.name)}
						<img
							class="shot"
							srcset={srcset(f.name, forced ?? 'light')}
							src="/hero/{f.name}-{forced ?? 'light'}.webp"
							alt={f.alt}
							width={FRAME.width}
							height={FRAME.height}
							fetchpriority={f === lead ? 'high' : undefined}
							decoding="async"
						/>
					</picture>
				</div>
			{/each}
		</div>
	</a>
	<p class="caption">
		<span>{current.caption}</span>
		<!-- svelte-ignore a11y_interactive_supports_focus -->
		<span
			bind:this={dots}
			class="progress"
			role="toolbar"
			aria-label="Frames"
			onkeydown={step}
		>
			{#each ORDER as f, i (f.name)}
				<button
					type="button"
					class={{ at: i === index }}
					aria-label={f.caption}
					aria-current={i === index ? 'true' : undefined}
					tabindex={i === index ? 0 : -1}
					onclick={() => show(i)}
				></button>
			{/each}
		</span>
		<a
			href="#demo"
			class="live"
		>
			Try more examples below
		</a>
	</p>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.frames {
			display: block;
			width: 100%;
		}
		.window {
			display: block;
			color: inherit;
			text-decoration: none;
			overflow: hidden;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-xl);
			background-color: var(--color-surface);
			box-shadow: 0 1rem 2.5rem -1.5rem
				color-mix(in oklab, var(--color-ink), transparent 70%);
		}
		.window:hover,
		.window:focus-visible {
			border-color: var(--color-accent);
		}
		.bar {
			display: flex;
			align-items: center;
			gap: 0.75rem;
			padding: 0.5rem 0.75rem;
			border-bottom: 1px solid var(--color-line);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.dots {
			display: flex;
			gap: 0.3rem;
			& > i {
				width: 0.55rem;
				height: 0.55rem;
				border-radius: 9999px;
				background-color: var(--color-line);
			}
		}
		/* The frames stacked in one cell, sized by their shape before they load: nothing moves. */
		.steps {
			display: grid;
			aspect-ratio: 560 / 380;
			@media (width < 48rem) {
				aspect-ratio: 340 / 300;
			}
			& > .step {
				grid-area: 1 / 1;
				opacity: 0;
				transition: opacity 0.5s;
				@media (prefers-reduced-motion: reduce) {
					transition: none;
				}
				&.shown {
					opacity: 1;
				}
			}
		}
		.shot {
			display: block;
			width: 100%;
			height: auto;
		}
		/* No steps to count on a phone, where the first frame shows alone. */
		@media (width < 48rem) {
			.frames .progress {
				display: none;
			}
		}
		.caption {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.25rem 0.75rem;
			margin-top: 0.75rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-ink-soft);
		}
		.progress {
			display: inline-flex;
			gap: 0.3rem;
			/* A dot drawn small, with room around it to hit. */
			& > button {
				display: grid;
				place-items: center;
				width: 1rem;
				height: 1rem;
				padding: 0;
				border: 0;
				border-radius: 9999px;
				background: none;
				cursor: pointer;
				&::before {
					content: '';
					width: 0.4rem;
					height: 0.4rem;
					border-radius: 9999px;
					background-color: var(--color-line);
				}
				&:hover::before {
					background-color: var(--color-muted);
				}
				&.at::before {
					background-color: var(--color-accent);
				}
			}
		}
		.live {
			margin-left: auto;
			color: var(--color-accent);
			font-weight: 500;
			text-decoration: none;
			&:hover {
				text-decoration-line: underline;
			}
		}
	}
</style>
