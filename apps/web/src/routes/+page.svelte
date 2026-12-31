<script lang="ts">
	import ContactLink from './ContactLink.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import FileDropTarget from '#web/FileDropTarget.svelte';
	import type { Drop } from '#web/workspace/drop.ts';

	import { inBackground } from './tag';
	import IconCode from '~icons/lucide/code';
	import IconGlobe from '~icons/lucide/globe';
	import IconTerminal from '~icons/lucide/terminal';
	import IconLock from '~icons/lucide/lock';
	import IconBlocks from '~icons/lucide/blocks';
	import IconPanelLeft from '~icons/lucide/panel-left';
	import IconMessage from '~icons/lucide/message-square';
	import IconPuzzle from '~icons/lucide/puzzle';
	import { onMount } from 'svelte';
	import { afterLoad, whenNear } from './watch';
	import Descent from './Descent.svelte';
	import HeroFrames from './HeroFrames.svelte';
	import PhonePictures from './PhonePictures.svelte';
	import SchemePicture from './SchemePicture.svelte';
	import { CHAT_PICTURE } from './chat-picture';
	import './house.css';
	import PageMeta from './PageMeta.svelte';
	import SiteFooter from './SiteFooter.svelte';
	import AuiDiff from './AuiDiff.svelte';
	import Prose from './Prose.svelte';
	import SiteHeader from './SiteHeader.svelte';
	import { PREVIEW_IMAGE, SITE } from './site';

	const APP = resolve('/app');
	/** Holds where the VS Code extension and the command line are published. */
	const VSCODE_MARKETPLACE =
		'https://marketplace.visualstudio.com/items?itemName=frehu.arbitrary-ui';
	const OPEN_VSX = 'https://open-vsx.org/extension/frehu/arbitrary-ui';
	const NPM = 'https://www.npmjs.com/package/arbitrary-ui';
	const CHROME_WEB_STORE =
		'https://chromewebstore.google.com/detail/arbitrary-ui/kdodmbhblhhlmfemnnealelcagfpmlal';
	const ORCA_DOC =
		'https://github.com/FreHu/arbitrary-ui/blob/main/docs/orca.md';
	const CHAT_DOC =
		'https://github.com/FreHu/arbitrary-ui/blob/main/docs/chat.md';
	const DSH_DOC = 'https://github.com/FreHu/arbitrary-ui/blob/main/docs/dsh.md';

	const GITHUB = 'https://github.com/FreHu/arbitrary-ui';
	const DESCRIPTION =
		'Arbitrary UI turns data files into interactive documents you can sort, chart and diff offline. Nothing uploaded. JSON, CSV, Parquet, Markdown and more.';
	/** Describes what the page is, for search engines that show apps as apps. */
	const STRUCTURED = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'SoftwareApplication',
		name: 'Arbitrary UI',
		url: SITE,
		image: PREVIEW_IMAGE,
		description: DESCRIPTION,
		applicationCategory: 'DeveloperApplication',
		operatingSystem: 'Web browser, Windows, macOS, Linux',
		codeRepository: GITHUB,
		sameAs: [GITHUB, CHROME_WEB_STORE, VSCODE_MARKETPLACE, OPEN_VSX, NPM],
		featureList: [
			'Interactive sortable, filterable, searchable tables',
			'Grouping, totals, summaries and synced charts',
			'Side-by-side file comparison and diffs',
			'Self-contained offline HTML export',
			'Runs locally in the browser with nothing uploaded'
		],
		offers: {
			'@type': 'Offer',
			price: '0',
			priceCurrency: 'USD'
		}
	}).replaceAll('<', '\\u003c');
	// Split: the closing tag written out would end this component's own script.
	const STRUCTURED_TAG = `<script type="application/ld+json">${STRUCTURED}<${'/'}script>`;

	/** Lists what the app reads, as docs/viewer.md's "What it reads" does. */
	const FORMATS = [
		'JSON',
		'JSONC',
		'JSON lines',
		'YAML',
		'TOML',
		'XML',
		'CSV',
		'TSV',
		'Excel workbooks',
		'Parquet',
		'Logs',
		'Images',
		'Audio files',
		'Video',
		'PDF'
	];

	/** Holds the rebuttal to "an LLM reads the file for me", from the product strategy's comparison. */
	const AI = [
		{
			title:
				'Is it not faster to make two clicks than wait for your agent to do it?',
			text: 'Grouping by another column or switching to a pie chart takes a click or two. An AI will take a minute, and it may rewrite the whole page to change one thing.'
		},
		{
			title: 'Did it count every row?',
			text: 'On a big file, an AI sometimes reads only part of it and doesn’t always say so. Or it writes code to do it. Each time.'
		},
		{
			title: 'Did you see the data, or a story about it?',
			text: 'An AI tells you what is in the file. Here you see it yourself: every value as the file has it, and behind every total the rows it came from.'
		},
		{
			title: 'Do you know where your data goes?',
			text: 'Sending a file to an AI hands it to the AI’s vendor, with every name, address and number in it. You may not want that. Here nothing leaves your device, and you don’t need an account.'
		},
		{
			title: 'Why not both?',
			// The answer to the section's question, and the longest: the grid's whole width.
			wide: true,
			// Shows the one-word change it describes, under it.
			diff: true,
			text: 'Your agent can drive Arbitrary UI from the command line, a local model too if the data can’t leave the building. It has much less work to do - instead of a whole page, it writes a small file to describe the shape of the results you want. Arbitrary UI does the counting and generates the page. An additional request is a small change to that file, not a new page. Less to get wrong, less waiting and fewer tokens to pay for. In Claude Desktop, it can also open the file right in your chat, for you to sort and edit.'
		}
	];

	/** Verifiable capabilities that separate Arbitrary UI from spreadsheets, single-format viewers and generated pages. */
	const DIFFERENCES = [
		{
			title: 'Zero-prep, any shape',
			text: 'Opens CSV, nested JSON, YAML, TOML, XML, Excel workbooks, Parquet, logs and markdown directly. No format conversion, no import wizard and no code.'
		},
		{
			title: 'Offline exports that stay interactive',
			text: 'Export a single HTML file with the data compressed inside. Whoever opens it can sort, filter, group, total and chart any column—no account, no server and no follow-up trip back to you.'
		},
		{
			title: 'Shows what’s written, flags what’s off',
			text: 'Keeps leading zeros, 19-digit IDs and date-like codes as written. Totals every row in its own code, warns on mixed currencies, guessed encodings and broken lines, and strips masked fields from every export and copy.'
		},
		{
			title: 'The view travels beside the data',
			text: 'Save sorts, filters, totals, labels and charts to a small `.aui.json` file next to your data. Save next week’s export over the old one, and it opens in the same view.'
		},
		{
			title: 'One viewer everywhere, zero backend',
			wide: true,
			text: 'The same viewer in the web app, VS Code, Chrome, the terminal, Orca, DeepSeek Harness and the `<arbitrary-ui>` tag. No server and no login, and the web app’s Content Security Policy blocks it from posting your data to any other site.'
		}
	];

	/**
	 * Holds the demo's module, asked for once the page has loaded or the reader nears it: its code
	 * and examples would otherwise share the first screen's bandwidth with the hero's pictures.
	 */
	let demo = $state<Promise<typeof import('./Demo.svelte')>>();

	/**
	 * Holds what takes files over into the app, once loaded. Asked for once the page runs, not with
	 * it: the core code it pulls in would share the first screen's bandwidth with the hero's
	 * picture. A click before it is in waits for it.
	 */
	type Handoff = typeof import('#web/workspace/drop.ts')
		& typeof import('#web/workspace/handover.ts');
	let handoff: Handoff | undefined;
	let loadingHandoff: Promise<Handoff> | undefined;
	const loadHandoff = () =>
		(loadingHandoff ??= Promise.all([
			import('#web/workspace/drop.ts'),
			import('#web/workspace/handover.ts')
		]).then(([drop, handover]) => (handoff = { ...drop, ...handover })));

	let demoSection: HTMLElement;
	onMount(() => {
		inBackground(loadHandoff());
		// After the load event, or sooner when the reader scrolls toward it: a phone's load event
		// waits for the descent's viewer.
		const loadDemo = () => {
			demo ??= import('./Demo.svelte');
		};
		const stopLoad = afterLoad(loadDemo);
		const stopNear = whenNear(demoSection, loadDemo);
		return () => {
			stopLoad();
			stopNear();
		};
	});

	/** Opens `drop` in the app, which takes it over in this same page. */
	async function openInApp(drop: Drop) {
		(await loadHandoff()).handOver(drop);
		await goto(APP);
	}

	/**
	 * Reads a drop in its own event, as it must. Before `handoff` is in, its files only, as the
	 * file picker's fallback takes them: a folder among them isn't read.
	 */
	function takeDropped(data: DataTransfer): Drop {
		if (handoff) return handoff.takeDrop(data, handoff.supported());
		return { kind: 'files', files: Array.from(data.files) };
	}

	let fileInput: HTMLInputElement;
	/** Asks for files right here, so the app opens with them, not on its home page. */
	async function openWorst(e: MouseEvent) {
		// A new tab or window gets the app's home page: the files can't follow it there.
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		const { supported, pickAsDrop } = await loadHandoff();
		if (!supported()) return fileInput.click();
		const drop = await pickAsDrop();
		if (drop) await openInApp(drop);
	}
</script>

<PageMeta
	title="Arbitrary UI — Interactive viewer for JSON, CSV, Parquet & more"
	description={DESCRIPTION}
	previewTitle="Arbitrary UI"
	previewDescription={DESCRIPTION}
	path=""
/>

<svelte:head>
	<!-- Data, not a script: the browser never runs it, so the CSP has nothing to allow. -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- a constant, with `<` escaped -->
	{@html STRUCTURED_TAG}
</svelte:head>

<!-- A file dropped anywhere opens in the app, as one dropped there does. -->
<FileDropTarget
	label="Drop it to open it in the app"
	ondrop={(data) => inBackground(openInApp(takeDropped(data)))}
/>

<div class="site-page house">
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
			<div>
				<h1 class="site-title title">
					Think of the worst <span class="file-word">file</span> you’ve ever had
					to deal with.
				</h1>
				<!-- Two whole sentences, one shown: a phone has nothing to drop. -->
				<!-- Controls and demos are kept out of search snippets; Google reads the mark on a div, span or section only. -->
				<div data-nosnippet>
					<p class="house-voice can-drop">
						Still have it? Open it here, or drop it anywhere on this page.
					</p>
					<p class="house-voice no-drop">Still have it? Open it here.</p>
				</div>
				<p class="site-intro">
					Arbitrary UI turns any data file into an interactive page: tables that
					sort, charts, comparisons. The file never leaves your device.
				</p>
				<div
					class="hero-actions"
					data-nosnippet
				>
					<!-- The link is where the app is; a click asks for the file right here. -->
					<a
						href={APP}
						class="primary-button"
						onclick={(e) => inBackground(openWorst(e))}
					>
						Open your worst file
					</a>
					<!-- Where the browser has no file picker that keeps files: read once, as the app does. -->
					<input
						bind:this={fileInput}
						type="file"
						multiple
						hidden
						onchange={(e) => {
							const input = e.currentTarget;
							const files = Array.from(input.files ?? []);
							input.value = '';
							if (files.length)
								inBackground(openInApp({ kind: 'files', files }));
						}}
					/>
					<!-- Into the story below, the demo after it: not past it. -->
					<a
						href="#descent"
						class="link"
					>
						Or watch one get that bad
					</a>
				</div>
			</div>
			<HeroFrames class="hero-frames" />
		</section>

		<!-- What it opens, before the story. -->
		<section
			class="site-band formats-band"
			aria-labelledby="formats-heading"
		>
			<div class="site-section formats">
				<h2
					id="formats-heading"
					class="site-heading"
				>
					Works with
				</h2>
				<ul class="format-list">
					{#each FORMATS as format (format)}
						<li class="format">
							{format}
						</li>
					{/each}
				</ul>
				<!-- Markdown holds the others: a line of its own, not one format among them. -->
				<p class="markdown-row">
					Data files, workbooks and images also show inside<span
						class="format wrapper"
					>
						Markdown
					</span>
				</p>
			</div>
		</section>

		<section
			id="different"
			class="ai"
		>
			<div class="site-section">
				<h2 class="site-heading">What sets it apart</h2>
				<p class="site-lead">
					Open any file locally and hand someone a report they can question on
					their own.
				</p>
				<dl class="answers">
					{#each DIFFERENCES as item (item.title)}
						<div class={{ wide: 'wide' in item }}>
							<dt class="answer-title">{item.title}</dt>
							<dd class="answer">
								<Prose text={item.text} />
							</dd>
						</div>
					{/each}
				</dl>
			</div>
		</section>

		<Descent />

		<section
			bind:this={demoSection}
			id="demo"
			class="site-section demo-section"
			data-nosnippet
		>
			<!-- Under the slogan above it, as its own next line: the story ends where the demo starts. -->
			<p class="demo-note">
				This is an embed, not a screenshot. Click around. The full version has
				more examples and a full text editor, and opens your own files.
			</p>

			<!-- Its room kept while it loads, so nothing under it moves. -->
			{#await demo}
				<div class="demo-placeholder"></div>
			{:then loaded}
				{#if loaded}
					<loaded.default />
				{:else}
					<div class="demo-placeholder"></div>
				{/if}
			{/await}
		</section>

		<section
			id="ai"
			class="ai"
		>
			<div class="site-section">
				<h2 class="site-heading">Why not just ask an AI?</h2>
				<p class="site-lead">
					For a one-off question, do. But questions about a file rarely come
					alone, and sooner or later someone else needs to read it too.
				</p>
				<dl class="answers">
					{#each AI as a (a.title)}
						<div class={{ wide: 'wide' in a }}>
							<dt class="answer-title">{a.title}</dt>
							<dd class="answer">
								<Prose text={a.text} />
								{#if 'diff' in a}<AuiDiff />{/if}
							</dd>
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
				<div class="where-intro">
					<div>
						<h2 class="site-heading">Wherever you need it</h2>
						<p class="site-lead">
							Browser, phone, desktop: the web app runs on all of them. Your
							editor, your terminal, your browser, your agent’s chat, Orca and
							DeepSeek Harness have one of their own, and so can your own page.
						</p>
					</div>
					<PhonePictures />
				</div>
				<div class="hosts">
					<article class="site-card surface">
						<div class="site-card-head">
							<IconGlobe />
							<h3 class="card-title">Web app</h3>
						</div>
						<p class="site-card-text">
							Drop a file or paste a snippet straight into your browser, with
							nothing to install.
						</p>
						<ul class="site-points points">
							<li>Works offline after your first visit, examples included</li>
							<li>
								Installs on desktop or phone, for an icon and a window of its
								own
							</li>
							<li>
								Keeps opened folders and saves back to disk in Chrome and Edge
							</li>
						</ul>
						<p class="host-links">
							<a
								href={APP}
								class="link surface-link"
							>
								Open the app
							</a>
							<a
								href="{resolve('/app')}?example=web-app"
								class="link surface-link"
							>
								See what it adds
							</a>
						</p>
					</article>
					<article class="site-card surface">
						<div class="site-card-head">
							<IconCode />
							<h3 class="card-title">VS Code</h3>
						</div>
						<p class="site-card-text">
							While you edit, a live preview follows every unsaved change beside
							your text.
						</p>
						<ul class="site-points points">
							<li>Alt+click jumps to text; clicking text jumps back</li>
							<li>Diff a changed CSV in Source Control as one table</li>
						</ul>
						<p class="host-links">
							<a
								href={VSCODE_MARKETPLACE}
								class="link surface-link"
							>
								Install from the Marketplace
							</a>
							<a
								href={OPEN_VSX}
								class="link surface-link"
							>
								Open VSX
							</a>
							<a
								href="{resolve('/app')}?example=vscode"
								class="link surface-link"
							>
								See what it adds
							</a>
						</p>
					</article>
					<article class="site-card surface">
						<div class="site-card-head">
							<IconTerminal />
							<h3 class="card-title">Command line</h3>
						</div>
						<p class="site-card-text">
							Turn a script's output or a CI test run into an offline page, or
							print exact totals as JSON for an agent.
						</p>
						<ul class="site-points points">
							<li>
								Counts every item for your agent, so it never adds them up
							</li>
							<li>Pipes from stdin and prints to stdout on Node 24+</li>
						</ul>
						<p class="host-links">
							<a
								href={NPM}
								class="link surface-link"
							>
								npm install -g arbitrary-ui
							</a>
							<a
								href="{resolve('/app')}?example=command-line"
								class="link surface-link"
							>
								See what it adds
							</a>
							<a
								href="{resolve('/app')}?example=github-pull-requests"
								class="link surface-link"
							>
								PR test reports
							</a>
						</p>
					</article>
					<article class="site-card surface">
						<div class="site-card-head">
							<IconPuzzle />
							<h3 class="card-title">Browser extension</h3>
						</div>
						<p class="site-card-text">
							Inspect the API response behind an admin table right in the side
							panel or DevTools, without copying a thing.
						</p>
						<ul class="site-points points">
							<li>No site access at install; reads a tab only when clicked</li>
							<li>
								Reads JSON-LD, meta tags, and app state embedded in the HTML
							</li>
						</ul>
						<p class="host-links">
							<a
								href={CHROME_WEB_STORE}
								class="link surface-link"
							>
								Install from the Chrome Web Store
							</a>
							<a
								href="{resolve('/app')}?example=browser-extension"
								class="link surface-link"
							>
								See what it adds
							</a>
						</p>
					</article>
					<article class="site-card surface">
						<div class="site-card-head">
							<IconBlocks />
							<h3 class="card-title">In your own page</h3>
						</div>
						<p class="site-card-text">
							One <code>&lt;arbitrary-ui&gt;</code> tag embeds this viewer in
							your admin panel, webhook inspector, or API console.
						</p>
						<ul class="site-points points">
							<li>Any framework or plain HTML; your styles stay out</li>
							<li>Put your own name under it with a license key</li>
						</ul>
						<p class="host-links">
							<a
								href="#demo"
								class="link surface-link"
							>
								See it above
							</a>
							<a
								href="{resolve('/app')}?example=in-your-own-page"
								class="link surface-link"
							>
								See the setup
							</a>
						</p>
					</article>
					<article class="site-card surface">
						<div class="site-card-head">
							<IconPanelLeft />
							<h3 class="card-title">Orca and DeepSeek Harness</h3>
						</div>
						<p class="site-card-text">
							Open a file or agent report right inside an Orca or DeepSeek
							Harness tab, without switching apps.
						</p>
						<ul class="site-points points">
							<li>
								Orca isolates the file alone; text edits save with the tab
							</li>
							<li>
								DeepSeek Harness keeps aui files, workspace links, and Export
							</li>
						</ul>
						<p class="host-links">
							<a
								href={ORCA_DOC}
								class="link surface-link"
							>
								Install in Orca
							</a>
							<a
								href={DSH_DOC}
								class="link surface-link"
							>
								Install in DeepSeek Harness
							</a>
						</p>
					</article>
					<article class="site-card surface across">
						<div class="site-card-head">
							<IconMessage />
							<h3 class="card-title">Your agent’s chat</h3>
						</div>
						<p class="site-card-text">
							Ask Claude for a file, and it opens right in the conversation:
							sort it, filter it, fix a value. In Claude Desktop, and in Claude
							chats in Orca.
						</p>
						<ul class="site-points points">
							<li>
								Your agent only names the file; opening it here sends it none of
								what’s inside
							</li>
							<li>
								Save writes all your changes to the file at once, and tells your
								agent what changed
							</li>
						</ul>
						<p class="host-links">
							<a
								href={CHAT_DOC}
								class="link surface-link"
							>
								Set it up
							</a>
							<a
								href="{resolve('/app')}?example=agent-chat"
								class="link surface-link"
							>
								See what it adds
							</a>
						</p>
						<div class="chat-picture">
							<SchemePicture {...CHAT_PICTURE} />
						</div>
					</article>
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
						Your data never leaves your device.
					</h2>
				</div>
				<ul class="privacy-points">
					<li>
						<strong>Nothing gets uploaded.</strong>
						There’s no server to upload to. Your files are read right here, in
						the browser. After your first visit, it works offline too.
					</li>
					<li>
						<strong>Enforced, not promised.</strong>
						The page’s Content Security Policy blocks it from posting your data
						to any other site, and your browser holds it to that.
					</li>
					<li>
						<strong>Opening a file here fetches nothing.</strong>
						Loading an image the data links to tells its site you opened the
						file. So it waits until you ask.
					</li>
					<li>
						<strong>Security review? Bring it.</strong>
						What every part asks for, reads and sends is written down, part by
						part.
					</li>
				</ul>
			</div>
		</section>

		<section
			id="pricing"
			class="site-band"
		>
			<div class="site-section">
				<h2 class="site-heading">
					Free in your browser, your editor and the terminal. At work too.
				</h2>
				<p class="site-lead">
					Each of these is the whole viewer. There are no paid features and no
					gutted free version.
				</p>
				<div class="site-plans">
					<article class="site-card">
						<h3 class="card-title">Using it</h3>
						<p class="site-price">Free</p>
						<p class="site-card-text">
							The web app on this site, both extensions, the Orca and DeepSeek
							Harness plugins, the command line tool and the pages they export.
							For anyone and any purpose, companies included, in scripts and CI
							too. That’s it.
						</p>
					</article>
					<article class="site-card featured">
						<h3 class="card-title">Building on it</h3>
						<p class="site-price">Let’s talk</p>
						<p class="site-card-text">
							A company hosting its own copy, or putting the viewer in its
							internal tools, needs a license. One covers the whole company.
							Personal and noncommercial projects build on it for free. I’m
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
					</a>, no strings attached.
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
			display: grid;
			gap: 2rem;
			align-items: center;
			padding-top: 3rem;
			/* Room under the buttons before the line that opens the descent. */
			padding-bottom: 3rem;
			@media (width >= 48rem) {
				grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
				padding-top: 4rem;
			}
		}
		.title {
			max-width: 40rem;
		}
		.hero-actions {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 1.25rem;
			margin-top: 2rem;
		}
		/* Dropping is mentioned only where a mouse can drag a file here. */
		.can-drop {
			@media not (hover: hover) {
				display: none;
			}
		}
		.no-drop {
			@media (hover: hover) {
				display: none;
			}
		}
		.hero :global(.hero-frames) {
			max-width: 32rem;
			justify-self: center;
		}

		.demo-section {
			scroll-margin-top: 4rem;
			padding-top: 0;
		}
		.demo-note {
			margin-top: 0.75rem;
			margin-bottom: 0.75rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
		}
		.demo-placeholder {
			height: 49rem;
			border-radius: var(--radius-xl);
			background-color: var(--color-surface);
		}
		/* Three lines, centered: the heading, the formats, and Markdown under them, holding them all. */
		.formats {
			display: grid;
			justify-items: center;
			gap: 1rem;
			padding-block: 3rem;
			text-align: center;
		}
		/* Narrow enough to break into two even lines, none left alone on the last. */
		.format-list {
			display: flex;
			flex-wrap: wrap;
			justify-content: center;
			gap: 0.5rem;
			max-width: 38rem;
		}
		.format {
			padding: 0.25rem 0.75rem;
			border: 1px solid var(--color-line);
			border-radius: 9999px;
			background-color: var(--color-surface);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			/* Markdown, which holds the others: in the accent's line. */
			&.wrapper {
				border-color: var(--color-accent-line);
				color: var(--color-ink);
				font-weight: 500;
			}
		}
		/* The words, then the Markdown badge on a line of its own under them. */
		.markdown-row {
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: 0.5rem;
			color: var(--color-ink-soft);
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
			& .wide {
				grid-column: 1 / -1;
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

		.surface {
			max-width: 36rem;
		}
		.card-title {
			font-weight: 500;
		}
		.points {
			margin-top: 0.75rem;
			& > li + li {
				margin-top: 0.25rem;
			}
		}
		.surface-link {
			display: inline-block;
			padding-top: 1rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			font-weight: 500;
		}
		/* The words, then the phones under them; beside them where there's room. */
		.where-intro {
			display: grid;
			gap: 2rem;
			@media (width >= 48rem) {
				grid-template-columns: minmax(0, 1fr) auto;
				align-items: center;
				gap: 3rem;
			}
		}
		/* The hosts in rows of three; one under another where narrow. */
		.hosts {
			display: grid;
			gap: 1rem;
			margin-top: 3rem;
			@media (width >= 56rem) {
				grid-template-columns: repeat(3, minmax(0, 1fr));
			}
			& > .site-card {
				display: flex;
				flex-direction: column;
			}
			/* A row of its own, under the rows of three. */
			& > .across {
				grid-column: 1 / -1;
				max-width: none;
				/* Its words on the left, its picture on the right; the picture last where narrow. */
				& > .chat-picture {
					margin-top: 1rem;
				}
				@media (width >= 56rem) {
					display: grid;
					grid-template-columns: 2fr 3fr;
					grid-template-rows: auto auto 1fr auto;
					column-gap: 3rem;
					& > :not(.chat-picture) {
						grid-column: 1;
					}
					& > .chat-picture {
						grid-area: 1 / 2 / span 4;
						margin-top: 0;
					}
				}
			}
		}
		/* A card's links at its foot, in a row. */
		.host-links {
			display: flex;
			flex-wrap: wrap;
			gap: 0.5rem 1.25rem;
			margin-top: auto;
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
