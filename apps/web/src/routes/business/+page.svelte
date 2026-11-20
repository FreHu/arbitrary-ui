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
			title: 'Fewer “can you look at this JSON” tickets',
			text: 'Support reads the webhook payload. Finance reads the CSV export. QA reads the test report. Nobody waits for an engineer to translate.'
		},
		{
			title: 'No dashboards to build',
			text: 'Nobody writes a page to show a file, and nobody maintains it when the file changes. The view comes from the data, and a small hints file beside it when the defaults aren’t enough.'
		},
		{
			title: 'Made for the security review',
			text: 'No backend, no account, no upload. Your reviewer gets a document that names the file behind every claim.'
		},
		{
			title: 'Licensing without the hassle',
			text: 'No seats to count, no user list to keep, no audit of who opened what. Whoever needs it uses it.'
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
			lead: 'Run it inside your own network. It’s static files.',
			points: [
				'One build writes the whole web app as plain files. Any web server will do: no database, no backend, no container to babysit.',
				'Your hosting, your update schedule. Even the hosting provider drops out of the picture.',
				'Installed from your address, it works offline.'
			]
		},
		{
			id: 'embedding',
			icon: IconBlocks,
			title: 'Embedding',
			lead: 'Put the viewer in your own internal tools.',
			points: [
				'One script and one tag, `<arbitrary-ui>`, in any page: React, Angular, Vue or plain HTML.',
				'Your page’s styles don’t reach into it, and its styles don’t leak out.',
				'Your name under it, or nothing.',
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
				'The interface already ships in English, Czech, Slovak and Ukrainian, and can be extended easily.',
				'A localized UI is the easy thing. But you can localize the data too. A labels file beside the data can translate its fields in any language, so a German reader sees German column names.',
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
				'Every example, in light and dark, and every menu, dialog and search a reader opens, is checked against WCAG 2.2 A and AA with axe.',
				'A colour-blind safe theme meets WCAG 2.2 AA contrast for text and for every mark that carries meaning. Good and bad stay apart for readers who can’t tell red from green.',
				'User-defined themes are easy to add to adapt to your company branding or a specific accessibility need. They can sit beside the data or be bundled in your self-hosted build.',
				'Seamless keyboard navigation.',
				'Screen-reader friendly.'
			]
		}
	];

	/** Holds the short version of docs/security.md, each fact something the code does and a test holds. */
	const SECURITY = [
		'No backend, no account, no analytics. Files are read and shown in the browser.',
		'The page’s Content Security Policy forbids sending data to any other site.',
		'Opening a file fetches nothing. An image or sound the data links to loads only when the reader asks; loading it unasked is off by default, and a document can’t turn it on.',
		'The browser extension installs with access to no site. It reads a site only after a person grants it.',
		'The VS Code extension asks for nothing, and its preview can’t load anything from the web.',
		'An exported page is one self-contained file that fetches nothing. Masked fields are removed before it’s written, not hidden.',
		'Every build ships a CycloneDX SBOM and third-party notices.',
		'Self-hosted, nothing about your use reaches anyone else, not even the hosting provider.'
	];

	const SIZES = [
		'Fewer than 100 people, over the revenue limit',
		'100–499 people',
		'500–1,999 people',
		'2,000 people and more'
	];
</script>

<PageMeta
	title="Arbitrary UI for companies: self-hosted, embeddable, accessible"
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
				API responses, exports, configs, logs, test reports. Opened by the
				person who needs the answer, not the engineer who knows the format. On
				your servers, in your tools, in their language, and the data stays on
				the machine it’s on.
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
						automation that check it still holds. Ask for it.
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
				Everything ships to everyone: no paid features, no hobbled free version.
				What a company pays for is the right to use it at work.
			</p>

			<div class="site-plans">
				<article class="site-card">
					<h3 class="plan-title">Personal and nonprofit</h3>
					<p class="site-price">Free</p>
					<p class="site-card-text">
						Personal use, study, hobby projects. Charities, schools, research
						and public institutions, whatever their size.
					</p>
				</article>
				<article class="site-card">
					<h3 class="plan-title">Small companies</h3>
					<p class="site-price">Free</p>
					<p class="site-card-text">
						Fewer than 100 people and under $1 million in revenue last year.
						Outgrow that and you have 128 days before you need a license.
					</p>
				</article>
				<article class="site-card featured">
					<h3 class="plan-title">Company license</h3>
					<p class="site-price">By company size</p>
					<p class="site-card-text">
						Every other company that uses it at work. One license covers every
						part: the web app, hosted or on your own servers, both extensions,
						exported pages shared inside the company, and the viewer built into
						your internal tools.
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
								<th>Perpetual</th>
							</tr>
						</thead>
						<tbody>
							{#each SIZES as size (size)}
								<tr>
									<td>{size}</td>
									<td class="ask">Ask</td>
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
						<strong>Perpetual:</strong>
						every version released in the 12 months after you buy, yours to keep for
						good.
					</li>
					<li>
						<strong>Try it first:</strong>
						any company may use it for 30 days before buying.
					</li>
					<li>
						<strong>Prices aren’t set yet.</strong>
						Write me with your company’s name and size, and we’ll find one that works.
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
