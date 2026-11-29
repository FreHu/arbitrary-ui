<script lang="ts">
	import { exampleFile } from '#web/example-files.ts';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { tabAfterKey } from '@arbitrary-ui/viewer/render/tab-keys';
	import { resolve } from '$app/paths';
	import { exampleFromLink } from '@arbitrary-ui/core/examples';
	import { examples, type Example } from '@arbitrary-ui/examples';
	import { shippedExamples } from '@arbitrary-ui/shipped/examples';
	import { onMount, untrack } from 'svelte';
	import CrossFade from './CrossFade.svelte';
	import FileBar from './FileBar.svelte';
	import { jsonTokens, type Token } from './json-tokens';
	import { backlog, LIVE, logLine } from './live-log';
	import { loadTag, tagThemes, type TagTheme } from './tag';
	import TagView from './TagView.svelte';

	/**
	 * Describes what the demo hands the tag: a file, its options as an aui file's, its CSS; or the files
	 * of a folder example, which the tag compares itself.
	 */
	interface Shown {
		text: string;
		name?: string;
		options: object | string;
		css: string;
		files?: { name: string; text: string }[];
	}

	/** Reads an example's files as they are written, for the tag to read: nothing here parses them. */
	async function shown(e: Example): Promise<Shown> {
		const [text, options, css, files] = await Promise.all([
			e.load?.() ?? '',
			e.aui?.() ?? '{}',
			e.css?.() ?? '',
			e.files
				? Promise.all(
						Object.entries(e.files).map(async ([name, load]) => ({
							name,
							text: await load()
						}))
					)
				: undefined
		]);
		return { text, name: e.file, options, css, ...(files && { files }) };
	}

	/** Lists the app's own examples by their link names, shown as in the app, and a log that grows. */
	const DEMOS = [
		{ id: 'orders-with-nested-objects', label: 'Tables' },
		{ id: 'charts', label: 'Charts' },
		{ id: 'what-tools-get-wrong', label: 'What tools get wrong' },
		{ id: 'translations', label: 'Comparisons' },
		{ id: 'songs-and-notes', label: 'Songs and notes' },
		{ id: LIVE, label: 'Live data' }
	] as const;
	const ALL = examples(Object.values(shippedExamples).flat());
	/**
	 * Holds options that sort newest first, so a new line shows at the top and not on the last page; to the second, as
	 * lines arrive seconds apart; without the fields every line shares.
	 */
	const LIVE_OPTIONS = {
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
	};
	const LIVE_LINES = 300;

	let current = $state<(typeof DEMOS)[number]['id']>(DEMOS[0].id);
	/** Holds the built-in theme picked, as the tag's `theme` attribute takes it; empty is the default look. */
	let theme = $state('');
	/** Lists the tag's built-in themes, once its script has loaded. */
	let themes = $state<TagTheme[]>([]);
	let doc = $state.raw<Shown>();
	/** Holds the example on show, whose files beside it (a song, its lyrics) its page names. */
	let shownExample = $state.raw<(typeof ALL)[number]>();
	/** Reads a file the example names by its path, from the files beside it: the app's example folder, here. */
	const localFile = async (path: string) => exampleFile(shownExample, path);
	const tabs = $state<HTMLButtonElement[]>([]);
	let panel = $state<HTMLElement>();
	/** Tells whether the box is on screen and the page's tab shown: the live log only grows while someone can see it. */
	let inView = $state(false);
	let pageShown = $state(true);

	onMount(() => {
		inBackground(loadTag().then(() => (themes = tagThemes())));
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

	let lines: string[] = [];
	/**
	 * Hands the tag the log as it is. From the timer, not an effect over `lines`: an effect
	 * that writes `doc` makes Svelte walk everything that reads it, on every line.
	 */
	const showLive = () =>
		(doc = {
			text: lines.join('\n'),
			name: 'service.log',
			options: LIVE_OPTIONS,
			css: ''
		});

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
			shown(example).then((s) => {
				if (stale) return;
				shownExample = example;
				doc = s;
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
	/** Chooses the page or the text it was made from: the demo has no editor to show the text beside it. */
	let showText = $state(false);
	const LONG_LINE = 200;
	/** Holds what the file view showed last, kept while it fades out, not re-colored on every live line then. */
	let lastTokens: Token[] = [];
	/** Colors the text, each line cut short: a sound inside the data is one line of 200,000 characters. */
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
		<label class="theme">
			Theme
			<select bind:value={theme}>
				<option value="">Default</option>
				{#each themes as t (t.name)}
					<option
						value={t.name}
						title={t.description}
					>
						{t.label}
					</option>
				{/each}
			</select>
		</label>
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
			<FileBar
				name={fileName}
				bind:showText
			/>
		{/if}
		<!-- Both stay in place and cross-fade: the page keeps its sort and paging while the file shows. -->
		<div class="stage">
			<CrossFade {showText}>
				{#snippet page()}
					{#if doc}
						<TagView
							{...doc}
							{theme}
							{localFile}
						/>
					{/if}
				{/snippet}
				{#snippet file()}
					<pre class="text">{#each tokens as t, i (i)}{#if t.kind}<span
									class={t.kind}>{t.text}</span
								>{:else}{t.text}{/if}{/each}</pre>
				{/snippet}
			</CrossFade>
		</div>
	</div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.demo-box {
			overflow: hidden;
			border-radius: var(--radius-xl);
			background-color: var(--color-surface);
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
		.theme {
			display: flex;
			align-items: center;
			gap: 0.375rem;
			margin-left: auto;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
			select {
				padding: 0.25rem 0.5rem;
				border: 1px solid var(--color-line);
				border-radius: var(--radius-md);
				background-color: var(--color-surface);
				color: var(--color-ink);
			}
		}
		.aside {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.status {
			color: var(--color-muted);
		}
		.stage {
			height: 44rem;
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
			color: var(--color-key);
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
	}
</style>
