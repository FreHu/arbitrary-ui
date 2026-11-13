<script lang="ts">
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import IconBlocks from '~icons/lucide/blocks';
	import IconChartColumn from '~icons/lucide/chart-column';
	import IconCode from '~icons/lucide/code';
	import IconDiff from '~icons/lucide/diff';
	import IconFileDown from '~icons/lucide/file-down';
	import IconGlobe from '~icons/lucide/globe';
	import IconListTree from '~icons/lucide/list-tree';
	import IconLock from '~icons/lucide/lock';
	import IconPuzzle from '~icons/lucide/puzzle';
	import IconSearch from '~icons/lucide/search';
	import IconSlidersHorizontal from '~icons/lucide/sliders-horizontal';
	import IconTable from '~icons/lucide/table';
	import IconTerminal from '~icons/lucide/terminal';
	import Logo from '@arbitrary-ui/viewer/render/Logo.svelte';
	import Demo from './Demo.svelte';

	const APP = resolve('/');
	const ABOUT = resolve('/about');
	const BUY =
		'mailto:frederik.hudak@gmail.com?subject=Arbitrary%20UI%20license';

	const FORMATS = [
		'JSON',
		'JSONC',
		'YAML',
		'XML',
		'CSV',
		'TSV',
		'JSON lines',
		'logfmt',
		'Access logs',
		'syslog',
		'Markdown',
		'Sound files'
	];

	const FEATURES = [
		{
			icon: IconTable,
			title: 'Tables you can work with',
			text: 'Sort, filter, group and total. Pin and resize columns, pull nested fields up as columns, page through 100,000 rows without a freeze.'
		},
		{
			icon: IconDiff,
			title: 'Comparisons',
			text: 'Open configs, translations or two exports together: one row per key, differences marked, lists matched by their IDs. Rules say which differences don’t count.'
		},
		{
			icon: IconChartColumn,
			title: 'Charts',
			text: 'Bars, stacked bars, lines over time, pies, box plots, histograms and scatter plots with their correlation, from the table you are looking at.'
		},
		{
			icon: IconSearch,
			title: 'Search everything',
			text: 'Every value in every table and section, with where it sits. Case and accents aside: “zofie” finds “Žofie”. Regular expressions too.'
		},
		{
			icon: IconListTree,
			title: 'Outline and structure',
			text: 'The data as written, when a guess is wrong, and a drawing of its shape: 100,000 orders become one box listing their fields and what each holds.'
		},
		{
			icon: IconFileDown,
			title: 'Export a page',
			text: 'One HTML file that still sorts and filters and opens offline, or a PDF. Masked fields stay masked, so a page made from real data can be shared.'
		},
		{
			icon: IconSlidersHorizontal,
			title: 'Hints beside the data',
			text: 'Labels, formats, currencies, colours and charts in a file next to the data (orders.hints.json), so the view travels with it. A JSON Schema is read and checked too.'
		},
		{
			icon: IconPuzzle,
			title: 'Plugins',
			text: 'Music comes built in: sounds play with a waveform, lyrics follow along, notes draw as a piano roll.'
		}
	];

	type Status = 'available' | 'soon';
	const SURFACES: {
		icon: typeof IconGlobe;
		title: string;
		status: Status;
		text: string;
		points: string[];
		opensApp?: boolean;
		/** Not released, but the examples at the top of this page are it at work. */
		showsDemo?: boolean;
	}[] = [
		{
			icon: IconGlobe,
			title: 'Web app',
			status: 'available',
			text: 'The data in an editor beside a live preview, your own files and folders in the sidebar, and an example library.',
			points: [
				'Works offline once installed, on a computer or a phone',
				'Opens folders and saves back to files in Chrome and Edge'
			],
			opensApp: true
		},
		{
			icon: IconBlocks,
			title: 'Browser extension',
			status: 'soon',
			text: 'The JSON a website loads, as tables, in the side panel or a DevTools tab. Old admin pages that fetch their grids from an API become searchable, sortable tables.',
			points: [
				'Asks for no site at install: reads a page only where you let it',
				'Captures each JSON and XML response; the page gets them unchanged'
			]
		},
		{
			icon: IconCode,
			title: 'VS Code extension',
			status: 'soon',
			text: 'A preview beside the editor that follows the active data file and the cursor in it, like the Markdown preview.',
			points: [
				'Alt+click in the preview selects the value in the editor',
				'Compare several files, or a whole folder'
			]
		},
		{
			icon: IconTerminal,
			title: 'Command line',
			status: 'soon',
			text: 'The same pages from a terminal, so a script or an agent can make them.',
			points: [
				'export: a data file as a page, with your hints, theme and a JSONPath selection',
				'diff: the differences as Markdown or a JSON Patch',
				'infer-schema: a JSON Schema written from the data, each rule with its evidence'
			]
		},
		{
			icon: IconCode,
			title: 'In your own page',
			status: 'soon',
			text: 'The viewer as one script and one tag, <arbitrary-ui>, in any web page, whatever it is built with.',
			points: [
				'Your page’s styles don’t reach into it, and its styles don’t leak out',
				'A licensee puts its own name under it, or none'
			],
			showsDemo: true
		}
	];
</script>

<svelte:head>
	<title>Arbitrary UI: any data file, as a page you can read</title>
	<meta
		name="description"
		content="Open JSON, YAML, CSV, XML, logs or markdown and get tables to sort and filter, charts, comparisons and formatted values. In your browser: nothing you open is uploaded."
	/>
	<meta
		property="og:title"
		content="Arbitrary UI"
	/>
	<meta
		property="og:description"
		content="Any data file, as a page you can read. Nothing you open is uploaded."
	/>
</svelte:head>

<div class="min-h-dvh bg-canvas text-ink">
	<header
		class="sticky top-0 z-10 border-b border-line bg-canvas/90 backdrop-blur"
	>
		<nav
			class="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3"
			aria-label="Sections"
		>
			<a
				href={ABOUT}
				class="flex items-center gap-2 font-semibold"
			>
				<Logo class="size-7 rounded-md" />Arbitrary UI
			</a>
			<div class="hidden gap-5 text-sm text-muted sm:flex">
				<a
					class="hover:text-ink"
					href="#features"
				>
					Features
				</a>
				<a
					class="hover:text-ink"
					href="#where"
				>
					Where it runs
				</a>
				<a
					class="hover:text-ink"
					href="#privacy"
				>
					Privacy
				</a>
				<a
					class="hover:text-ink"
					href="#pricing"
				>
					Pricing
				</a>
			</div>
			<a
				href={APP}
				class="ml-auto rounded-md bg-accent-solid px-3 py-1.5 text-sm font-medium text-on-accent"
			>
				Open the app
			</a>
		</nav>
	</header>

	<main>
		<section class="mx-auto max-w-6xl px-4 pt-16 pb-10 sm:pt-24">
			<h1
				class="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl"
			>
				Any data file, as a page you can read.
			</h1>
			<p class="mt-6 max-w-2xl text-lg text-pretty text-ink-soft">
				Paste or open JSON, YAML, CSV, XML, a log or markdown, and get tables to
				sort and filter, charts, comparisons and formatted values. Everything
				happens in your browser: nothing you open is uploaded.
			</p>
		</section>

		<section
			id="demo"
			class="mx-auto max-w-6xl scroll-mt-16 px-4 pb-20"
			aria-label="Live example"
		>
			{#if browser}
				<Demo />
			{:else}
				<div class="h-140 rounded-xl border border-line bg-surface"></div>
			{/if}
			<p class="mt-3 text-sm text-muted">
				The viewer itself, running in this page on the app’s own examples.
			</p>
		</section>

		<section class="border-y border-line bg-subtle">
			<div class="mx-auto max-w-6xl px-4 py-12">
				<h2 class="text-sm font-medium tracking-wide text-muted uppercase">
					What it reads
				</h2>
				<ul class="mt-4 flex flex-wrap gap-2">
					{#each FORMATS as format (format)}
						<li
							class="rounded-full border border-line bg-surface px-3 py-1 text-sm"
						>
							{format}
						</li>
					{/each}
				</ul>
				<p class="mt-4 max-w-3xl text-sm text-ink-soft">
					Values are recognised as they are: money, dates, sizes, durations,
					statuses, links, tokens, JSON inside a string. A column of ZIP codes
					stays text; numbers read as any language writes them.
				</p>
			</div>
		</section>

		<section
			id="features"
			class="mx-auto max-w-6xl scroll-mt-16 px-4 py-20"
		>
			<h2 class="text-3xl font-semibold tracking-tight">
				A layout that fits the data
			</h2>
			<p class="mt-3 max-w-2xl text-ink-soft">
				Lists of objects become tables, grids of numbers heatmaps, rows that
				link a “from” to a “to” graphs. Nothing to configure first.
			</p>
			<div class="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
				{#each FEATURES as f (f.title)}
					<div>
						<f.icon class="size-5 text-accent" />
						<h3 class="mt-3 font-medium">{f.title}</h3>
						<p class="mt-2 text-sm text-ink-soft">{f.text}</p>
					</div>
				{/each}
			</div>
		</section>

		<section
			id="where"
			class="scroll-mt-16 border-t border-line bg-subtle"
		>
			<div class="mx-auto max-w-6xl px-4 py-20">
				<h2 class="text-3xl font-semibold tracking-tight">
					Where you already look at data
				</h2>
				<p class="mt-3 max-w-2xl text-ink-soft">
					One viewer, rendered the same way everywhere: hints, themes and labels
					made in one place work in the others.
				</p>
				<div class="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
					{#each SURFACES as s (s.title)}
						<article
							class="flex flex-col rounded-xl border border-line bg-surface p-5"
						>
							<div class="flex items-center gap-3">
								<s.icon class="size-5 text-accent" />
								<h3 class="font-medium">{s.title}</h3>
								<span
									class="ml-auto rounded-full px-2 py-0.5 text-xs font-medium {s.status
									=== 'available'
										? 'bg-good-tint text-good-ink'
										: 'bg-tint text-muted'}"
								>
									{s.status === 'available' ? 'Available' : 'Coming soon'}
								</span>
							</div>
							<p class="mt-3 text-sm text-ink-soft">{s.text}</p>
							<ul class="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-soft">
								{#each s.points as p (p)}
									<li>{p}</li>
								{/each}
							</ul>
							{#if s.opensApp}
								<a
									href={APP}
									class="mt-auto pt-4 text-sm font-medium text-accent hover:underline"
								>
									Open the app
								</a>
							{:else if s.showsDemo}
								<a
									href="#demo"
									class="mt-auto pt-4 text-sm font-medium text-accent hover:underline"
								>
									See it working at the top of this page
								</a>
							{/if}
						</article>
					{/each}
				</div>
			</div>
		</section>

		<section
			id="privacy"
			class="mx-auto max-w-6xl scroll-mt-16 px-4 py-20"
		>
			<div class="grid gap-10 md:grid-cols-[1fr_2fr]">
				<div>
					<IconLock class="size-6 text-accent" />
					<h2 class="mt-3 text-3xl font-semibold tracking-tight">
						Your data stays on your machine
					</h2>
				</div>
				<ul class="space-y-4 text-ink-soft">
					<li>
						<strong class="text-ink">Nothing is uploaded.</strong>
						There is no server to send it to: files are read and rendered in the browser,
						and the installed app works offline.
					</li>
					<li>
						<strong class="text-ink">The browser enforces it.</strong>
						The page’s Content Security Policy lets it send nothing anywhere, so “nothing
						leaves” is a rule, not a promise.
					</li>
					<li>
						<strong class="text-ink">Opening a file fetches nothing.</strong>
						An image or sound the data links to on the web loads only when you ask,
						as loading one tells its site you opened the file.
					</li>
					<li>
						<strong class="text-ink">Ready for a security review.</strong>
						What each part asks for, what it reads and what leaves the machine is
						written down, part by part.
					</li>
				</ul>
			</div>
		</section>

		<section
			id="pricing"
			class="scroll-mt-16 border-t border-line bg-subtle"
		>
			<div class="mx-auto max-w-6xl px-4 py-20">
				<h2 class="text-3xl font-semibold tracking-tight">
					Free for people and small companies
				</h2>
				<div class="mt-10 grid gap-4 md:grid-cols-3">
					<article class="rounded-xl border border-line bg-surface p-5">
						<h3 class="font-medium">Personal and noncommercial</h3>
						<p class="mt-1 text-2xl font-semibold">Free</p>
						<p class="mt-3 text-sm text-ink-soft">
							Personal use, hobby projects and study. Charities, schools,
							research and public institutions too, whatever their size.
						</p>
					</article>
					<article class="rounded-xl border border-line bg-surface p-5">
						<h3 class="font-medium">Small companies</h3>
						<p class="mt-1 text-2xl font-semibold">Free</p>
						<p class="mt-3 text-sm text-ink-soft">
							Fewer than 100 people and under $1 million in revenue last year.
						</p>
					</article>
					<article class="rounded-xl border border-accent-line bg-surface p-5">
						<h3 class="font-medium">Companies</h3>
						<p class="mt-1 text-2xl font-semibold">Get in touch</p>
						<p class="mt-3 text-sm text-ink-soft">
							One license covers the whole company and every part: the web app,
							hosted by us or by you, both extensions, exported pages and the
							viewer in your internal tools. 30 days to evaluate first. Prices
							are still being set: write, and we’ll work one out with you.
						</p>
						<a
							href={BUY}
							class="mt-4 inline-block text-sm font-medium text-accent hover:underline"
						>
							Ask about a license
						</a>
					</article>
				</div>
			</div>
		</section>
	</main>

	<footer class="border-t border-line">
		<div
			class="mx-auto flex max-w-6xl flex-wrap gap-4 px-4 py-8 text-sm text-muted"
		>
			<span class="flex items-center gap-2">
				<Logo class="size-5 rounded" />Arbitrary UI
			</span>
			<a
				class="hover:text-ink"
				href={BUY}
			>
				Licensing
			</a>
		</div>
	</footer>
</div>
