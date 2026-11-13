<script lang="ts">
	import ContactLink from './ContactLink.svelte';
	import { browser } from '$app/env';
	import { resolve } from '$app/paths';
	import IconBlocks from '~icons/lucide/blocks';
	import IconCode from '~icons/lucide/code';
	import IconGlobe from '~icons/lucide/globe';
	import IconLock from '~icons/lucide/lock';
	import IconTerminal from '~icons/lucide/terminal';
	import Demo from './Demo.svelte';
	import PageMeta from './PageMeta.svelte';
	import SiteFooter from './SiteFooter.svelte';
	import Prose from './Prose.svelte';
	import SiteHeader from './SiteHeader.svelte';
	import { PREVIEW_IMAGE, SITE } from './site';

	const APP = resolve('/app');

	const DESCRIPTION =
		'Drop in JSON, YAML, CSV, XML or a log and read it like a page: tables that sort, charts, diffs. All in your browser. Your data never leaves it.';
	/** What the page is, for search engines that show apps as apps. */
	const STRUCTURED = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'SoftwareApplication',
		name: 'Arbitrary UI',
		url: SITE,
		image: PREVIEW_IMAGE,
		description: DESCRIPTION,
		applicationCategory: 'DeveloperApplication',
		operatingSystem: 'Any, in a web browser',
		offers: {
			'@type': 'Offer',
			price: '0',
			priceCurrency: 'USD'
		}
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

	/** The rebuttal to "an LLM reads the file for me", from the product strategy's comparison. */
	const AI = [
		{
			title: 'Four clicks beat a prompt.',
			text: 'Group by another column, chart it as something else: done before an AI has finished reading the request. And for a one-word change it often writes the whole page again.'
		},
		{
			title: 'Every row, every time.',
			text: 'On a big file an AI reads part of it, and sometimes says it read it all. Here code does the counting, over every row: the same file gives the same totals, every time.'
		},
		{
			title: 'You see the values, not a summary of them.',
			text: 'A chat answer asks you to trust it. Here every total opens to the rows it was counted from, and every value stands as the file has it.'
		},
		{
			title: 'Your file stays yours.',
			text: 'Asking an AI sends the data to its vendor, and maybe your company doesn’t allow that. Here nothing leaves the browser, and no account is needed.'
		},
		{
			title: 'Or use both.',
			text: 'An AI can drive it from the command line, a local model too if the data must stay in the building. It doesn’t write a page: to turn a bar chart into a pie, it changes `"chart": "bars"` to `"chart": "pie"` in the hints. The AI decides what to show; code does the counting and the drawing. Less for it to get wrong, less to pay for, and a mistake costs a wrong look, never a broken page.'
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
			text: 'One script, one tag: `<arbitrary-ui>`. Works in any page, whatever it’s built with.',
			points: [
				'Your styles stay out. Its styles stay in',
				'Licensed? Put your own name under it, or nothing'
			],
			showsDemo: true
		}
	];
</script>

<PageMeta
	title="Arbitrary UI: arbitrary input, reasonable output"
	description={DESCRIPTION}
	previewTitle="Arbitrary UI"
	previewDescription="Arbitrary input, reasonable output. Any data file, read like a page, in your browser."
	path=""
/>

<svelte:head>
	<!-- Data, not a script: the browser never runs it, so the CSP has nothing to allow. -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- a constant, with `<` escaped -->
	{@html STRUCTURED_TAG}
</svelte:head>

<div class="min-h-dvh bg-canvas text-ink">
	<SiteHeader
		links={[
			{
				route: '/',
				hash: 'where',
				label: 'Where it runs'
			},
			{
				route: '/',
				hash: 'privacy',
				label: 'Privacy'
			},
			{
				route: '/',
				hash: 'pricing',
				label: 'Pricing'
			},
			{ route: '/business', label: 'For companies' }
		]}
	/>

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
			id="ai"
			class="scroll-mt-16 border-t border-line"
		>
			<div class="mx-auto max-w-6xl px-4 py-20">
				<h2 class="text-3xl font-semibold tracking-tight">
					Why not just ask an AI?
				</h2>
				<p class="mt-3 max-w-2xl text-ink-soft">
					Do, for the one-off question. Then the second question comes, and the
					third, and someone else needs to read the same file.
				</p>
				<dl class="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">
					{#each AI as a (a.title)}
						<div>
							<dt class="text-lg font-medium">{a.title}</dt>
							<dd class="mt-2 text-ink-soft"><Prose text={a.text} /></dd>
						</div>
					{/each}
				</dl>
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
							<p class="mt-3 text-sm text-ink-soft"><Prose text={s.text} /></p>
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
						<div class="mt-4 flex flex-wrap gap-4 text-sm font-medium">
							<a
								href={resolve('/business')}
								class="text-accent hover:underline"
							>
								What a company gets
							</a>
							<ContactLink class="text-accent hover:underline">
								Write me
							</ContactLink>
						</div>
					</article>
				</div>
				<p class="mt-8 text-ink-soft">
					Using it for free and want to chip in anyway? You can
					<a
						href="https://github.com/sponsors/FreHu"
						class="text-accent hover:underline"
					>
						sponsor me on GitHub
					</a>
					, no strings attached.
				</p>
			</div>
		</section>
	</main>

	<SiteFooter />
</div>
