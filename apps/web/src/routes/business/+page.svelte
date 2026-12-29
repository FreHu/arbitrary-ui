<script lang="ts">
	import ContactLink from '../ContactLink.svelte';
	import { resolve } from '$app/paths';
	import IconAccessibility from '~icons/lucide/accessibility';
	import IconBlocks from '~icons/lucide/blocks';
	import IconLanguages from '~icons/lucide/languages';
	import IconServer from '~icons/lucide/server';
	import IconShieldCheck from '~icons/lucide/shield-check';
	import PageMeta from '../PageMeta.svelte';
	import SiteFooter from '../SiteFooter.svelte';
	import Prose from '../Prose.svelte';
	import SiteHeader from '../SiteHeader.svelte';

	/** Lists what a company stops paying for, in the people who'd otherwise do it. */
	const VALUE = [
		{
			title: 'Fewer tools to do the same thing with a different file',
			text: 'Support reads the webhook payload. Finance reads the CSV export. QA reads the test report. Arbitrary UI handles them all equally.'
		},
		{
			title: 'Less to build',
			text: 'Nobody writes a page to show a file, and nobody maintains it when the file changes. The view comes from the data, and a small file beside it when the defaults aren’t enough.'
		},
		{
			title: 'Made for the security review',
			text: 'No backend, no account, no upload, no tracking. There’s no server holding your data to breach and no login to steal. Your reviewer gets a document that names the file behind every claim.'
		},
		{
			title: 'Licensing without the hassle',
			text: 'The web app, the extensions, the Orca and DeepSeek Harness plugins and the command line are free at any size. When you build on it, there are no seats to count, no user list to keep, no audit of who opened what.'
		}
	];

	type Pillar = {
		id: string;
		icon: typeof IconServer;
		title: string;
		lead: string;
		points: string[];
	};

	/** Lists where the viewer can run: the company's servers, the company's tools. */
	const PLACES: Pillar[] = [
		{
			id: 'self-hosting',
			icon: IconServer,
			title: 'Self-hosting',
			lead: 'Run it inside your own network.',
			points: [
				'Any web server will do: no database, no backend, no container to babysit.',
				'Your hosting, your update schedule. Even the hosting provider drops out of the picture.',
				'After the first visit, it even works offline.'
			]
		},
		{
			id: 'embedding',
			icon: IconBlocks,
			title: 'Embedding',
			lead: 'Put the viewer in your own internal tools.',
			points: [
				'One script and one tag, `<arbitrary-ui>`, in any page: React, Angular, Vue, Svelte or plain HTML.',
				'Your page’s styles don’t reach into it, and its styles don’t leak out.',
				'Your name under it, or no name at all.',
				'Building it into a product you sell or hand to your customers is a separate agreement. Ask.'
			]
		}
	];

	/** Lists who can read what it shows: readers in other languages, readers with other needs. */
	const READERS: Pillar[] = [
		{
			id: 'localization',
			icon: IconLanguages,
			title: 'Localization',
			lead: 'Each reader in their own language.',
			points: [
				'The interface already ships in multiple languages, and can be extended easily.',
				'A localized UI is the easy thing. But you can localize the data too. The aui file beside the data can name its fields in any language, so a German reader sees German column names.',
				'Numbers and dates are formatted the way the reader’s country writes them.',
				'Exports keep their language.'
			]
		},
		{
			id: 'accessibility',
			icon: IconAccessibility,
			title: 'Accessibility',
			lead: 'Checked by tests, not by hand once.',
			points: [
				'Automated checks against WCAG 2.2 A and AA with axe.',
				"A color-vision safe theme meets WCAG 2.2 AA contrast for text and for every mark that carries meaning. Good and bad stay apart for readers who can't tell red from green.",
				'User-defined themes are easy to add to adapt to your company branding or a specific accessibility need. They can sit beside the data or be bundled in your self-hosted build.',
				'Seamless keyboard navigation.',
				'Screen-reader friendly.'
			]
		}
	];

	/** Holds the short version of docs/security.md, each fact something the code does and a test holds. */
	const SECURITY = [
		'No backend, no account, no analytics. Files are read and shown on your device.',
		'The page’s Content Security Policy blocks it from posting your data to any other site.',
		'Opening a file in the web app fetches nothing. Media the data links to on the web loads only when the reader asks; loading it unasked is off by default, and a document can’t turn it on.',
		'The VS Code extension reads only the file shown and the files beside it, and sends none of them. It loads a JSON Schema a file names from the sites VS Code’s own settings trust, and from others only when the reader asks. Web media follows the rule above.',
		'The browser extension installs with access to no site. It reads a site only after a person grants it.',
		'An exported page is one self-contained file that fetches nothing. Masked fields are removed before the export is written, not hidden.',
		'Every build ships a CycloneDX SBOM and third-party notices.',
		'It can be self-hosted. Then your use reaches only your own servers, and the site of any web media a reader chooses to load.'
	];

	const SIZES = [
		'Fewer than 100 people',
		'100–499 people',
		'500–1,999 people',
		'2,000 people and more'
	];

	/** Links the standard contract a company license is sold under; what it buys goes on its cover page. */
	const CONTRACT =
		'https://commonpaper.com/standards/software-license-agreement/';
</script>

<PageMeta
	title="Arbitrary UI for companies — self-hosted & embeddable"
	description="Every data file readable by everyone who needs it. Self-host it, embed it in your internal tools, in your readers' languages. No backend, no upload."
	previewTitle="Arbitrary UI for companies"
	previewDescription="Every data file your company has, readable by everyone who needs it. Self-hosted, embeddable, and the data never leaves the machine."
	path="business"
/>

<div class="site-page">
	<SiteHeader
		links={[
			{ route: '/', label: 'Home' },
			{
				route: '/business',
				hash: 'where',
				label: 'Where it goes'
			},
			{
				route: '/business',
				hash: 'who',
				label: 'Who it thinks of'
			},
			{
				route: '/business',
				hash: 'security',
				label: 'Security'
			},
			{
				route: '/business',
				hash: 'licensing',
				label: 'Licensing'
			}
		]}
	/>

	<main>
		<section class="site-section hero">
			<p class="eyebrow">For companies</p>
			<h1 class="site-title title">
				Every data file your company has, readable by everyone who needs it.
			</h1>
			<p class="site-intro">
				API responses, exports, configs, logs, test reports. Understandable by
				the person who needs the answer, not the engineer who knows the format.
				On your servers, in your tools, in your language, and the data never
				leaves the reader’s device.
			</p>
			<div class="actions">
				<ContactLink class="primary-button">
					Talk to me about a license
				</ContactLink>
				<a
					href={resolve('/')}
					class="secondary-button see"
				>
					See it working
				</a>
			</div>
		</section>

		<section class="values-band">
			<div class="site-section values">
				{#each VALUE as v (v.title)}
					<div>
						<h2 class="value-title">{v.title}</h2>
						<p class="value-text">{v.text}</p>
					</div>
				{/each}
			</div>
		</section>

		{#snippet pillars(list: Pillar[])}
			<div class="pillars">
				{#each list as p (p.id)}
					<article
						id={p.id}
						class="site-card pillar"
					>
						<div class="site-card-head">
							<p.icon />
							<h3 class="pillar-title">{p.title}</h3>
						</div>
						<p class="pillar-lead">{p.lead}</p>
						<ul class="site-points pillar-points">
							{#each p.points as point (point)}
								<li><Prose text={point} /></li>
							{/each}
						</ul>
					</article>
				{/each}
			</div>
		{/snippet}

		<section
			id="where"
			class="site-section anchored"
		>
			<h2 class="site-heading">Where it goes</h2>
			{@render pillars(PLACES)}
		</section>

		<section
			id="who"
			class="anchored who"
		>
			<div class="site-section">
				<h2 class="site-heading">Who it thinks of</h2>
				{@render pillars(READERS)}
			</div>
		</section>

		<section
			id="security"
			class="site-band"
		>
			<div class="site-section security">
				<div>
					<IconShieldCheck class="security-icon" />
					<h2 class="site-heading security-heading">
						How it keeps your data yours
					</h2>
					<p class="security-text">
						Not that you shouldn't do your own audit, but your security reviewer
						gets a full write-up, with the file behind each claim and the
						automation that checks it still holds. Ask for it.
					</p>
				</div>
				<ul class="facts">
					{#each SECURITY as fact (fact)}
						<li class="fact">
							<span
								class="bullet"
								aria-hidden="true"
							></span>
							<span>{fact}</span>
						</li>
					{/each}
				</ul>
			</div>
		</section>

		<section
			id="licensing"
			class="site-section anchored"
		>
			<h2 class="site-heading">Licensing</h2>
			<p class="site-lead">
				The builds below are free for everyone, at work too, and each is the
				whole viewer: no paid features, no gutted free version. What a company
				pays for is building on it.
			</p>

			<div class="site-plans">
				<article class="site-card">
					<h3 class="plan-title">Using it</h3>
					<p class="site-price">Free</p>
					<p class="site-card-text">
						For everyone, companies of any size included: the web app on this
						site, both extensions, the Orca and DeepSeek Harness plugins, the
						command line tool, and the pages they export, shared with anyone.
						Scripts and CI too.
					</p>
				</article>
				<article class="site-card">
					<h3 class="plan-title">Noncommercial building</h3>
					<p class="site-price">Free</p>
					<p class="site-card-text">
						Personal and hobby projects, study. Charities, schools, research and
						public institutions, whatever their size. Under the PolyForm
						Noncommercial License.
					</p>
				</article>
				<article class="site-card featured">
					<h3 class="plan-title">Company license</h3>
					<p class="site-price">By company size</p>
					<p class="site-card-text">
						A company building on it. One license covers the whole company: the
						web app on your own servers, the viewer built into your internal
						tools, your name under it or none.
					</p>
				</article>
			</div>

			<div class="terms">
				<div class="prices">
					<table class="price-table">
						<caption class="sr-only">
							Company license prices by company size
						</caption>
						<thead>
							<tr>
								<th>People in the company</th>
								<th>Yearly</th>
							</tr>
						</thead>
						<tbody>
							{#each SIZES as size (size)}
								<tr>
									<td>{size}</td>
									<td class="ask">Ask</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				<ul class="term-list">
					<li>
						<strong>Yearly:</strong>
						every version, new ones included, for as long as you renew.
					</li>
					<li>
						<strong>The whole group:</strong>
						one license covers parent, subsidiary and sister companies. Count
						the people in the whole group on the day you buy or renew.
					</li>
					<li>
						<strong>A standard contract:</strong>
						Common Paper’s <a href={CONTRACT}>Software License Agreement</a>,
						with what you buy on its cover page.
					</li>
					<li>
						<strong>Prices aren’t set yet.</strong>
						Write me with your company’s name and size, and we’ll find one that
						works.
					</li>
				</ul>
			</div>

			<div class="site-card featured talk">
				<h3 class="talk-title">Let’s talk</h3>
				<p class="talk-text">
					Tell me your company’s name and size, and what you’d use it for. I’ll
					answer with a price, the security write-up, and anything else your
					reviewers need.
				</p>
				<ContactLink class="primary-button">Write me</ContactLink>
			</div>
		</section>
	</main>

	<SiteFooter />
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.anchored {
			scroll-margin-top: 4rem;
		}
		.who {
			border-top: 1px solid var(--color-line);
		}
		.hero {
			padding-block: 4rem;
			@media (width >= 40rem) {
				padding-top: 6rem;
			}
		}
		.eyebrow {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			font-weight: 500;
			letter-spacing: 0.025em;
			text-transform: uppercase;
			color: var(--color-accent);
		}
		.title {
			margin-top: 0.75rem;
			max-width: 56rem;
		}
		.actions {
			display: flex;
			flex-wrap: wrap;
			gap: 0.75rem;
			margin-top: 2rem;
		}
		/* ContactLink's element is its own: reached by the class given to it. */
		.actions :global(.primary-button),
		.see {
			padding: 0.5rem 1rem;
		}
		.see {
			border-color: var(--color-line-strong);
		}

		.values-band {
			border-block: 1px solid var(--color-line);
			background-color: var(--color-subtle);
		}
		.values {
			display: grid;
			gap: 2.5rem 2rem;
			padding-block: 4rem;
			@media (width >= 40rem) {
				grid-template-columns: repeat(2, minmax(0, 1fr));
			}
			@media (width >= 64rem) {
				grid-template-columns: repeat(4, minmax(0, 1fr));
			}
		}
		.value-title {
			font-weight: 500;
		}
		.value-text {
			margin-top: 0.5rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-ink-soft);
		}

		.pillars {
			display: grid;
			gap: 1rem;
			margin-top: 2.5rem;
			@media (width >= 48rem) {
				grid-template-columns: repeat(2, minmax(0, 1fr));
			}
		}
		.pillar {
			scroll-margin-top: 4rem;
			padding: 1.5rem;
		}
		.pillar-title,
		.talk-title {
			font-size: var(--text-lg);
			line-height: var(--text-lg--line-height);
			font-weight: 500;
		}
		.pillar-lead {
			margin-top: 0.5rem;
			color: var(--color-ink);
		}
		.pillar-points {
			margin-top: 1rem;
			& > li + li {
				margin-top: 0.5rem;
			}
		}

		.security {
			display: grid;
			gap: 2.5rem;
			@media (width >= 48rem) {
				grid-template-columns: 1fr 2fr;
			}
		}
		.security :global(.security-icon) {
			width: 1.5rem;
			height: 1.5rem;
			color: var(--color-accent);
		}
		.security-heading,
		.security-text {
			margin-top: 0.75rem;
		}
		.security-text {
			color: var(--color-ink-soft);
		}
		.facts > li + li {
			margin-top: 0.75rem;
		}
		.fact {
			display: flex;
			gap: 0.75rem;
			color: var(--color-ink-soft);
		}
		.bullet {
			flex-shrink: 0;
			width: 0.375rem;
			height: 0.375rem;
			margin-top: 0.5rem;
			border-radius: 9999px;
			background-color: var(--color-accent-solid);
		}

		.plan-title {
			font-weight: 500;
		}

		.terms {
			display: grid;
			gap: 2.5rem;
			margin-top: 2.5rem;
			@media (width >= 64rem) {
				grid-template-columns: 3fr 2fr;
			}
		}
		.prices {
			overflow: hidden;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-xl);
		}
		.price-table {
			width: 100%;
			text-align: left;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			& thead {
				background-color: var(--color-subtle);
				color: var(--color-muted);
			}
			& th {
				padding: 0.5rem 1rem;
				font-weight: 500;
			}
			& td {
				padding: 0.5rem 1rem;
			}
			& tbody tr {
				border-top: 1px solid var(--color-line-faint);
			}
		}
		.ask {
			color: var(--color-muted);
		}
		.term-list {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-ink-soft);
			& > li + li {
				margin-top: 0.75rem;
			}
			& strong {
				color: var(--color-ink);
			}
		}

		.talk {
			margin-top: 3rem;
			padding: 1.5rem;
		}
		.talk-text {
			margin-top: 0.5rem;
			max-width: 42rem;
			color: var(--color-ink-soft);
		}
		.talk :global(.primary-button) {
			display: inline-block;
			margin-top: 1rem;
			padding: 0.5rem 1rem;
		}
	}
</style>
