// Reads a saved web page as the browser extension's side panel reads a live one: what its markup says
// about it (title, meta tags, links, language), its JSON-LD, and the data a server-rendered page
// writes into itself (Next.js state and its queries, SvelteKit's fetched responses). Parsed with
// parse5, the HTML parser browsers' rules describe; core's page-data decides what each part means.
import { parse } from 'parse5';
import {
	pageEntries,
	type PageEntry,
	type PageHead,
	type PageScript
} from '@arbitrary-ui/core/infer/formats/page-data';
import { parseStrictJson } from '@arbitrary-ui/core/infer/json';

/** Describes the parts of parse5's tree this reads. */
interface HtmlNode {
	nodeName: string;
	namespaceURI?: string;
	attrs?: { name: string; value: string }[];
	childNodes?: HtmlNode[];
	value?: string;
	/** Holds a `<template>`'s content, which isn't among its children. */
	content?: HtmlNode;
}

const SVG = 'http://www.w3.org/2000/svg';
const DATA_TYPES = new Set(['application/ld+json', 'application/json']);

/** Joins an element's text, as `textContent` would. */
function textOf(node: HtmlNode): string {
	if (node.nodeName === '#text') return node.value ?? '';
	return (node.childNodes ?? []).map(textOf).join('');
}

/** Gathers a page's data blocks and head, as relay.js gathers them from a live page. */
export function pageFacts(html: string): {
	scripts: PageScript[];
	head: PageHead;
} {
	const scripts: PageScript[] = [];
	const head: PageHead = { titles: [], metas: [], links: [] };
	const walk = (node: HtmlNode, inSvg: boolean) => {
		const svg = inSvg || node.namespaceURI === SVG;
		const attrs = Object.fromEntries(
			(node.attrs ?? []).map((a) => [a.name.toLowerCase(), a.value])
		);
		switch (node.nodeName) {
			case 'html':
				if (attrs.lang) head.lang = attrs.lang;
				break;
			case 'title':
				if (!svg) head.titles.push(textOf(node));
				break;
			case 'meta':
				if ('content' in attrs && (attrs.name || attrs.property))
					head.metas.push({
						name: attrs.name || undefined,
						property: attrs.property || undefined,
						content: attrs.content
					});
				break;
			case 'link':
				if (attrs.rel && attrs.href)
					head.links.push({
						rel: attrs.rel,
						href: attrs.href,
						hreflang: attrs.hreflang || undefined
					});
				break;
			case 'script':
				if (DATA_TYPES.has(attrs.type?.toLowerCase() ?? '')) {
					const text = textOf(node);
					if (text.trim()) scripts.push({ attributes: attrs, text });
				}
				break;
		}
		for (const child of node.childNodes ?? []) walk(child, svg);
		if (node.content) walk(node.content, svg);
	};
	walk(parse(html), false);
	return { scripts, head };
}

/** Reads a text as JSON when it is, else keeps it as written. */
function data(text: string): unknown {
	try {
		return parseStrictJson(text);
	} catch {
		return text;
	}
}

/**
 * Reports what a saved page carries, as JSON for a person or an agent: `page` (its metadata, as the
 * side panel's Page entry), `jsonLd`, `invalidJsonLd` (blocks search engines ignore, with why),
 * `nextData` and its `queries`, and `fetched` (SvelteKit's copies of what its server fetched). A
 * part the page doesn't have is left out.
 */
export function pageReport(html: string, url: string): Record<string, unknown> {
	const { scripts, head } = pageFacts(html);
	const entries = pageEntries(url, scripts, head);
	const of = (kind: PageEntry['kind']) =>
		entries.filter((e) => e.kind === kind);
	const first = (kind: PageEntry['kind']) => of(kind)[0];
	const page = first('page');
	const ld = first('json-ld');
	const next = first('next');
	const nuxt = first('nuxt');
	return {
		...(page && { page: data(page.text) }),
		...(page?.notes && {
			// A note on the page as a whole (no title) names no field.
			pageNotes: page.notes.map((n) => ({
				...(n.path.length && { field: n.path.join('.') }),
				note: n.text
			}))
		}),
		...(ld && { jsonLd: data(ld.text) }),
		...(of('broken-json-ld').length && {
			invalidJsonLd: of('broken-json-ld').map((e) => ({
				error: e.error,
				text: e.text
			}))
		}),
		...(next && { nextData: data(next.text) }),
		...(nuxt && { nuxtData: data(nuxt.text) }),
		...(of('query').length && {
			queries: of('query').map((e) => ({ key: e.tooltip, data: data(e.text) }))
		}),
		...(of('apollo').length && {
			apollo: of('apollo').map((e) => ({ at: e.label, cache: data(e.text) }))
		}),
		...(of('fetched').length && {
			fetched: of('fetched').map((e) => ({
				url: e.url,
				status: e.status,
				body: data(e.text)
			}))
		})
	};
}
