<script lang="ts">
	import { resolve } from '$app/paths';
	import { exampleFromLink } from '@arbitrary-ui/core/examples';
	import { parseHints } from '@arbitrary-ui/core/infer/hints';
	import { examples, loadExample } from '@arbitrary-ui/examples';
	import { shippedExamples } from '@arbitrary-ui/shipped/examples';
	import Viewer from '@arbitrary-ui/viewer/Viewer.svelte';
	import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
	import { onMount, untrack } from 'svelte';
	import IconFile from '~icons/lucide/file';
	import { jsonTokens, type Token, type TokenKind } from './json-tokens';
	import { backlog, LIVE, logLine } from './live-log';

	/** The app's own examples by their link names, shown as the app shows them, and a log that grows. */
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

	/** The file as the reader would have it, without the number that orders the examples. */
	const fileName = $derived(doc?.name?.replace(/^\d+[-_ ]/, ''));
	const KB = new Intl.NumberFormat('en', {
		style: 'unit',
		unit: 'kilobyte',
		maximumFractionDigits: 0
	});
	const size = $derived(
		doc && KB.format(Math.max(1, new Blob([doc.text]).size / 1024))
	);
	/** The page or the text it was made from: the demo has no editor to show the text beside it. */
	let showText = $state(false);
	const LONG_LINE = 200;
	/** What the file view showed last: kept while it fades out, not re-coloured on every live line then. */
	let lastTokens: Token[] = [];
	/** The text, coloured, each line cut short: a sound inside the data is one line of 200,000 characters. */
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
	const TOKEN_CLASS: Record<TokenKind, string> = {
		key: 'text-accent-800 dark:text-accent-300',
		string: 'text-syntax-string',
		number: 'text-syntax-number',
		literal: 'text-syntax-boolean',
		punct: 'text-muted'
	};
	const LAYER =
		'absolute inset-0 overflow-auto transition duration-300 ease-out motion-reduce:transition-none';
	const SHOWN = 'opacity-100 scale-100 blur-none';
	const HIDDEN = 'pointer-events-none opacity-0 scale-[0.98] blur-sm';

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
			<div
				class="flex items-center gap-2 border-b border-line-faint bg-subtle px-4 py-1.5 text-sm"
			>
				<IconFile class="size-4 text-muted" />
				<span class="font-mono">{fileName}</span>
				<span class="text-muted">· {size}</span>
				<button
					class="ml-auto rounded-md px-2 py-0.5 text-accent hover:bg-tint"
					aria-pressed={showText}
					onclick={() => (showText = !showText)}
				>
					{showText ? 'Show the page' : 'Show the file'}
				</button>
			</div>
		{/if}
		<!-- Both stay in place and cross-fade: the page keeps its sort and paging while the file shows. -->
		<div class="relative h-176">
			<div
				class="demo {LAYER} {showText ? HIDDEN : SHOWN}"
				inert={showText}
			>
				{#if doc}
					<Viewer {doc} />
				{/if}
			</div>
			<div
				class="{LAYER} {showText ? SHOWN : HIDDEN}"
				inert={!showText}
			>
				<pre
					class="px-4 py-3 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-ink-soft">{#each tokens as t, i (i)}{#if t.kind}<span
								class={TOKEN_CLASS[
									t.kind
								]}>{t.text}</span>{:else}{t.text}{/if}{/each}</pre>
			</div>
		</div>
	</div>
</div>

<style>
	/* The viewer fills the window as a page of its own; in this box its brand line follows the document. */
	.demo :global(.au-root) {
		min-height: 0;
	}
</style>
