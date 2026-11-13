<script lang="ts">
	import { resolve } from '$app/paths';
	import { exampleFromLink } from '@arbitrary-ui/core/examples';
	import { parseHints } from '@arbitrary-ui/core/infer/hints';
	import { examples, loadExample } from '@arbitrary-ui/examples';
	import { shippedExamples } from '@arbitrary-ui/shipped/examples';
	import Viewer from '@arbitrary-ui/viewer/Viewer.svelte';
	import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
	import { onMount } from 'svelte';
	import { backlog, LIVE, logLine } from './live-log';

	/** The app's own examples by their link names, shown as the app shows them, and a log that grows. */
	const DEMOS = [
		{ id: 'orders-with-nested-objects', label: 'A table' },
		{ id: 'translations', label: 'A comparison' },
		{ id: 'stacked-bar-chart', label: 'A chart' },
		{ id: 'spoken-lyrics', label: 'Lyrics' },
		{ id: LIVE, label: 'A live log' }
	] as const;
	const ALL = examples(Object.values(shippedExamples).flat());
	/**
	 * Newest first, so a new line shows at the top and not on the last page; to the second, as
	 * lines arrive seconds apart; without the fields every line shares.
	 */
	const LIVE_HINTS = parseHints(
		JSON.stringify({
			$: {
				sort: { by: 'time', dir: 'desc' },
				columns: [
					'level',
					'time',
					'msg',
					'method',
					'url',
					'statusCode',
					'responseTime',
					'reqId'
				]
			},
			'$[].time': { dateFormat: 'relative' },
			'$[].responseTime': { format: 'duration' }
		})
	).hints;
	const LIVE_LINES = 300;

	let current = $state<(typeof DEMOS)[number]['id']>(DEMOS[0].id);
	let doc = $state.raw<ViewerDoc>();
	/** The page's light or dark, read before the viewer sets its own on the html element. */
	let mode = $state<'light' | 'dark'>();
	const tabs = $state<HTMLButtonElement[]>([]);
	let panel = $state<HTMLElement>();
	/** The box on screen and the page's tab shown: the live log only grows while someone can see it. */
	let inView = $state(false);
	let pageShown = $state(true);

	onMount(() => {
		const theme = document.documentElement.dataset.theme;
		mode = theme === 'dark' || theme === 'light' ? theme : undefined;
		const onVisibility = () => (pageShown = !document.hidden);
		document.addEventListener('visibilitychange', onVisibility);
		const observer = new IntersectionObserver(([e]) => {
			inView = e?.isIntersecting ?? false;
		});
		if (panel) observer.observe(panel);
		return () => {
			document.removeEventListener('visibilitychange', onVisibility);
			observer.disconnect();
		};
	});

	const docOf = (
		d: Pick<ViewerDoc, 'text' | 'name' | 'hints' | 'css'>
	): ViewerDoc => ({
		...d,
		format: {},
		theme: '',
		language: 'en',
		// The page around it is the brand.
		brand: false,
		mode
	});

	let lines = $state.raw<string[]>([]);

	$effect(() => {
		const id = current;
		if (id === LIVE) {
			lines = backlog(Date.now(), 40);
			return;
		}
		const example = exampleFromLink(ALL, id);
		if (!example) return;
		let stale = false;
		void loadExample(example).then((l) => {
			if (stale) return;
			doc = docOf({
				text: l.text,
				name: example.file,
				hints: parseHints(l.hints || '{}').hints,
				css: l.css
			});
		});
		return () => {
			stale = true;
		};
	});

	$effect(() => {
		if (current !== LIVE) return;
		doc = docOf({
			text: lines.join('\n'),
			name: 'service.log',
			hints: LIVE_HINTS,
			css: ''
		});
	});

	$effect(() => {
		if (current !== LIVE || !inView || !pageShown) return;
		const timer = setInterval(() => {
			const now = Date.now();
			const added =
				Math.random() < 0.3
					? [logLine(now - 400), logLine(now)]
					: [logLine(now)];
			lines = [...lines, ...added].slice(-LIVE_LINES);
		}, 1000);
		return () => clearInterval(timer);
	});

	function onKeydown(e: KeyboardEvent, i: number) {
		const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
		if (!step) return;
		e.preventDefault();
		const next = (i + step + DEMOS.length) % DEMOS.length;
		current = DEMOS[next].id;
		tabs[next]?.focus();
	}
</script>

<div class="overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
	<div class="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
		<div
			role="tablist"
			aria-label="Examples"
			class="flex flex-wrap gap-1"
		>
			{#each DEMOS as demo, i (demo.id)}
				<button
					bind:this={tabs[i]}
					role="tab"
					id="demo-tab-{demo.id}"
					aria-selected={current === demo.id}
					aria-controls="demo-panel"
					tabindex={current === demo.id ? 0 : -1}
					class="rounded-md px-3 py-1.5 text-sm {current === demo.id
						? 'bg-accent-soft font-medium text-ink'
						: 'text-muted hover:bg-tint hover:text-ink'}"
					onclick={() => (current = demo.id)}
					onkeydown={(e) => onKeydown(e, i)}
				>
					{demo.label}
				</button>
			{/each}
		</div>
		{#if current === LIVE}
			<span class="ml-auto text-sm text-muted">
				{inView && pageShown ? 'A new line every second' : 'Paused'}
			</span>
		{:else}
			<a
				class="ml-auto text-sm text-accent hover:underline"
				href="{resolve('/')}?example={current}"
			>
				Open this in the app
			</a>
		{/if}
	</div>
	<div
		bind:this={panel}
		id="demo-panel"
		role="tabpanel"
		aria-labelledby="demo-tab-{current}"
		class="demo h-128 overflow-auto"
	>
		{#if doc}
			<Viewer {doc} />
		{/if}
	</div>
</div>

<style>
	/* The viewer fills the window as a page of its own; in this box its brand line follows the document. */
	.demo :global(.au-root) {
		min-height: 0;
	}
</style>
