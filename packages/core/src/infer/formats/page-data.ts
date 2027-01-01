// Reads the data an HTML page writes into itself: its JSON-LD, the responses SvelteKit's server fetched
// for it, Next.js' and Nuxt's page state, and the TanStack Query and Apollo caches inside those. The
// browser extension's side panel lists these beside the responses a page loads; the command line reads
// them from a saved page.
import { t } from '../../i18n/language.svelte';
import type { AuiOptions, Path } from '../aui';
import { isPlainObject, messageOf } from '../guards';
import { parseStrictJson, stringify } from '../json';
import { keepWritten } from '../values/written-digits';
import { nuxtPayload } from './nuxt-payload';
import { own, setOwn } from '../record';

/** Holds one of a page's JSON `<script>` blocks: its attributes as written (`type`, `id`, `data-url`…) and its text. */
export interface PageScript {
	attributes: Record<string, string>;
	text: string;
}

/** Holds the selector a page's data blocks are found by, in a browser or in a parsed page. */
export const SCRIPT_SELECTOR =
	'script[type="application/ld+json" i], script[type="application/json" i]';

/**
 * Holds what a page's markup says about it without showing it, as found in the page: its language,
 * every `<title>`, each `<meta>` with a name or property, and each `<link>` with a rel. Read by the
 * browser extension from the live page and by the command line from a saved one.
 */
export interface PageHead {
	lang?: string;
	titles: string[];
	metas: { name?: string; property?: string; content: string }[];
	links: { rel: string; href: string; hreflang?: string }[];
}

/**
 * Describes one thing a page carries, as a response would be listed: `method` names what it is
 * (`Page`, `JSON-LD`, `Next.js`, `Nuxt`, `Query`, `Apollo`, or `GET` for a fetch SvelteKit kept),
 * `text` is its data.
 */
export interface PageEntry {
	/** Says what it is; `broken-json-ld` is a JSON-LD block that isn't JSON, its text as written. */
	kind:
		| 'page'
		| 'json-ld'
		| 'broken-json-ld'
		| 'next'
		| 'nuxt'
		| 'query'
		| 'apollo'
		| 'fetched';
	method: string;
	url: string;
	status: number;
	text: string;
	/** Names a query by its key, short; `tooltip` holds the key written out whole. */
	label?: string;
	tooltip?: string;
	/**
	 * Holds why a `broken-json-ld` block isn't JSON, in the strict parser's words. The app's own
	 * reader forgives comments and trailing commas, which search engines don't.
	 */
	error?: string;
	/** Holds options for showing it: a field's description, shown on hover over its name. */
	options?: AuiOptions;
	/**
	 * Lists what is plainly so about its fields and worth knowing, each by the field's path in the
	 * entry's value: two titles, a canonical link to another address. Facts, never a verdict on a length.
	 */
	notes?: { path: Path; text: string }[];
}

/**
 * Lists the entries a page's JSON scripts give:
 * - its JSON-LD (schema.org data for search engines), as one entry, and each block of it that isn't
 *   JSON as its own: a search engine ignores such a block, and nothing on the page says so;
 * - each response SvelteKit's server fetched for the page (`data-sveltekit-fetched`), as the
 *   response it was;
 * - Next.js' page state (`__NEXT_DATA__`) as one entry, and each query in a TanStack Query cache
 *   in it as its own, named by its key;
 * - Nuxt's page state (`__NUXT_DATA__`) as one entry, read back from devalue's flattened form, and
 *   each `useAsyncData` or `useFetch` result in it as its own, named by its key;
 * - an Apollo cache in either state as its own entry, its objects linked by `__ref`.
 */
export function pageEntries(
	url: string,
	scripts: PageScript[],
	head?: PageHead
): PageEntry[] {
	const type = (s: PageScript) => s.attributes.type?.toLowerCase();
	const out: PageEntry[] = [];
	const entry = (
		kind: PageEntry['kind'],
		method: string,
		text: string,
		label?: string,
		tooltip?: string
	) =>
		out.push({
			kind,
			method,
			url,
			status: 200,
			text,
			...(label !== undefined && { label }),
			...(tooltip !== undefined && { tooltip })
		});
	const apollo = (state: unknown) => {
		for (const c of apolloCaches(state))
			entry('apollo', 'Apollo', stringify(c.cache), c.where || undefined);
	};
	const page = head && headEntry(url, head);
	if (page) out.push(page);
	out.push(
		...structuredEntries(
			url,
			scripts.filter((s) => type(s) === 'application/ld+json')
		)
	);
	for (const s of scripts) {
		if (type(s) !== 'application/json') continue;
		if ('data-sveltekit-fetched' in s.attributes) {
			const r = svelteKitFetched(s, url);
			if (r) out.push(r);
		} else if (s.attributes.id === '__NEXT_DATA__') {
			const state = parsed(s.text);
			if (state === undefined) continue;
			entry('next', 'Next.js', s.text.trim());
			for (const q of tanstackQueries(state))
				entry('query', 'Query', stringify(q.data), q.key, q.full);
			apollo(state);
		} else if (s.attributes.id === '__NUXT_DATA__') {
			const payload = nuxtPayload(s.text);
			if (!payload) continue;
			entry('nuxt', 'Nuxt', stringify(payload.state));
			for (const d of payload.data)
				if (d.value !== null)
					entry('query', 'Query', stringify(d.value), d.key, d.key);
			apollo(payload.state);
		}
	}
	return out;
}

/** Counts a text's characters as a person sees them: an emoji or an accented letter is one. */
function length(text: string): number {
	return [...new Intl.Segmenter().segment(text)].length;
}

/** Gives one value, or the list when the page wrote it more than once (two titles are worth seeing). */
const oneOrAll = (values: string[]) =>
	values.length === 1 ? values[0] : values;

/**
 * Makes the page's own metadata one entry, the `Page`: what a search engine or a shared link reads
 * from its markup, grouped as a person doing SEO looks for it. Lengths are stated, not judged; a
 * tooltip on their names says loosely what search results usually do. None when the head has none.
 */
export function headEntry(url: string, head: PageHead): PageEntry | undefined {
	const named = (name: string) =>
		head.metas
			.filter((m) => m.name?.toLowerCase() === name)
			.map((m) => m.content);
	const prefixed = (prefix: string, by: 'name' | 'property') => {
		const out: Record<string, unknown> = {};
		for (const m of head.metas) {
			const key = m[by]?.toLowerCase();
			if (!key?.startsWith(prefix)) continue;
			const short = key.slice(prefix.length);
			const had = own(out, short);
			setOwn(
				out,
				short,
				had === undefined
					? m.content
					: [...(Array.isArray(had) ? had : [had]), m.content]
			);
		}
		return Object.keys(out).length ? out : undefined;
	};
	const links = (rel: string) =>
		head.links.filter((l) => l.rel.toLowerCase().split(/\s+/).includes(rel));
	const titles = head.titles.map((t) => t.trim()).filter(Boolean);
	const descriptions = named('description');
	const keywords = named('keywords');
	const alternates = links('alternate').filter((l) => l.hreflang);
	const KNOWN = new Set([
		'description',
		'keywords',
		'robots',
		'googlebot',
		'viewport'
	]);
	const other: Record<string, string> = {};
	for (const m of head.metas)
		if (
			m.name
			&& !KNOWN.has(m.name.toLowerCase())
			&& !/^twitter:/i.test(m.name)
		)
			setOwn(other, m.name, m.content);
	const value: Record<string, unknown> = {
		...(titles.length && {
			title: oneOrAll(titles),
			titleLength: length(titles[0])
		}),
		...(descriptions.length && {
			description: oneOrAll(descriptions),
			descriptionLength: length(descriptions[0])
		}),
		...(head.lang && { language: head.lang }),
		...(links('canonical').length && {
			canonical: oneOrAll(links('canonical').map((l) => l.href))
		}),
		...(named('robots').length && { robots: oneOrAll(named('robots')) }),
		...(named('googlebot').length && {
			googlebot: oneOrAll(named('googlebot'))
		}),
		...(alternates.length && {
			alternates: alternates.map((l) => ({
				hreflang: l.hreflang,
				href: l.href
			}))
		}),
		...(prefixed('og:', 'property') && {
			openGraph: prefixed('og:', 'property')
		}),
		...(prefixed('twitter:', 'name') && {
			twitter: prefixed('twitter:', 'name')
		}),
		...(named('viewport').length && { viewport: named('viewport')[0] }),
		...(keywords.length && {
			keywords: keywords
				.flatMap((k) => k.split(','))
				.map((k) => k.trim())
				.filter(Boolean)
		}),
		...(Object.keys(other).length && { other })
	};
	if (!Object.keys(value).length) return undefined;
	const notes = headNotes(
		url,
		titles.length,
		descriptions.length,
		links('canonical').map((l) => l.href),
		alternates
	);
	return {
		kind: 'page',
		method: 'Page',
		url,
		status: 200,
		text: stringify(value, 2),
		...(notes.length && { notes }),
		options: {
			titleLength: { description: t('extension.titleLengthNote') },
			descriptionLength: { description: t('extension.descriptionLengthNote') },
			keywords: { description: t('extension.keywordsNote') }
		}
	};
}

/** Gives an address's origin and path, a trailing slash dropped, to tell two addresses of one page apart; none when it isn't a web address. */
function pageAddress(href: string, base?: string): string | undefined {
	try {
		const u = new URL(href, base);
		if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined;
		return u.origin + u.pathname.replace(/\/$/, '');
	} catch {
		return undefined;
	}
}

/**
 * Lists what is plainly so about the head and worth a mark beside the field: no title (on the entry
 * itself, path `[]`), a title, description or canonical link written more than once, a canonical link
 * to another address, language alternates that leave out the page itself or a default.
 */
function headNotes(
	url: string,
	titles: number,
	descriptions: number,
	canonicals: string[],
	alternates: { href: string; hreflang?: string }[]
): { path: Path; text: string }[] {
	const notes: { path: Path; text: string }[] = [];
	// A field that isn't there has no key to mark: the note is on the entry itself.
	if (!titles) notes.push({ path: [], text: t('extension.pageNoTitle') });
	if (titles > 1)
		notes.push({
			path: ['title'],
			text: t('extension.pageTitlesNote', { count: titles, n: String(titles) })
		});
	if (descriptions > 1)
		notes.push({
			path: ['description'],
			text: t('extension.pageDescriptionsNote', {
				count: descriptions,
				n: String(descriptions)
			})
		});
	const here = pageAddress(url);
	if (canonicals.length > 1)
		notes.push({
			path: ['canonical'],
			text: t('extension.pageCanonicalsNote', {
				count: canonicals.length,
				n: String(canonicals.length)
			})
		});
	else if (canonicals.length === 1 && here) {
		const canonical = pageAddress(canonicals[0], url);
		if (canonical && canonical !== here)
			notes.push({
				path: ['canonical'],
				text: t('extension.canonicalElsewhere')
			});
	}
	if (alternates.length) {
		if (!alternates.some((l) => l.hreflang?.toLowerCase() === 'x-default'))
			notes.push({ path: ['alternates'], text: t('extension.noXDefault') });
		const own = new Set(
			[
				here,
				canonicals.length === 1 ? pageAddress(canonicals[0], url) : undefined
			].filter(Boolean)
		);
		if (here && !alternates.some((l) => own.has(pageAddress(l.href, url))))
			notes.push({
				path: ['alternates'],
				text: t('extension.noSelfAlternate')
			});
	}
	return notes;
}

function parsed(text: string): unknown {
	try {
		return parseStrictJson(text);
	} catch {
		return undefined;
	}
}

/**
 * Reads SvelteKit's copy of a fetch its server made for the page, `{ status, statusText, headers,
 * body }` with the body as text. A body written as base64 (`data-b64`) isn't data.
 */
function svelteKitFetched(s: PageScript, page: string): PageEntry | undefined {
	const r = parsed(s.text);
	const url = s.attributes['data-url'];
	if (
		!isPlainObject(r)
		|| typeof r.body !== 'string'
		|| !url
		|| 'data-b64' in s.attributes
	)
		return undefined;
	let full = url;
	try {
		full = new URL(url, page).href;
	} catch {
		// Kept as written.
	}
	return {
		kind: 'fetched',
		method: 'GET',
		url: full,
		status: typeof r.status === 'number' ? r.status : 200,
		text: r.body
	};
}

/** Sets the length above which a query key's part shows as `{…}`, whole in the tooltip. */
const MAX_KEY_PART = 40;

/**
 * Lists the queries a TanStack Query cache carries into the page (`dehydrate()`, put in Next.js' props
 * or page props as `dehydratedState`): each key, short and written out whole, with its data.
 */
/** Bounds how deep in a page's state an Apollo cache is looked for: Next.js puts it in `props.pageProps`. */
const APOLLO_DEPTH = 4;

/**
 * Finds the Apollo caches in a page's state: an object holding `ROOT_QUERY`, the cache Apollo Client
 * keeps normalized (one object per `Type:id`, linked by `{ "__ref": "Type:id" }`). `where` names its
 * place (`props.pageProps.__APOLLO_STATE__`). Lists aren't searched.
 */
function apolloCaches(state: unknown): { where: string; cache: unknown }[] {
	const out: { where: string; cache: unknown }[] = [];
	const walk = (v: unknown, path: string[]) => {
		if (!isPlainObject(v)) return;
		if (isPlainObject(v.ROOT_QUERY)) {
			out.push({ where: path.join('.'), cache: v });
			return;
		}
		if (path.length < APOLLO_DEPTH)
			for (const k of Object.keys(v)) walk(v[k], [...path, k]);
	};
	walk(state, []);
	return out;
}

function tanstackQueries(
	state: unknown
): { key: string; full: string; data: unknown }[] {
	const props = isPlainObject(state) ? state.props : undefined;
	const holders = [props, isPlainObject(props) ? props.pageProps : undefined];
	return holders.flatMap((h) => {
		const d = isPlainObject(h) ? h.dehydratedState : undefined;
		const queries = isPlainObject(d) ? d.queries : undefined;
		if (!Array.isArray(queries)) return [];
		return queries.flatMap((q) => {
			if (!isPlainObject(q) || !Array.isArray(q.queryKey)) return [];
			const data = isPlainObject(q.state) ? q.state.data : undefined;
			if (data === undefined) return [];
			const written = (k: unknown) =>
				typeof k === 'string' ? k : stringify(k);
			// A part that is a whole request's variables (target.com's run to 1 KB) is too long to tell
			// entries apart by.
			const short = (k: unknown) => {
				const w = written(k);
				if (typeof k !== 'object' || k === null || w.length <= MAX_KEY_PART)
					return w;
				return Array.isArray(k) ? '[…]' : '{…}';
			};
			return [
				{
					key: q.queryKey.map(short).join(' '),
					full: q.queryKey.map(written).join(' '),
					data
				}
			];
		});
	});
}

/**
 * Makes the page's JSON-LD one entry: one block as written; several as one `@graph` of all their
 * nodes, as a page's blocks are one dataset, with the `@context` they share on top (a node whose
 * block said another keeps its own). Each block that isn't JSON follows as an entry of its own, its
 * text as written, for the reader to see why it doesn't read.
 */
function structuredEntries(url: string, blocks: PageScript[]): PageEntry[] {
	const valid: { text: string; value: unknown }[] = [];
	const broken: PageEntry[] = [];
	for (const { text } of blocks) {
		try {
			valid.push({ text: text.trim(), value: parseStrictJson(text) });
		} catch (e) {
			broken.push({
				kind: 'broken-json-ld',
				method: 'JSON-LD',
				url,
				status: 200,
				text: text.trim(),
				error: messageOf(e)
			});
		}
	}
	if (!valid.length) return broken;
	return [
		{
			kind: 'json-ld',
			method: 'JSON-LD',
			url,
			status: 200,
			text:
				valid.length === 1
					? valid[0].text
					: stringify(oneGraph(valid.map((b) => b.value)), 2)
		},
		...broken
	];
}

/** Lists a block's nodes: its `@graph`, the list it is, or itself. */
function nodesOf(block: unknown): unknown[] {
	if (Array.isArray(block)) return block;
	if (isPlainObject(block) && Array.isArray(block['@graph']))
		return block['@graph'];
	return [block];
}

/** Joins blocks into one `{ "@context", "@graph" }`: each block's nodes, in order. */
function oneGraph(blocks: unknown[]): Record<string, unknown> {
	const contexts = blocks.map((b) =>
		isPlainObject(b) ? b['@context'] : undefined
	);
	const shared = contexts.find((c) => c !== undefined);
	const sameContext = (c: unknown) =>
		c === undefined || stringify(c) === stringify(shared);
	const nodes = blocks.flatMap((b, i) => {
		const own = contexts[i];
		return nodesOf(b).map((n) => {
			if (!isPlainObject(n)) return n;
			const { '@context': inner, ...rest } = n;
			const context = inner ?? own;
			const node = sameContext(context)
				? rest
				: { '@context': context, ...rest };
			keepWritten(n, node);
			return node;
		});
	});
	return shared === undefined
		? { '@graph': nodes }
		: { '@context': shared, '@graph': nodes };
}
