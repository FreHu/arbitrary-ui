<script lang="ts">
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import IconBlocks from '~icons/lucide/blocks';
	import IconCode from '~icons/lucide/code';
	import IconGlobe from '~icons/lucide/globe';
	import IconLock from '~icons/lucide/lock';
	import IconTerminal from '~icons/lucide/terminal';
	import Logo from '@arbitrary-ui/viewer/render/Logo.svelte';
	import Demo from './Demo.svelte';

	const APP = resolve('/app');
	const HOME = resolve('/');
	const BUY =
		'mailto:frederik.hudak@gmail.com?subject=Arbitrary%20UI%20license';

	/** The one address search engines and link previews should use; not arbitrary-ui.pages.dev. */
	const SITE = 'https://arbitrary-ui.idempotent.space/';
	const TITLE = 'Arbitrary UI: arbitrary input, reasonable output';
	const DESCRIPTION =
		'Drop in JSON, YAML, CSV, XML or a log and read it like a page: tables that sort, charts, diffs. All in your browser. Your data never leaves it.';
	/** Written by scripts/og-image.ts from this page. */
	const IMAGE = `${SITE}og.png`;
	/** What the page is, for search engines that show apps as apps. */
	const STRUCTURED = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'SoftwareApplication',
		name: 'Arbitrary UI',
		url: SITE,
		image: IMAGE,
		description: DESCRIPTION,
		applicationCategory: 'DeveloperApplication',
		operatingSystem: 'Any, in a web browser',
		offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
	}).replaceAll('<', '\\u003c');
	// Split: the closing tag written out would end this component's own script.
	const STRUCTURED_TAG = `<script type="application/ld+json">${STRUCTURED}<${'/'}script>`;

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
			text: 'Your data and a live page, side by side. Your folders in the sidebar. A pile of examples to play with.',
			points: [
				'Install it and it works offline, laptop or phone',
				'Opens folders and saves your files in Chrome and Edge'
			],
			opensApp: true
		},
		{
			icon: IconBlocks,
			title: 'Browser extension',
			status: 'soon',
			text: 'The JSON a website loads, as tables. That ancient admin page with the useless grid? Now it sorts, filters and searches.',
			points: [
				'Installs with access to no site. You turn it on where you want it',
				'Reads responses, never changes them'
			]
		},
		{
			icon: IconCode,
			title: 'VS Code extension',
			status: 'soon',
			text: 'A live preview next to your data file, like the Markdown preview. Move the cursor and the preview follows.',
			points: [
				'Alt+click a value to jump to it in the file',
				'Compare a few files, or a whole folder'
			]
		},
		{
			icon: IconTerminal,
			title: 'Command line',
			status: 'soon',
			text: 'Make pages from a script. Or let your agent make them.',
			points: [
				'export: any data file as a page, your hints and theme included',
				'diff: what changed, as Markdown or a JSON Patch',
				'infer-schema: a JSON Schema from your data, every rule with its evidence'
			]
		},
		{
			icon: IconCode,
			title: 'In your own page',
			status: 'soon',
			text: 'One script, one tag: <arbitrary-ui>. Works in any page, whatever it’s built with.',
			points: [
				'Your styles stay out. Its styles stay in',
				'Licensed? Put your own name under it, or nothing'
			],
			showsDemo: true
		}
	];
</script>

<svelte:head>
	<title>{TITLE}</title>
	<meta
		name="description"
		content={DESCRIPTION}
	/>
	<link
		rel="canonical"
		href={SITE}
	/>
	<meta
		property="og:type"
		content="website"
	/>
	<meta
		property="og:site_name"
		content="Arbitrary UI"
	/>
	<meta
		property="og:url"
		content={SITE}
	/>
	<meta
		property="og:title"
		content="Arbitrary UI"
	/>
	<meta
		property="og:description"
		content="Arbitrary input, reasonable output. Any data file, read like a page, in your browser."
	/>
	<meta
		property="og:image"
		content={IMAGE}
	/>
	<meta
		property="og:image:width"
		content="1200"
	/>
	<meta
		property="og:image:height"
		content="630"
	/>
	<meta
		property="og:image:alt"
		content="The Arbitrary UI page: its headline above a table of orders it made from a JSON file"
	/>
	<meta
		name="twitter:card"
		content="summary_large_image"
	/>
	<!-- Data, not a script: the browser never runs it, so the CSP has nothing to allow. -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- a constant, with `<` escaped -->
	{@html STRUCTURED_TAG}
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
				href={HOME}
				class="flex items-center gap-2 font-semibold"
			>
				<Logo class="size-7 rounded-md" />Arbitrary UI
			</a>
			<div class="hidden gap-5 text-sm text-muted sm:flex">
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
				Arbitrary input, reasonable output.
			</h1>
			<p class="mt-6 max-w-2xl text-lg text-pretty text-ink-soft">
				Drop in your data file and get a readable UI. In a split second, without
				code, and nothing leaves your machine.
			</p>
		</section>

		<section
			id="demo"
			class="mx-auto max-w-6xl scroll-mt-16 px-4 pb-20"
			aria-label="Live example"
		>
			<p class="mb-3 text-sm text-muted">
				This is an embed, not a screenshot. Click around. The full version has
				more examples, a full text editor and can be tried on your own files.
			</p>

			{#if browser}
				<Demo />
			{:else}
				<div class="h-196 rounded-xl border border-line bg-surface"></div>
			{/if}

			<div class="mt-10 grid gap-4">
				<h2 class="mt-3 text-3xl font-semibold tracking-tight">Works with</h2>
				<ul class="mt-4 flex flex-wrap gap-2">
					{#each FORMATS as format (format)}
						<li
							class="rounded-full border border-line bg-surface px-3 py-1 text-sm"
						>
							{format}
						</li>
					{/each}
				</ul>
			</div>
		</section>

		<section
			id="where"
			class="scroll-mt-16 border-t border-line bg-subtle"
		>
			<div class="mx-auto max-w-6xl px-4 py-20">
				<h2 class="text-3xl font-semibold tracking-tight">
					Wherever you need it
				</h2>
				<p class="mt-3 max-w-2xl text-ink-soft">
					Browser, phone, desktop, editor. Pick whichever works for you. And a
					CLI for your agent.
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
									You’ve already seen it working, up top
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
						Your data never leaves your machine.
					</h2>
				</div>
				<ul class="space-y-4 text-ink-soft">
					<li>
						<strong class="text-ink">Nothing gets uploaded.</strong>
						There’s no server to upload to. Your files are read right here, in the
						browser. Install it and it works offline.
					</li>
					<li>
						<strong class="text-ink">Enforced, not promised.</strong>
						The page’s Content Security Policy forbids it from sending your data anywhere,
						and your browser holds it to that.
					</li>
					<li>
						<strong class="text-ink">Opening a file fetches nothing.</strong>
						Loading an image the data links to tells its site you opened the file.
						So it waits until you ask.
					</li>
					<li>
						<strong class="text-ink">Security review? Bring it.</strong>
						What every part asks for, reads and sends is written down, part by part.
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
					Free for you. Free for small teams.
				</h2>
				<p class="mt-3 max-w-2xl text-ink-soft">
					Everything ships. There are no paid features and no hobbled free
					version: what you get for free is the whole thing.
				</p>
				<div class="mt-10 grid gap-4 md:grid-cols-3">
					<article class="rounded-xl border border-line bg-surface p-5">
						<h3 class="font-medium">Personal and nonprofit</h3>
						<p class="mt-1 text-2xl font-semibold">Free</p>
						<p class="mt-3 text-sm text-ink-soft">
							Side projects, study, tinkering. Charities, schools, research and
							public institutions too, whatever their size.
						</p>
					</article>
					<article class="rounded-xl border border-line bg-surface p-5">
						<h3 class="font-medium">Small companies</h3>
						<p class="mt-1 text-2xl font-semibold">Free</p>
						<p class="mt-3 text-sm text-ink-soft">
							Under 100 people and under $1 million in revenue last year. That’s
							it.
						</p>
					</article>
					<article class="rounded-xl border border-accent-line bg-surface p-5">
						<h3 class="font-medium">Bigger companies</h3>
						<p class="mt-1 text-2xl font-semibold">Let’s talk</p>
						<p class="mt-3 text-sm text-ink-soft">
							One license for the whole company and every part: the web app,
							hosted or on your own servers, both extensions, exported pages,
							the viewer in your internal tools. Try it free for 30 days. I’m
							still setting prices, so write me and we’ll find one that works.
						</p>
						<a
							href={BUY}
							class="mt-4 inline-block text-sm font-medium text-accent hover:underline"
						>
							Write me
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
