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
	/** Describes what the page is, for search engines that show apps as apps. */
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

	/** Holds the rebuttal to "an LLM reads the file for me", from the product strategy's comparison. */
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
		/** Says it is not released, but the examples at the top of this page are it at work. */
		showsDemo?: boolean;
	}[] = [
		{
			icon: IconGlobe,
			title: 'Web app',
			status: 'available',
			text: 'Your data and a live page, side by side. Your folders a click away on the home page. A pile of examples to play with.',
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

<div class="site-page">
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
		<section class="site-section hero">
			<h1 class="site-title title">Arbitrary input, reasonable output.</h1>
			<p class="site-intro">
				Drop in your data file and get a readable UI. In a split second, without
				code, and nothing leaves your machine.
			</p>
		</section>

		<section
			id="demo"
			class="site-section demo-section"
			aria-label="Live example"
		>
			<p class="demo-note">
				This is an embed, not a screenshot. Click around. The full version has
				more examples, a full text editor and can be tried on your own files.
			</p>

			{#if browser}
				<Demo />
			{:else}
				<div class="demo-placeholder"></div>
			{/if}

			<div class="formats">
				<h2 class="site-heading formats-heading">Works with</h2>
				<ul class="format-list">
					{#each FORMATS as format (format)}
						<li class="format">
							{format}
						</li>
					{/each}
				</ul>
			</div>
		</section>

		<section
			id="ai"
			class="ai"
		>
			<div class="site-section">
				<h2 class="site-heading">Why not just ask an AI?</h2>
				<p class="site-lead">
					Do, for the one-off question. Then the second question comes, and the
					third, and someone else needs to read the same file.
				</p>
				<dl class="answers">
					{#each AI as a (a.title)}
						<div>
							<dt class="answer-title">{a.title}</dt>
							<dd class="answer"><Prose text={a.text} /></dd>
						</div>
					{/each}
				</dl>
			</div>
		</section>

		<section
			id="where"
			class="site-band"
		>
			<div class="site-section">
				<h2 class="site-heading">Wherever you need it</h2>
				<p class="site-lead">
					Browser, phone, desktop, editor. Pick whichever works for you. And a
					CLI for your agent.
				</p>
				<div class="surfaces">
					{#each SURFACES as s (s.title)}
						<article class="site-card surface">
							<div class="site-card-head">
								<s.icon />
								<h3 class="card-title">{s.title}</h3>
								<span
									class="status"
									class:available={s.status === 'available'}
								>
									{s.status === 'available' ? 'Available' : 'Coming soon'}
								</span>
							</div>
							<p class="site-card-text"><Prose text={s.text} /></p>
							<ul class="site-points points">
								{#each s.points as p (p)}
									<li>{p}</li>
								{/each}
							</ul>
							{#if s.opensApp}
								<a
									href={APP}
									class="link surface-link"
								>
									Open the app
								</a>
							{:else if s.showsDemo}
								<a
									href="#demo"
									class="link surface-link"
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
			class="site-section privacy"
		>
			<div class="privacy-grid">
				<div>
					<IconLock class="privacy-icon" />
					<h2 class="site-heading privacy-heading">
						Your data never leaves your machine.
					</h2>
				</div>
				<ul class="privacy-points">
					<li>
						<strong>Nothing gets uploaded.</strong>
						There’s no server to upload to. Your files are read right here, in the
						browser. Install it and it works offline.
					</li>
					<li>
						<strong>Enforced, not promised.</strong>
						The page’s Content Security Policy forbids it from sending your data anywhere,
						and your browser holds it to that.
					</li>
					<li>
						<strong>Opening a file fetches nothing.</strong>
						Loading an image the data links to tells its site you opened the file.
						So it waits until you ask.
					</li>
					<li>
						<strong>Security review? Bring it.</strong>
						What every part asks for, reads and sends is written down, part by part.
					</li>
				</ul>
			</div>
		</section>

		<section
			id="pricing"
			class="site-band"
		>
			<div class="site-section">
				<h2 class="site-heading">Free for you. Free for small teams.</h2>
				<p class="site-lead">
					Everything ships. There are no paid features and no hobbled free
					version: what you get for free is the whole thing.
				</p>
				<div class="site-plans">
					<article class="site-card">
						<h3 class="card-title">Personal and nonprofit</h3>
						<p class="site-price">Free</p>
						<p class="site-card-text">
							Side projects, study, tinkering. Charities, schools, research and
							public institutions too, whatever their size.
						</p>
					</article>
					<article class="site-card">
						<h3 class="card-title">Small companies</h3>
						<p class="site-price">Free</p>
						<p class="site-card-text">
							Under 100 people and under $1 million in revenue last year. That’s
							it.
						</p>
					</article>
					<article class="site-card featured">
						<h3 class="card-title">Bigger companies</h3>
						<p class="site-price">Let’s talk</p>
						<p class="site-card-text">
							One license for the whole company and every part: the web app,
							hosted or on your own servers, both extensions, exported pages,
							the viewer in your internal tools. Try it free for 30 days. I’m
							still setting prices, so write me and we’ll find one that works.
						</p>
						<div class="plan-links">
							<a
								href={resolve('/business')}
								class="link"
							>
								What a company gets
							</a>
							<ContactLink class="link">Write me</ContactLink>
						</div>
					</article>
				</div>
				<p class="sponsor">
					Using it for free and want to chip in anyway? You can
					<a
						href="https://github.com/sponsors/FreHu"
						class="link"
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

<style>
	@layer reset, base, components;
	@layer components {
		.hero {
			padding-top: 4rem;
			padding-bottom: 2.5rem;
			@media (width >= 40rem) {
				padding-top: 6rem;
			}
		}
		.title {
			max-width: 48rem;
		}

		.demo-section {
			scroll-margin-top: 4rem;
			padding-top: 0;
		}
		.demo-note {
			margin-bottom: 0.75rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
		}
		.demo-placeholder {
			height: 49rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-xl);
			background-color: var(--color-surface);
		}
		.formats {
			display: grid;
			gap: 1rem;
			margin-top: 2.5rem;
		}
		.formats-heading {
			margin-top: 0.75rem;
		}
		.format-list {
			display: flex;
			flex-wrap: wrap;
			gap: 0.5rem;
			margin-top: 1rem;
		}
		.format {
			padding: 0.25rem 0.75rem;
			border: 1px solid var(--color-line);
			border-radius: 9999px;
			background-color: var(--color-surface);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}

		.ai {
			scroll-margin-top: 4rem;
			border-top: 1px solid var(--color-line);
		}
		.answers {
			display: grid;
			gap: 2rem 3rem;
			margin-top: 2.5rem;
			@media (width >= 48rem) {
				grid-template-columns: repeat(2, minmax(0, 1fr));
			}
		}
		.answer-title {
			font-size: var(--text-lg);
			line-height: var(--text-lg--line-height);
			font-weight: 500;
		}
		.answer {
			margin-top: 0.5rem;
			color: var(--color-ink-soft);
		}

		.surfaces {
			display: grid;
			gap: 1rem;
			margin-top: 2.5rem;
			@media (width >= 48rem) {
				grid-template-columns: repeat(2, minmax(0, 1fr));
			}
			@media (width >= 64rem) {
				grid-template-columns: repeat(3, minmax(0, 1fr));
			}
		}
		.surface {
			display: flex;
			flex-direction: column;
		}
		.card-title {
			font-weight: 500;
		}
		.status {
			margin-left: auto;
			padding: 0.125rem 0.5rem;
			border-radius: 9999px;
			background-color: var(--color-tint);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			font-weight: 500;
			color: var(--color-muted);
			&.available {
				background-color: var(--color-good-tint);
				color: var(--color-good-ink);
			}
		}
		.points {
			margin-top: 0.75rem;
			& > li + li {
				margin-top: 0.25rem;
			}
		}
		.surface-link {
			margin-top: auto;
			padding-top: 1rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			font-weight: 500;
		}

		.privacy {
			scroll-margin-top: 4rem;
		}
		.privacy-grid {
			display: grid;
			gap: 2.5rem;
			@media (width >= 48rem) {
				grid-template-columns: 1fr 2fr;
			}
		}
		.privacy-grid :global(.privacy-icon) {
			width: 1.5rem;
			height: 1.5rem;
			color: var(--color-accent);
		}
		.privacy-heading {
			margin-top: 0.75rem;
		}
		.privacy-points {
			color: var(--color-ink-soft);
			& > li + li {
				margin-top: 1rem;
			}
			& strong {
				color: var(--color-ink);
			}
		}

		.plan-links {
			display: flex;
			flex-wrap: wrap;
			gap: 1rem;
			margin-top: 1rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			font-weight: 500;
		}
		.sponsor {
			margin-top: 2rem;
			color: var(--color-ink-soft);
		}
	}
</style>
