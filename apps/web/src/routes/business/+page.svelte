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

	/** What a company stops paying for, in the people who'd otherwise do it. */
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

	const PILLARS = [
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
		},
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

	/** The short version of docs/security.md, each fact something the code does and a test holds. */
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

<div class="min-h-dvh bg-canvas text-ink">
	<SiteHeader
		links={[
			{
				route: '/business',
				hash: 'deploy',
				label: 'Deploy'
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
		<section class="mx-auto max-w-6xl px-4 pt-16 pb-16 sm:pt-24">
			<p class="text-sm font-medium tracking-wide text-accent uppercase">
				For companies
			</p>
			<h1
				class="mt-3 max-w-4xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl"
			>
				Every data file your company has, readable by everyone who needs it.
			</h1>
			<p class="mt-6 max-w-2xl text-lg text-pretty text-ink-soft">
				API responses, exports, configs, logs, test reports. Opened by the
				person who needs the answer, not the engineer who knows the format. On
				your servers, in your tools, in their language, and the data stays on
				the machine it’s on.
			</p>
			<div class="mt-8 flex flex-wrap gap-3">
				<ContactLink
					class="rounded-md bg-accent-solid px-4 py-2 font-medium text-on-accent"
				>
					Talk to me about a license
				</ContactLink>
				<a
					href={resolve('/')}
					class="rounded-md border border-line-strong px-4 py-2 font-medium hover:bg-tint"
				>
					See it working
				</a>
			</div>
		</section>

		<section class="border-y border-line bg-subtle">
			<div
				class="mx-auto grid max-w-6xl gap-x-8 gap-y-10 px-4 py-16 sm:grid-cols-2 lg:grid-cols-4"
			>
				{#each VALUE as v (v.title)}
					<div>
						<h2 class="font-medium">{v.title}</h2>
						<p class="mt-2 text-sm text-ink-soft">{v.text}</p>
					</div>
				{/each}
			</div>
		</section>

		<section
			id="deploy"
			class="mx-auto max-w-6xl scroll-mt-16 px-4 py-20"
		>
			<h2 class="text-3xl font-semibold tracking-tight">
				Fits how your company works
			</h2>
			<div class="mt-10 grid gap-4 md:grid-cols-2">
				{#each PILLARS as p (p.id)}
					<article
						id={p.id}
						class="scroll-mt-16 rounded-xl border border-line bg-surface p-6"
					>
						<div class="flex items-center gap-3">
							<p.icon class="size-5 text-accent" />
							<h3 class="text-lg font-medium">{p.title}</h3>
						</div>
						<p class="mt-2 text-ink">{p.lead}</p>
						<ul class="mt-4 list-disc space-y-2 pl-5 text-sm text-ink-soft">
							{#each p.points as point (point)}
								<li><Prose text={point} /></li>
							{/each}
						</ul>
					</article>
				{/each}
			</div>
		</section>

		<section
			id="security"
			class="scroll-mt-16 border-t border-line bg-subtle"
		>
			<div
				class="mx-auto grid max-w-6xl gap-10 px-4 py-20 md:grid-cols-[1fr_2fr]"
			>
				<div>
					<IconShieldCheck class="size-6 text-accent" />
					<h2 class="mt-3 text-3xl font-semibold tracking-tight">
						How it keeps your data yours
					</h2>
					<p class="mt-3 text-ink-soft">
						Not that you shouldn't do your own audit, but your security reviewer
						gets a full write-up, with the file behind each claim and the
						automation that check it still holds. Ask for it.
					</p>
				</div>
				<ul class="space-y-3">
					{#each SECURITY as fact (fact)}
						<li class="flex gap-3 text-ink-soft">
							<span
								class="mt-2 size-1.5 shrink-0 rounded-full bg-accent-solid"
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
			class="mx-auto max-w-6xl scroll-mt-16 px-4 py-20"
		>
			<h2 class="text-3xl font-semibold tracking-tight">Licensing</h2>
			<p class="mt-3 max-w-2xl text-ink-soft">
				Everything ships to everyone: no paid features, no hobbled free version.
				What a company pays for is the right to use it at work.
			</p>

			<div class="mt-10 grid gap-4 md:grid-cols-3">
				<article class="rounded-xl border border-line bg-surface p-5">
					<h3 class="font-medium">Personal and nonprofit</h3>
					<p class="mt-1 text-2xl font-semibold">Free</p>
					<p class="mt-3 text-sm text-ink-soft">
						Personal use, study, hobby projects. Charities, schools, research
						and public institutions, whatever their size.
					</p>
				</article>
				<article class="rounded-xl border border-line bg-surface p-5">
					<h3 class="font-medium">Small companies</h3>
					<p class="mt-1 text-2xl font-semibold">Free</p>
					<p class="mt-3 text-sm text-ink-soft">
						Fewer than 100 people and under $1 million in revenue last year.
						Outgrow that and you have 128 days before you need a license.
					</p>
				</article>
				<article class="rounded-xl border border-accent-line bg-surface p-5">
					<h3 class="font-medium">Company license</h3>
					<p class="mt-1 text-2xl font-semibold">By company size</p>
					<p class="mt-3 text-sm text-ink-soft">
						Every other company that uses it at work. One license covers every
						part: the web app, hosted or on your own servers, both extensions,
						exported pages shared inside the company, and the viewer built into
						your internal tools.
					</p>
				</article>
			</div>

			<div class="mt-10 grid gap-10 lg:grid-cols-[3fr_2fr]">
				<div class="overflow-hidden rounded-xl border border-line">
					<table class="w-full text-left text-sm">
						<caption class="sr-only">
							Company license prices by company size
						</caption>
						<thead class="bg-subtle text-muted">
							<tr>
								<th class="px-4 py-2 font-medium">People in the company</th>
								<th class="px-4 py-2 font-medium">Yearly</th>
								<th class="px-4 py-2 font-medium">Perpetual</th>
							</tr>
						</thead>
						<tbody>
							{#each SIZES as size (size)}
								<tr class="border-t border-line-faint">
									<td class="px-4 py-2">{size}</td>
									<td class="px-4 py-2 text-muted">Ask</td>
									<td class="px-4 py-2 text-muted">Ask</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				<ul class="space-y-3 text-sm text-ink-soft">
					<li>
						<strong class="text-ink">Yearly:</strong>
						every version, new ones included, for as long as you renew.
					</li>
					<li>
						<strong class="text-ink">Perpetual:</strong>
						every version released in the 12 months after you buy, yours to keep for
						good.
					</li>
					<li>
						<strong class="text-ink">Try it first:</strong>
						any company may use it for 30 days before buying.
					</li>
					<li>
						<strong class="text-ink">Prices aren’t set yet.</strong>
						Write me with your company’s name and size, and we’ll find one that works.
					</li>
				</ul>
			</div>

			<div class="mt-12 rounded-xl border border-accent-line bg-surface p-6">
				<h3 class="text-lg font-medium">Let’s talk</h3>
				<p class="mt-2 max-w-2xl text-ink-soft">
					Tell me your company’s name and size, and what you’d use it for. I’ll
					answer with a price, the security write-up, and anything else your
					reviewers need.
				</p>
				<ContactLink
					class="mt-4 inline-block rounded-md bg-accent-solid px-4 py-2 font-medium text-on-accent"
				>
					Write me
				</ContactLink>
			</div>
		</section>
	</main>

	<SiteFooter />
</div>
