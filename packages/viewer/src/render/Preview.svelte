<script lang="ts">
	import type { Hints, Path } from '@arbitrary-ui/core/infer/hints';
	import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
	import { SvelteMap } from 'svelte/reactivity';
	import { styleParent } from './shadow';
	import { maskValue } from '@arbitrary-ui/core/infer/mask';
	import { normalize } from '@arbitrary-ui/core/infer/normalize';
	import { formatCount } from '@arbitrary-ui/core/infer/intl';
	import {
		selectedValue,
		type QueryError
	} from '@arbitrary-ui/core/infer/jsonpath';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { normalizeRefs } from '@arbitrary-ui/core/infer/refs';
	import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
	import { isOpenApi } from '@arbitrary-ui/core/infer/openapi';
	import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import {
		markOpenApi,
		newLayouts,
		setSettings,
		type LocalFile,
		type Paging,
		type WebMedia,
		type Reveal
	} from './context';
	import DocumentSearch from './DocumentSearch.svelte';
	import MaximizeButton from './MaximizeButton.svelte';
	import { maximize, onTop } from './maximize';
	import IconSprite from './IconSprite.svelte';
	import { SchemaCheck, type DocSource } from './schema-check.svelte';
	import { QuerySelect } from './query-select.svelte';
	import MarkdownDocument from './MarkdownDocument.svelte';
	import RenderFailed from './RenderFailed.svelte';
	import Value from './Value.svelte';

	let {
		value,
		path = [],
		hints = {},
		format = {},
		theme = '',
		css = '',
		reveal,
		schemaHints,
		schema,
		schemaFiles,
		source,
		markPaths = false,
		log = false,
		ownSearch = true,
		maximizable = true,
		localFile,
		webMedia,
		blocksWebMedia = false,
		paging,
		onviewedits,
		onlink,
		class: className = ''
	}: {
		value: unknown;
		/**
		 * Where `value` sits in the document it was selected from: hints, paths and `reveal` name it
		 * from there.
		 */
		path?: Path;
		hints?: Hints;
		format?: FormatOptions;
		/** A theme's CSS, applied before the file's own. */
		theme?: string;
		css?: string;
		/** A path to bring into view and flash. */
		reveal?: Reveal;
		/** What the document's JSON Schema says, under `hints`. */
		schemaHints?: Hints;
		/** The JSON Schema's text: values that break it are flagged, once a worker has checked them. */
		schema?: string;
		/** The files the schema's `$ref`s reach, by path from its folder. */
		schemaFiles?: Record<string, string>;
		/** Text that parses to `value` as bare JSON, when the host has it: the schema check copies that, not the value. */
		source?: DocSource;
		/**
		 * Values carry their path (`data-path`): for a host with the document's text, where Alt+click
		 * finds a value's place in it and `reveal` finds the value. Without text they are dead weight.
		 */
		markPaths?: boolean;
		/** The document was read as a log: no column starts hidden for being rare. */
		log?: boolean;
		/** The preview's own search box; off where its host finds across several views. */
		ownSearch?: boolean;
		/** A button fills the window with the document; off where the preview is all the window shows. */
		maximizable?: boolean;
		/** Reads files beside the data, so its relative links to sounds and images show them. */
		localFile?: LocalFile;
		/** The reader's choice to load images and sounds from the web, which the host keeps; unset, each asks. */
		webMedia?: WebMedia;
		/** The host's page loads nothing from the web (see ViewerHost.blocksWebMedia). */
		blocksWebMedia?: boolean;
		/** How the reader wants tables paged; unset, each starts with its own default and both controls. */
		paging?: Paging;
		/**
		 * What the reader changed in the tables (sort, filters, totals, grouping, columns…) against the hints, as edits
		 * to them, each time it changes: for a host that can write the hints to save the view.
		 */
		onviewedits?: (edits: HintEdit[]) => void;
		/** A link inside the document to a local file: the page opens it and says whether it did. */
		onlink?: (href: string) => boolean;
		/** On the preview's root: where a theme's background reaches. */
		class?: string;
	} = $props();

	/** The reader's heading for the whole document, whatever the data holds. */
	const heading = $derived(hints.$?.heading?.trim());

	/** The select hint's JSONPath query: only what it finds shows. */
	const query = $derived(
		value instanceof MarkdownDoc
			? undefined
			: hints.$?.select?.trim() || undefined
	);
	const querySelect = new QuerySelect();
	$effect(() => querySelect.run(value, query, source));
	$effect(() => () => querySelect.stop());

	/**
	 * What shows, and where it sits in the document. Several matches are a list with no place in
	 * it (`path` unset): paths inside it are the list's own.
	 */
	const shown = $derived.by(
		():
			| { value: unknown; path?: Path; count?: number }
			| { pending: true }
			| { error: QueryError }
			| { none: true } => {
			if (!query) return { value, path };
			const r = querySelect.result;
			if (r?.query !== query) return { pending: true };
			if ('error' in r.result) return { error: r.result.error };
			const { matches } = r.result;
			if (!matches.length) return { none: true };
			const within = matches.map((m) => ({ ...m, path: [...path, ...m.path] }));
			// Each of several masked by its path in the document, which the list no longer knows.
			const one = selectedValue(within, (m) =>
				maskValue(m.value, hints, m.path)
			);
			return { ...one, count: matches.length };
		}
	);
	const shownValue = $derived('value' in shown ? shown.value : undefined);
	const shownPath = $derived('value' in shown ? (shown.path ?? []) : []);
	/** Several matches: their list has no place in the document to point back to. */
	const listed = $derived('value' in shown && shown.path === undefined);

	// GraphQL connections and .NET `$values` wrappers become plain lists; `$ref`s resolve against
	// the result.
	const doc = $derived(
		shownValue instanceof MarkdownDoc
			? { value: shownValue as unknown, ids: new Map<string, unknown>() }
			: normalizeRefs(normalize(maskValue(shownValue, hints, shownPath)))
	);
	/** The field the value is, for what a field's name tells (`tags` as chips). */
	const key = $derived(
		typeof shownPath.at(-1) === 'string'
			? (shownPath.at(-1) as string)
			: undefined
	);
	/** Column layouts belong to one document; another starts with none. */
	const layouts = $derived.by(() => {
		void doc;
		return newLayouts();
	});

	/** The latest of the host's reveals and the document search's. */
	let revealed = $state.raw<Reveal>();
	$effect.pre(() => {
		if (reveal) revealed = reveal;
	});
	/** A value found by the search was chosen: values carry their paths from then on, to be found. */
	let searched = $state(false);
	function revealFound(path: Path) {
		searched = true;
		revealed = { path, seq: (revealed?.seq ?? 0) + 1 };
	}
	/** The source text describes the shown value only where masking and unwrapping changed nothing. */
	const searchSource = $derived(doc.value === value ? source : undefined);

	// The value as read, not as shown: the schema describes the file, wrappers and all.
	const check = new SchemaCheck();
	$effect(() => {
		if (value instanceof MarkdownDoc) check.run(undefined, undefined);
		else check.run(value, schema, schemaFiles, source);
	});
	$effect(() => () => check.stop());

	markOpenApi(() => isOpenApi(doc.value));
	setSettings({
		get layouts() {
			return layouts;
		},
		get hints() {
			return hints;
		},
		get format() {
			return format;
		},
		get root() {
			return doc.value;
		},
		get ids() {
			return doc.ids;
		},
		get reveal() {
			return listed ? undefined : revealed;
		},
		get schemaHints() {
			return schemaHints;
		},
		get schemaErrors() {
			return listed ? undefined : check.result;
		},
		get schemaVariants() {
			return check.variants;
		},
		get markPaths() {
			return (markPaths || searched) && !listed;
		},
		get log() {
			return log;
		},
		get webMedia() {
			return webMedia;
		},
		get blocksWebMedia() {
			return blocksWebMedia;
		},
		get paging() {
			return paging;
		},
		get localFile() {
			return localFile;
		},
		get viewEdits() {
			return onviewedits && viewEdits;
		}
	});

	/** Each table's edits, for Save view; a document's own, so another starts with none. */
	const viewEdits = new SvelteMap<object, readonly HintEdit[]>();
	$effect(() => onviewedits?.([...viewEdits.values()].flat()));

	let root: HTMLDivElement;

	const headingSlug = (text: string) =>
		text
			.trim()
			.toLowerCase()
			.replace(/[^\p{L}\p{N}\s-]/gu, '')
			.replace(/\s+/g, '-');

	/** A `#heading` link scrolls here; a link to a sibling file goes to the page, if it opens it. */
	function onAnchorClick(e: MouseEvent) {
		if (
			e.defaultPrevented
			|| e.button !== 0
			|| e.metaKey
			|| e.ctrlKey
			|| e.shiftKey
			|| e.altKey
		)
			return;
		const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
		if (!a || !root.contains(a)) return;
		const href = a.getAttribute('href') ?? '';
		if (href.startsWith('#')) {
			e.preventDefault();
			const fragment = decodeURIComponent(href.slice(1));
			let target: HTMLElement | null;
			try {
				target = root.querySelector<HTMLElement>(`#${CSS.escape(fragment)}`);
			} catch {
				target = null;
			}
			target ??=
				[...root.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')].find(
					(h) => headingSlug(h.textContent ?? '') === headingSlug(fragment)
				) ?? null;
			if (!target) return;
			target.setAttribute('tabindex', '-1');
			target.focus({ preventScroll: true });
			target.scrollIntoView({ block: 'start' });
			return;
		}
		if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) return;
		if (onlink?.(href)) e.preventDefault();
	}

	// A delegated listener, so the preview's root stays a plain element: a link is handled
	// wherever it is written, in a paragraph or a table cell.
	$effect(() => {
		const el = root;
		const handler = (e: MouseEvent) => onAnchorClick(e);
		el.addEventListener('click', handler);
		return () => el.removeEventListener('click', handler);
	});
	/** The whole document shown over the window (see maximize.ts); a table in it can lie over that. */
	let maximized = $state(false);

	/** The rendered element for the longest part of `path` there is one for. */
	function deepest(path: Path): HTMLElement | undefined {
		let best: HTMLElement | undefined;
		let bestLength = -1;
		for (const el of root.querySelectorAll<HTMLElement>('[data-path]')) {
			const p = JSON.parse(el.dataset.path!) as Path;
			if (p.length <= bestLength || p.length > path.length) continue;
			if (p.every((s, i) => String(s) === String(path[i])))
				[best, bestLength] = [el, p.length];
		}
		return best;
	}

	// Sections open and tables page level by level as each renders, so wait until the whole
	// path shows or a few frames pass, then scroll to the deepest part of it and flash it.
	$effect(() => {
		if (!revealed) return;
		const { path } = revealed;
		let frames = 0;
		let id = requestAnimationFrame(function step() {
			const el = deepest(path);
			const whole = el && JSON.parse(el.dataset.path!).length === path.length;
			if (!whole && ++frames < 20) {
				id = requestAnimationFrame(step);
				return;
			}
			if (!el) return;
			el.scrollIntoView({ block: 'center' });
			for (const old of root.querySelectorAll('.au-flash'))
				old.classList.remove('au-flash');
			// Restarts the animation when the same element flashes again.
			void el.offsetWidth;
			el.classList.add('au-flash');
		});
		return () => cancelAnimationFrame(id);
	});

	// The theme, then the file's own CSS: later in the page, so the file's wins a tie. Both are
	// nested under .au-root, so bare selectors only reach the preview. textContent (not
	// innerHTML) means a stray </style> can't escape into markup.
	$effect(() => {
		const sheets = (
			[
				['theme', theme],
				['custom', css]
			] as const
		)
			.filter(([, text]) => text.trim())
			.map(([kind, text]) => {
				const el = document.createElement('style');
				el.dataset.arbitraryUi = kind;
				el.textContent = `.au-root {\n${text}\n}`;
				styleParent(root).append(el);
				return el;
			});
		return () => sheets.forEach((el) => el.remove());
	});
</script>

{#snippet docTools()}
	<MaximizeButton
		{maximized}
		onclick={() => (maximized = !maximized)}
		label={t('document.maximize')}
		title={t('document.maximizeTitle')}
	/>
{/snippet}

<svelte:window
	onkeydown={(e) => {
		// Escape restores, unless something lies over the document (a table maximized in it) or
		// took the key already (a menu, the search).
		if (e.key !== 'Escape' || !maximized) return;
		if (e.defaultPrevented || !onTop(root)) return;
		if ((e.target as Element).closest?.('input, select, textarea')) return;
		e.preventDefault();
		maximized = false;
	}}
/>

<!-- Its own text colour, from the palette as a theme sets it here: inherited from the page, the
     colour would be resolved there, before the theme. -->
<div
	bind:this={root}
	class="au-root root {className}"
	lang={format.locale}
	use:maximize={maximized}
>
	{#if ownSearch}
		<DocumentSearch
			value={doc.value}
			source={searchSource}
			onreveal={revealFound}
			tools={maximizable ? docTools : undefined}
		/>
	{:else if maximizable}
		<div class="au-doc-tools doc-tools screen-only">
			{@render docTools()}
		</div>
	{/if}
	{#if heading}<h1 class="au-heading">{heading}</h1>{/if}
	{#if 'pending' in shown}
		<p class="au-select au-select-running note">
			{t('select.running', { query: query! })}
		</p>
	{:else if 'error' in shown}
		<p class="au-select au-select-error note error">
			{t('select.invalid', {
				query: query!,
				message: shown.error.message,
				at:
					shown.error.position === undefined
						? '?'
						: String(shown.error.position + 1)
			})}
		</p>
	{:else if 'none' in shown}
		<p class="au-select au-select-none note">
			{t('select.none', { query: query! })}
		</p>
	{:else if doc.value instanceof MarkdownDoc}
		<MarkdownDocument doc={doc.value} />
	{:else}
		{#if query && shown.count !== undefined}
			<p class="au-select au-select-caption note caption">
				{t('select.caption', {
					query,
					count: shown.count,
					n: formatCount(shown.count, format.locale)
				})}
			</p>
		{/if}
		{#if check.unchecked && !listed}
			<p class="au-schema-unchecked note error">
				{check.unchecked === 'lost'
					? t('schemaUnchecked.lost')
					: t('schemaUnchecked.reason', {
							message: check.unchecked.reason
						})}
			</p>
		{/if}
		<!-- The root's own failure (its shape, its plugin's check): each value below has its own. -->
		<svelte:boundary
			onerror={(e) => console.error('Showing the document failed:', e)}
		>
			<Value
				value={doc.value}
				path={shownPath}
				{key}
			/>
			{#snippet failed(error)}
				<RenderFailed
					value={doc.value}
					{error}
				/>
			{/snippet}
		</svelte:boundary>
	{/if}
	<IconSprite />
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.root {
			color: var(--color-ink);
		}
		.doc-tools {
			display: flex;
			justify-content: flex-end;
		}
		.note {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
			&.error {
				color: var(--color-bad);
			}
			&.caption {
				margin-bottom: 0.5rem;
			}
		}
		/* Where a jump from the editor landed. */
		:global(.au-flash) {
			animation: au-flash 1.6s ease-out;
		}
		@keyframes au-flash {
			from {
				box-shadow: 0 0 0 2px var(--color-accent-500);
				background-color: color-mix(
					in oklab,
					var(--color-accent-500) 18%,
					transparent
				);
			}
			to {
				box-shadow: 0 0 0 2px transparent;
			}
		}
	}
</style>
