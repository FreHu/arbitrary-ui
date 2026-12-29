<script lang="ts">
	// The privacy policy: what each part does with the reader's data. The stores link here. Every
	// claim is one docs/security.md makes about the code; change both together.
	import ContactLink from '../ContactLink.svelte';
	import PageMeta from '../PageMeta.svelte';
	import Prose from '../Prose.svelte';
	import SiteFooter from '../SiteFooter.svelte';
	import SiteHeader from '../SiteHeader.svelte';

	const UPDATED = '29 December 2026';

	type Part = { id: string; title: string; lead?: string; points: string[] };

	const PARTS: Part[] = [
		{
			id: 'web-app',
			title: 'The web app',
			lead: 'The web app is static files. Your browser downloads them once, and then the app runs in your browser.',
			points: [
				'Files you open are read in your browser and shown there. They are never uploaded. The page’s Content Security Policy blocks it from posting your data to any other site.',
				'What the app remembers stays in your browser: which files and folders you opened, the last text you pasted or typed, the text of the last file you opened where the browser can’t open it again, your settings, the sites you allowed to load media from, a short record of what you clicked before the page froze, the app’s own files so that it works offline, and a license key if you entered one. None of it is sent to me or anyone else. Clearing the site’s data in your browser removes all of it.',
				'Media that your data links to on the web (images, sounds, videos) loads only when you ask for it, or after you turn on loading it in the settings. Loading one tells that other site your IP address and that the file was opened, as any web image does.',
				'Cloudflare serves the site. Like the host of any website, it receives your IP address, your browser’s name and the address of each file requested, under its own privacy policy. I don’t receive individual request logs, only total visitor counts.'
			]
		},
		{
			id: 'browser-extension',
			title: 'The browser extension',
			lead: 'The extension shows the data a website loads, in the browser’s side panel or a DevTools tab.',
			points: [
				'It reads a page only when you ask it to: you click its button, choose its item in the right-click menu, or allow it on a site. It asks the browser for each site separately, or for every site only if you choose that.',
				'It reads the responses the page loads, the page’s own embedded data, and text or blocks you pick. It reads their contents only while its panel is open. With the panel closed, it notes only which responses loaded, until you leave the page.',
				'What it reads stays in that tab’s memory and in the panel. It is never saved to disk and never sent anywhere. Closing the tab or the panel discards it.',
				'It stores which tabs have a panel open, in the browser’s session storage, and your settings on your device.',
				'The use of information received from Chrome APIs adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements.'
			]
		},
		{
			id: 'vscode',
			title: 'The VS Code extension',
			lead: 'The extension shows the file open in your editor, and reads the files beside it that describe it.',
			points: [
				'It reads and writes only inside the workspace folder or the file’s own folder. It writes when you change a value, save a view, make a schema or create a file, and changes your VS Code settings when you answer “Always”.',
				'Your settings and display preferences are stored by VS Code. If you use Settings Sync, VS Code carries them to your other machines. No data from your files goes there.',
				'The extension sends none of your data. When a file names a JSON Schema on the web, it loads the schema from the sites VS Code’s own settings trust, and from any other site only after you agree. That tells the site the schema’s address, your IP address and the time. Turn off json.schemaDownload.enable to stop it. VS Code has its own telemetry, under Microsoft’s privacy statement and your VS Code settings.'
			]
		},
		{
			id: 'orca',
			title: 'The Orca plugin',
			lead: 'The plugin shows the file you open with it, in a frame that Orca isolates.',
			points: [
				'It reads the content of that file. A value you change goes into the open tab, and Orca saves the file when you save the tab.',
				'Orca stores the toolbar’s settings and the version What’s new last showed, on your device. No data from your files goes there.',
				'It makes no network requests, and media on the web never loads in it.'
			]
		},
		{
			id: 'deepseek-harness',
			title: 'The DeepSeek Harness plugin',
			lead: 'The plugin shows the files of the workspace your Session runs in.',
			points: [
				'It reads the files you open and the files beside them, through DeepSeek Harness’s file service. It writes when you change a value, rename a column or save a view, where DeepSeek Harness’s file policy allows it.',
				'The toolbar’s settings are stored in your browser. No data from your files goes there.',
				'The plugin sends none of your data. Media that your data links to on the web loads only when you ask for it, as in the web app.'
			]
		},
		{
			id: 'command-line',
			title: 'The command line',
			points: [
				'It reads the files you name and writes the page you ask for. It makes no network requests.'
			]
		},
		{
			id: 'license-keys',
			title: 'License keys',
			points: [
				'A license key holds the name of the company that bought it, the kind of license and its dates. It is checked on your device. No part of Arbitrary UI contacts a server to check it.'
			]
		},
		{
			id: 'stores',
			title: 'Stores and downloads',
			points: [
				'The Chrome Web Store, the VS Code Marketplace, Open VSX and npm handle installs and updates, each under its own privacy policy. From them I receive only totals, such as the number of installs.'
			]
		}
	];
</script>

<PageMeta
	title="Privacy policy: Arbitrary UI"
	description="Arbitrary UI collects nothing: your files never leave your device, and there are no analytics or telemetry. What each part reads, and what it stores."
	previewTitle="Arbitrary UI's privacy policy"
	previewDescription="Your files never leave your device. No account, no analytics, no telemetry."
	path="privacy"
/>

<div class="site-page">
	<SiteHeader
		links={[
			{ route: '/', label: 'Home' },
			{ route: '/business', label: 'For companies' }
		]}
	/>
	<main class="site-section policy">
		<h1 class="site-title">Privacy policy</h1>
		<p class="site-intro">
			Arbitrary UI shows data files as readable pages. It comes as a web app, a
			VS Code extension, a browser extension, a command-line tool, and plugins
			for Orca and DeepSeek Harness. This page says what each of them does with
			your data.
		</p>
		<p class="updated">Last updated {UPDATED}</p>

		<section aria-labelledby="short">
			<h2
				id="short"
				class="part-title"
			>
				In short
			</h2>
			<ul class="site-points">
				<li>
					<strong>Your files never leave your device.</strong> Arbitrary UI has
					no server that receives data, no account and no sign-in.
				</li>
				<li>
					<strong>No analytics, no telemetry, no tracking.</strong> No part of
					Arbitrary UI reports how you use it.
				</li>
				<li>
					<strong>Nothing is sold or shared</strong>, because nothing is
					collected.
				</li>
			</ul>
		</section>

		<section aria-labelledby="responsible">
			<h2
				id="responsible"
				class="part-title"
			>
				Who is responsible
			</h2>
			<p class="text">
				Frederik Hudák, software wolf; sole trader, Slovakia, IČO 55342698. I'm
				the data controller for Arbitrary UI. <ContactLink class="link">
					Write to me
				</ContactLink>.
			</p>
		</section>

		{#each PARTS as part (part.id)}
			<section aria-labelledby={part.id}>
				<h2
					id={part.id}
					class="part-title"
				>
					{part.title}
				</h2>
				{#if part.lead}<p class="text">{part.lead}</p>{/if}
				<ul class="site-points">
					{#each part.points as point (point)}<li>
							<Prose text={point} />
						</li>{/each}
				</ul>
			</section>
		{/each}

		<section aria-labelledby="writing">
			<h2
				id="writing"
				class="part-title"
			>
				When you write to me
			</h2>
			<p class="text">
				If you email me, I keep the email and your address to answer it, and for
				as long as the conversation or a license it concerns lasts.
			</p>
		</section>

		<section aria-labelledby="rights">
			<h2
				id="rights"
				class="part-title"
			>
				Your rights
			</h2>
			<p class="text">
				You can ask for a copy of what I hold about you, ask me to correct or
				delete it, restrict or object to how I use it, or receive it in a
				portable format: <ContactLink class="link">write to me</ContactLink>. If
				you think I've handled your data wrongly, you can complain to the Slovak
				supervisory authority, the
				<a
					class="link"
					href="https://dataprotection.gov.sk/"
					rel="noopener noreferrer"
				>
					Úrad na ochranu osobných údajov Slovenskej republiky
				</a>, or to the data protection authority where you live.
			</p>
		</section>

		<section aria-labelledby="changes">
			<h2
				id="changes"
				class="part-title"
			>
				Changes
			</h2>
			<p class="text">
				A change to this policy is published on this page with a new date.
			</p>
		</section>
	</main>
	<SiteFooter />
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.policy {
			max-width: 48rem;
			padding-top: 3rem;
		}
		.updated {
			margin-top: 1rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
		}
		.part-title {
			margin-top: 2.5rem;
			font-size: var(--text-xl);
			line-height: var(--text-xl--line-height);
			font-weight: 600;
		}
		.text {
			margin-top: 0.75rem;
			color: var(--color-ink-soft);
		}
		.site-points {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			margin-top: 0.75rem;
		}
		.policy :global(.link) {
			text-decoration-line: underline;
		}
	}
</style>
