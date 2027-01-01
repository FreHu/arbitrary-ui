import { parse } from 'yaml';
import { jsonString } from '../json';
import { memoLong } from '../memo';
import { setOwn } from '../record';

/**
 * Describes an accessibility tree as Playwright writes it (`locator.ariaSnapshot()`, the AI mode's refs
 * too): YAML, a node a list item, `role "name" [attr] [attr=value]`, then `: text` or its
 * children. Children starting with `/` are the node's properties (`/url`, `/placeholder`).
 * https://playwright.dev/docs/aria-snapshots
 */
export interface AriaNode {
	/** Holds an ARIA role, or `text` for a run of text. */
	role: string;
	/** Holds the name as written: a regex name keeps its slashes. */
	name?: string;
	/** Holds the attributes: `[level=1]` is `['level', '1']`, `[checked]` is `['checked']`. */
	attrs: [key: string, value?: string][];
	/** Holds the node's text, after its colon. */
	text?: string;
	props: Record<string, string>;
	children: AriaNode[];
}

/** Lists WAI-ARIA 1.2's roles and 1.3's text-level ones, which Playwright writes as Chromium reports them. */
const ROLES = new Set(
	`alert alertdialog application article banner blockquote button caption cell checkbox code
	columnheader combobox comment complementary contentinfo definition deletion dialog directory
	document emphasis feed figure form generic grid gridcell group heading img image insertion link
	list listbox listitem log main mark marquee math menu menubar menuitem menuitemcheckbox
	menuitemradio meter navigation none note option paragraph presentation progressbar radio
	radiogroup region row rowgroup rowheader scrollbar search searchbox separator slider spinbutton
	status strong subscript suggestion superscript switch tab table tablist tabpanel term textbox
	time timer toolbar tooltip tree treegrid treeitem text`.split(/\s+/)
);

const HEADER =
	/^([a-z][a-z-]*)(?:\s+("(?:[^"\\]|\\.)*"|\/(?:[^/\\]|\\.)+\/))?((?:\s+\[[^\]]*\])*)$/;
const ATTR = /\[([\w-]+)(?:=([^\]]*))?\]/g;
/** Matches every snapshot's first line: a list item whose head reads as a node. */
const FIRST_LINE = /^- '?([a-z][a-z-]*)\b/;

class NotAria extends Error {}

function header(s: string): Omit<AriaNode, 'text' | 'props' | 'children'> {
	const m = HEADER.exec(s.trim());
	const role = m?.[1] ?? '';
	if (!m || (!ROLES.has(role) && !role.startsWith('doc-'))) throw new NotAria();
	const name = m[2]?.startsWith('"')
		? (jsonString(m[2]) ?? m[2].slice(1, -1))
		: m[2];
	const attrs = [...m[3].matchAll(ATTR)].map(([, k, v]): [string, string?] =>
		v === undefined ? [k] : [k, v]
	);
	return {
		role,
		...(name === undefined ? {} : { name }),
		attrs
	};
}

const scalar = (v: unknown) =>
	typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';

/** Turns a list's items into nodes, and the properties among them into their parent's. */
function items(list: unknown[], props: Record<string, string>): AriaNode[] {
	const nodes: AriaNode[] = [];
	for (const item of list) {
		if (typeof item === 'string') {
			nodes.push({
				...header(item),
				props: {},
				children: []
			});
			continue;
		}
		if (!item || typeof item !== 'object' || Array.isArray(item))
			throw new NotAria();
		const entries = Object.entries(item);
		if (entries.length !== 1) throw new NotAria();
		const [[key, value]] = entries;
		if (key.startsWith('/')) {
			if (!scalar(value)) throw new NotAria();
			setOwn(props, key.slice(1), String(value));
			continue;
		}
		const node: AriaNode = {
			...header(key),
			props: {},
			children: []
		};
		if (scalar(value)) node.text = String(value);
		else if (Array.isArray(value)) node.children = items(value, node.props);
		else if (value !== null) throw new NotAria();
		nodes.push(node);
	}
	return nodes;
}

/** Parses a string that is an ARIA snapshot into its nodes; returns undefined for anything else. */
export const parseAriaSnapshot = memoLong(
	(s: string): AriaNode[] | undefined => {
		const first = FIRST_LINE.exec(s.trimStart());
		if (!first || !ROLES.has(first[1]) || !s.includes('\n')) return undefined;
		try {
			const doc = parse(s) as unknown;
			if (!Array.isArray(doc)) return undefined;
			const top: Record<string, string> = {};
			const nodes = items(doc, top);
			return nodes.length && !Object.keys(top).length ? nodes : undefined;
		} catch {
			return undefined;
		}
	},
	200
);

/** Counts the nodes on every level. */
export const ariaCount = (nodes: AriaNode[]): number =>
	nodes.reduce((n, a) => n + 1 + ariaCount(a.children), 0);

/** Summarizes what a snapshot is about at a glance: its headings, else its first named nodes. */
export function ariaGlimpse(nodes: AriaNode[]): string {
	const all: AriaNode[] = [];
	const walk = (ns: AriaNode[]) => {
		for (const n of ns) {
			all.push(n);
			walk(n.children);
		}
	};
	walk(nodes);
	const headings = all.filter((n) => n.role === 'heading' && n.name);
	const shown = headings.length
		? headings
		: all.filter((n) => n.name ?? n.text).slice(0, 5);
	return shown.map((n) => n.name ?? n.text).join(' · ');
}
