<script lang="ts">
	import IconArrowLeft from '~icons/lucide/arrow-left';
	import { onMount, type ComponentProps } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { baseName } from '@arbitrary-ui/core/input/file-name';
	import { pageTitle } from '@arbitrary-ui/viewer/export/page';
	import { activeElement } from '@arbitrary-ui/viewer/render/active-element';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import type { LocalFile } from '@arbitrary-ui/viewer/render/context';
	import ValueViewer from '@arbitrary-ui/viewer/ValueViewer.svelte';
	import Viewer from '@arbitrary-ui/viewer/Viewer.svelte';
	import { CarriedPages } from './carried-pages.svelte.ts';

	/**
	 * Shows the document an exported page was made of, or in its place a file the page carries, which a link in the
	 * document opens: with its own options, schema and CSS, under a line that leads back.
	 */
	let {
		title,
		read,
		paths,
		unlinked,
		...own
	}: Omit<
		ComponentProps<typeof ValueViewer>,
		'localFile' | 'openLink' | 'atHeading'
	> & {
		/** Names the page in its tab while its own document shows. */
		title: string;
		/** Reads a file the page carries. */
		read: LocalFile;
		/** Lists the links that show as words, by the text they are in (ExportedDoc.unlinked). */
		unlinked?: Record<string, string[]>;
		/** Lists the files the page carries, by their paths from the document's folder. */
		paths: () => string[];
	} = $props();

	// The page is written once: nothing it is given changes.
	// svelte-ignore state_referenced_locally
	const name = own.printedName ?? title;
	// svelte-ignore state_referenced_locally
	const pages = new CarriedPages({
		read,
		paths,
		unlinked,
		name,
		language: own.settings.language
	});
	onMount(() => pages.start());

	const current = $derived(pages.current);
	const file = $derived(current && baseName(current.path));
	/** Holds the file as it shows here: as the page shows its own document, and with nothing said that only its writer can mend. */
	const doc = $derived.by(() => {
		const shown = current?.shown.doc;
		if (!shown) return undefined;
		const s = own.settings;
		return {
			...shown,
			ownKeys: undefined,
			auiFiles: undefined,
			format: s.format,
			language: s.language,
			catalogs: s.catalogs,
			theme: s.theme,
			hostCss: s.hostCss,
			colorScheme: s.colorScheme,
			fonts: s.fonts,
			textSize: s.textSize,
			pageWidth: s.pageWidth,
			missing: s.missing,
			paging: s.paging,
			brand: s.brand,
			licensee: s.licensee,
			readWhole: () => inBackground(pages.readWhole())
		};
	});
	$effect(() => {
		document.title = file ? pageTitle(doc?.auiOptions ?? {}, file) : title;
	});

	let here = $state<HTMLElement>();
	// The link that opened it went with its text: the keyboard goes on from the file's name.
	$effect(() => {
		if (current?.from !== undefined && !current.heading)
			here?.focus({ preventScroll: true });
	});
</script>

{#if current && file}
	{const from = $derived(baseName(current.from ?? name))}
	<!-- Ctrl+F on this line is the file's search, which takes the key with the focus in the file or nowhere. -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<nav
		class="au-back screen-only"
		onkeydown={(e) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f')
				activeElement()?.blur();
		}}
	>
		<button
			type="button"
			aria-label={t('document.backTo', { file: from })}
			onclick={() => pages.back()}
		>
			<IconArrowLeft
				class="line-icon"
				aria-hidden="true"
			/>
			{from}
		</button>
		<span
			bind:this={here}
			class="here"
			tabindex="-1"
		>
			{file}
		</span>
	</nav>
	{#key current.path}
		<div class="carried">
			{#if doc}
				<Viewer
					{doc}
					host={{
						localFile: pages.localFile,
						openLink: pages.openLink,
						maskWarning: () => undefined
					}}
					atHeading={current.heading}
					printedName={file}
				/>
			{:else}
				<p
					class="unreadable"
					role="alert"
				>
					{current.shown.unreadable?.error}
				</p>
			{/if}
		</div>
	{/key}
{:else if !pages.starting}
	<ValueViewer
		{...own}
		localFile={pages.localFile}
		openLink={pages.openLink}
		atHeading={pages.heading}
	/>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.au-back {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			column-gap: 1rem;
			padding: 0.5rem 0.625rem 0;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			@media (width >= 48rem) {
				padding-inline: 1rem;
			}
			button {
				display: inline-flex;
				align-items: center;
				gap: 0.375rem;
				max-width: 100%;
				padding: 0.25rem 0;
				color: var(--color-accent);
				overflow-wrap: anywhere;
				text-align: start;
				cursor: pointer;
				@media (pointer: coarse) {
					min-height: 2.75rem;
				}
				&:hover {
					text-decoration: underline;
				}
			}
		}
		.here {
			min-width: 0;
			outline: none;
			font-weight: 600;
			overflow-wrap: anywhere;
		}
		/* The line above takes its height from the window. */
		.carried {
			--au-viewer-height: calc(100vh - 2.5rem);
			@media print {
				--au-viewer-height: 0;
			}
		}
		.unreadable {
			padding: 1rem;
			overflow-wrap: anywhere;
		}
	}
</style>
