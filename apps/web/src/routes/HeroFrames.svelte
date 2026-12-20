<script lang="ts">
	// Shows the product at work in the home page's first screen: a window stepping through one price
	// list as it opens, sorted, grouped with a chart, and compared with last month's. Pictures, not
	// the viewer, so the first paint waits for nothing. A phone, or a reader who asked for less
	// motion, gets one still frame. A click goes to the live demo.
	import { onMount, untrack } from 'svelte';
	import {
		FRAME,
		FRAME_FILE,
		HERO_FRAMES,
		PHONE_FRAME,
		STILL
	} from './hero-frames';
	import { afterLoad, watchSeen } from './watch';

	let { class: className = '' }: { class?: string } = $props();

	/** Sets how long each frame shows. */
	const STEP_MS = 3500;
	/** Picks the one frame shown alone: on a phone, or with motion turned down. */
	const ALONE = '(width < 48rem), (prefers-reduced-motion: reduce)';
	const PHONE = '(width < 48rem)';
	const DARK = '(prefers-color-scheme: dark)';
	const still = HERO_FRAMES.find((f) => f.name === STILL) ?? HERO_FRAMES[0]!;

	/** Gives a frame's 1x and 2x pictures, as `srcset` takes them. The site has no base path. */
	const srcset = (name: string, scheme: string) =>
		`/hero/${name}-${scheme}.webp 1x, /hero/${name}-${scheme}@2x.webp 2x`;

	let index = $state(0);
	/** Tells whether the frames step on: a wide window, and motion not turned down. */
	let cycling = $state(false);
	/** Tells whether one frame shows alone, once the page has run: the alt text follows it. */
	let alone = $state(false);
	/**
	 * Holds the page's light or dark where it differs from the system's: the toggle in the header
	 * set it. Unset, the pictures follow the system's, which the browser knows before any script
	 * runs, so it fetches the right one at once.
	 */
	let forced = $state<'light' | 'dark'>();
	/** Tells whether the page has loaded: frames after the first load only then, one ahead. */
	let loaded = $state(false);
	let hovered = $state(false);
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
		if (cycling && loaded)
			mounted = Math.max(
				untrack(() => mounted),
				Math.min(HERO_FRAMES.length, index + 2)
			);
	});
	const current = $derived(HERO_FRAMES[index]!);

	onMount(() => {
		const motion = matchMedia(
			'(width >= 48rem) and (prefers-reduced-motion: no-preference)'
		);
		const lone = matchMedia(ALONE);
		const system = matchMedia(DARK);
		const html = document.documentElement;
		const follow = () => {
			cycling = motion.matches;
			alone = lone.matches;
			const page = html.dataset.colorScheme === 'dark' ? 'dark' : 'light';
			forced = page === (system.matches ? 'dark' : 'light') ? undefined : page;
		};
		follow();
		for (const m of [motion, lone, system])
			m.addEventListener('change', follow);
		const watch = new MutationObserver(follow);
		watch.observe(html, {
			attributes: true,
			attributeFilter: ['data-color-scheme']
		});
		const unload = afterLoad(() => (loaded = true));
		const unsee = root ? watchSeen(root, (yes) => (seen = yes)) : undefined;
		return () => {
			for (const m of [motion, lone, system])
				m.removeEventListener('change', follow);
			watch.disconnect();
			unload();
			unsee?.();
		};
	});

	$effect(() => {
		if (!cycling || !loaded || hovered || focused || !seen) return;
		// Read here, not only in the timer: each step starts the next one's timer.
		const next = (index + 1) % HERO_FRAMES.length;
		const timer = setTimeout(() => (index = next), STEP_MS);
		return () => clearTimeout(timer);
	});
</script>

<!--
	Gives a frame's sources in the system's light, or in the page's where the header's toggle set
	another. One picture per frame: the browser fetches only the source it picks.
-->
{#snippet sources(name: string, media = '', size = FRAME)}
	{@const and = media ? `${media} and ` : ''}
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

<!-- The pictures are the link's words: the frame on show names where it goes. -->
<a
	bind:this={root}
	href="#demo"
	class="frames {className}"
	onmouseenter={() => (hovered = true)}
	onmouseleave={() => (hovered = false)}
	onfocusin={() => (focused = true)}
	onfocusout={() => (focused = false)}
>
	<div class="window">
		<div
			class="bar"
			aria-hidden="true"
		>
			<span class="dots"><i></i><i></i><i></i></span>
			<span class="file">{FRAME_FILE}</span>
		</div>
		<div class="steps">
			<!--
				The first frame, or the one shown alone: picked by the browser, before any script, and
				fetched at once, since it is the largest thing in the first screen.
			-->
			<div
				class="step"
				class:shown={index === 0}
				aria-hidden={index === 0 ? undefined : 'true'}
			>
				<picture>
					{@render sources(`${STILL}-phone`, PHONE, PHONE_FRAME)}
					{@render sources(STILL, '(prefers-reduced-motion: reduce)')}
					{@render sources(HERO_FRAMES[0]!.name)}
					<img
						class="shot"
						srcset={srcset(HERO_FRAMES[0]!.name, forced ?? 'light')}
						src="/hero/{HERO_FRAMES[0]!.name}-{forced ?? 'light'}.webp"
						alt={alone ? still.alt : HERO_FRAMES[0]!.alt}
						width={FRAME.width}
						height={FRAME.height}
						fetchpriority="high"
						decoding="async"
					/>
				</picture>
			</div>
			{#each HERO_FRAMES.slice(1, mounted) as f, i (f.name)}
				<div
					class="step"
					class:shown={i + 1 === index}
					aria-hidden={i + 1 === index ? undefined : 'true'}
				>
					<picture>
						{@render sources(f.name)}
						<img
							class="shot"
							srcset={srcset(f.name, forced ?? 'light')}
							src="/hero/{f.name}-{forced ?? 'light'}.webp"
							alt={f.alt}
							width={FRAME.width}
							height={FRAME.height}
							decoding="async"
						/>
					</picture>
				</div>
			{/each}
		</div>
	</div>
	<p class="caption">
		<span class="cycle-only">{current.caption}</span>
		<span class="still-only">{still.caption}</span>
		<span
			class="progress cycle-only"
			aria-hidden="true"
		>
			{#each HERO_FRAMES as f, i (f.name)}
				<i class:at={i === index}></i>
			{/each}
		</span>
		<span class="live">Try it live below</span>
	</p>
</a>

<style>
	@layer reset, base, components;
	@layer components {
		.frames {
			display: block;
			width: 100%;
			color: inherit;
			text-decoration: none;
		}
		.window {
			overflow: hidden;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-xl);
			background-color: var(--color-surface);
			box-shadow: 0 1rem 2.5rem -1.5rem
				color-mix(in oklab, var(--color-ink), transparent 70%);
		}
		.frames:hover .window,
		.frames:focus-visible .window {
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
		/* The caption of the frame shown alone, on a phone or with motion turned down. */
		.still-only {
			display: none;
		}
		@media (width < 48rem), (prefers-reduced-motion: reduce) {
			.frames .cycle-only {
				display: none;
			}
			.still-only {
				display: inline;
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
			& > i {
				width: 0.4rem;
				height: 0.4rem;
				border-radius: 9999px;
				background-color: var(--color-line);
				&.at {
					background-color: var(--color-accent);
				}
			}
		}
		.live {
			margin-left: auto;
			color: var(--color-accent);
			font-weight: 500;
		}
	}
</style>
