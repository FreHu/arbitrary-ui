<script lang="ts">
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { tabAfterKey } from '@arbitrary-ui/viewer/render/tab-keys';
	import { resolve } from '$app/paths';
	import { exampleFromLink } from '@arbitrary-ui/core/examples';
	import { parseHints } from '@arbitrary-ui/core/infer/hints';
	import { examples, loadExample } from '@arbitrary-ui/examples';
	import { shippedExamples } from '@arbitrary-ui/shipped/examples';
	import Viewer from '@arbitrary-ui/viewer/Viewer.svelte';
	import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
	import { onMount, untrack } from 'svelte';
	import IconFile from '~icons/lucide/file';
	import { jsonTokens, type Token } from './json-tokens';
	import { backlog, LIVE, logLine } from './live-log';

	/** Lists the app's own examples by their link names, shown as the app shows them, and a log that grows. */
	const DEMOS = [
		{ id: 'orders-with-nested-objects', label: 'Tables' },
		{ id: 'translations', label: 'Comparisons' },
		{ id: 'stacked-bar-chart', label: 'Charts' },
		{ id: 'what-spreadsheets-change', label: 'Excel killer' },
		{ id: 'spoken-lyrics', label: 'Song with lyrics' },
		{ id: 'midi-song', label: 'MIDI' },
		{ id: LIVE, label: 'Live data' }
	] as const;
	const ALL = examples(Object.values(shippedExamples).flat());
	/**
	 * Holds hints that sort newest first, so a new line shows at the top and not on the last page; to the second, as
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
	/** Holds the page's light or dark, read before the viewer sets its own on the html element. */
	let mode = $state<'light' | 'dark'>();
	const tabs = $state<HTMLButtonElement[]>([]);
	let panel = $state<HTMLElement>();
	/** Tells whether the box is on screen and the page's tab shown: the live log only grows while someone can see it. */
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

	let lines: string[] = [];
	/**
	 * Hands the viewer the log as it is. From the timer, not an effect over `lines`: an effect
	 * that writes `doc` makes Svelte walk everything that reads it, on every line.
	 */
	const showLive = () =>
		(doc = docOf({
			text: lines.join('\n'),
			name: 'service.log',
			hints: LIVE_HINTS,
			css: ''
		}));

	$effect(() => {
		const id = current;
		if (id === LIVE) {
			lines = backlog(Date.now(), 40);
			untrack(showLive);
			return;
		}
		const example = exampleFromLink(ALL, id);
		if (!example) return;
		let stale = false;
		inBackground(
			loadExample(example).then((l) => {
				if (stale) return;
				doc = docOf({
					text: l.text,
					name: example.file,
					hints: parseHints(l.hints || '{}').hints,
					css: l.css
				});
			})
		);
		return () => {
			stale = true;
		};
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
			showLive();
		}, 1000);
		return () => clearInterval(timer);
	});

	/** Names the file as the reader would have it, without the number that orders the examples. */
	const fileName = $derived(doc?.name?.replace(/^\d+[-_ ]/, ''));
	const KB = new Intl.NumberFormat('en', {
		style: 'unit',
		unit: 'kilobyte',
		maximumFractionDigits: 0
	});
	const size = $derived(
		doc && KB.format(Math.max(1, new Blob([doc.text]).size / 1000))
	);
	/** Chooses the page or the text it was made from: the demo has no editor to show the text beside it. */
	let showText = $state(false);
	const LONG_LINE = 200;
	/** Holds what the file view showed last, kept while it fades out, not re-coloured on every live line then. */
	let lastTokens: Token[] = [];
	/** Colours the text, each line cut short: a sound inside the data is one line of 200,000 characters. */
	const tokens = $derived.by(() => {
		if (!showText || !doc) return lastTokens;
		lastTokens = jsonTokens(
			doc.text
				.split('\n')
				.map((l) => (l.length > LONG_LINE ? `${l.slice(0, LONG_LINE)}…` : l))
				.join('\n')
		);
		return lastTokens;
	});

	function onKeydown(e: KeyboardEvent, i: number) {
		const next = tabAfterKey(e.key, i, DEMOS.length);
		if (next === undefined) return;
		e.preventDefault();
		current = DEMOS[next].id;
		tabs[next]?.focus();
	}
</script>

<div class="demo-box">
	<div class="bar">
		<div
			role="tablist"
			aria-label="Examples"
			class="tabs"
		>
			{#each DEMOS as demo, i (demo.id)}
				<button
					bind:this={tabs[i]}
					role="tab"
					id="demo-tab-{demo.id}"
					aria-selected={current === demo.id}
					aria-controls="demo-panel"
					tabindex={current === demo.id ? 0 : -1}
					class="demo-tab"
					onclick={() => (current = demo.id)}
					onkeydown={(e) => onKeydown(e, i)}
				>
					{demo.label}
				</button>
			{/each}
		</div>
		{#if current === LIVE}
			<span class="aside status">
				{inView && pageShown ? 'A new line every second' : 'Paused'}
			</span>
		{:else}
			<a
				class="link aside"
				href="{resolve('/app')}?example={current}"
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
	>
		{#if fileName}
			<div class="file-bar">
				<IconFile class="file-icon" />
				<span class="file-name">{fileName}</span>
				<span class="file-size">· {size}</span>
				<button
					class="switch"
					aria-pressed={showText}
					onclick={() => (showText = !showText)}
				>
					{showText ? 'Show the page' : 'Show the file'}
				</button>
			</div>
		{/if}
		<!-- Both stay in place and cross-fade: the page keeps its sort and paging while the file shows. -->
		<div class="stage">
			<div
				class="demo layer"
				class:off={showText}
				inert={showText}
			>
				{#if doc}
					<Viewer {doc} />
				{/if}
			</div>
			<div
				class="layer"
				class:off={!showText}
				inert={!showText}
			>
				<pre class="text">{#each tokens as t, i (i)}{#if t.kind}<span
								class={t.kind}>{t.text}</span
							>{:else}{t.text}{/if}{/each}</pre>
			</div>
		</div>
	</div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.demo-box {
			overflow: hidden;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-xl);
			background-color: var(--color-surface);
			box-shadow: var(--shadow-sm);
		}
		.bar {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem;
			padding: 0.5rem 0.75rem;
			border-bottom: 1px solid var(--color-line);
		}
		.tabs {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem;
		}
		.demo-tab {
			padding: 0.375rem 0.75rem;
			border-radius: var(--radius-md);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
			&[aria-selected='true'] {
				background-color: var(--color-accent-soft);
				font-weight: 500;
				color: var(--color-ink);
			}
			@media (hover: hover) {
				&:not([aria-selected='true']):hover {
					background-color: var(--color-tint);
					color: var(--color-ink);
				}
			}
		}
		.aside {
			margin-left: auto;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.status {
			color: var(--color-muted);
		}
		.file-bar {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			padding: 0.375rem 1rem;
			border-bottom: 1px solid var(--color-line-faint);
			background-color: var(--color-subtle);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.file-bar :global(.file-icon) {
			width: 1rem;
			height: 1rem;
			color: var(--color-muted);
		}
		.file-name {
			font-family: var(--font-mono);
		}
		.file-size {
			color: var(--color-muted);
		}
		.switch {
			margin-left: auto;
			padding: 0.125rem 0.5rem;
			border-radius: var(--radius-md);
			color: var(--color-accent);
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
				}
			}
		}
		.stage {
			position: relative;
			height: 44rem;
		}
		.layer {
			position: absolute;
			inset: 0;
			overflow: auto;
			transition-property: opacity, scale, filter;
			transition-duration: 300ms;
			transition-timing-function: cubic-bezier(0, 0, 0.2, 1);
			&.off {
				pointer-events: none;
				opacity: 0;
				scale: 0.98;
				filter: blur(8px);
			}
			@media (prefers-reduced-motion: reduce) {
				transition: none;
			}
		}
		.text {
			padding: 0.75rem 1rem;
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: 1.625;
			word-break: break-all;
			white-space: pre-wrap;
			color: var(--color-ink-soft);
		}
		.text .key {
			color: var(--color-accent-800);
		}
		:global([data-theme='dark']) .text .key {
			color: var(--color-accent-300);
		}
		.text .string {
			color: var(--color-syntax-string);
		}
		.text .number {
			color: var(--color-syntax-number);
		}
		.text .literal {
			color: var(--color-syntax-boolean);
		}
		.text .punct {
			color: var(--color-muted);
		}
		/* The viewer fills the window as a page of its own; in this box its brand line follows the document. */
		.demo :global(.au-root) {
			min-height: 0;
		}
	}
</style>
