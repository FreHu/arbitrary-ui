// Reads Mermaid's git graphs (```mermaid with `gitGraph`) into branches and the commits on them, in
// the order written: the syntax by Mermaid's documentation (https://mermaid.js.org/syntax/gitgraph.html).
// What Mermaid stops at with an error (a checkout of a branch never made, a merge of one unknown or
// of a branch into itself, a cherry-pick of an id never written) leaves the block as its code, as
// does any line it can't read.
import { mermaidText, sourceLines, statementsOf } from './source-lines';

export type CommitType = 'normal' | 'reverse' | 'highlight';

export interface GitCommit {
	/** Holds its id when the code writes one. Mermaid makes up a random one otherwise: none is shown. */
	id?: string;
	/** Holds the index of its branch in `GitGraph.branches`. */
	lane: number;
	/** Holds the indexes of the commits it follows: one, two for a merge, none for the first. */
	parents: number[];
	type: CommitType;
	merge: boolean;
	/** Holds the id of the commit it copies, for a cherry-pick. */
	cherryPick?: string;
	tags: string[];
}

export interface GitGraph {
	/** Says which way time runs: left to right, top to bottom, or bottom to top. */
	direction: 'LR' | 'TB' | 'BT';
	/** Lists the branches in the order their lanes are drawn. */
	branches: string[];
	commits: GitCommit[];
}

/** Lists the attributes each statement takes. */
const ATTRIBUTES: Record<string, string[]> = {
	commit: ['id', 'type', 'tag', 'msg'],
	branch: ['order'],
	checkout: [],
	switch: [],
	merge: ['id', 'type', 'tag'],
	'cherry-pick': ['id', 'parent', 'tag']
};

/** Matches a branch's name: Mermaid's word (letters, digits, `-`, `.`, `/`) or a quoted string. */
const NAME = /^(?:"([^"]+)"|(\w(?:[-./\w]*[-\w])?))(?=\s|$)/;

/** Matches one attribute: `id: "abc"`, `type: REVERSE`, `order: 2`. */
const ATTRIBUTE = /^(\w+)\s*:\s*(?:"([^"]*)"|([^\s"]+))\s*/;

/**
 * Reads the main branch's name, as Mermaid's `mainBranchName`: from an `%%{init: …}%%` directive,
 * else from the front matter's configuration (`config: gitGraph: mainBranchName: trunk`).
 */
const mainBranchOf = (source: string, front: string) =>
	/%%\{[\s\S]*?['"]?mainBranchName['"]?\s*:\s*['"]([^'"]+)['"][\s\S]*?\}%%/.exec(
		source
	)?.[1]
	?? /^\s*mainBranchName\s*:\s*(?:"([^"]+)"|'([^']+)'|([^\s#'"]+))/m
		.exec(front)
		?.slice(1)
		.find(Boolean);

interface Statement {
	keyword: string;
	name?: string;
	/** Holds each attribute's values, as written: `tag` may come more than once. */
	attributes: Map<string, string[]>;
	/** Holds which attributes were quoted. */
	quoted: Set<string>;
}

/** Reads one statement, or undefined when it isn't one of a git graph's. */
function readStatement(s: string): Statement | undefined {
	const m = /^(commit|branch|checkout|switch|merge|cherry-pick)\b\s*(.*)$/.exec(
		s
	);
	if (!m) return undefined;
	const keyword = m[1];
	let rest = m[2];
	let name: string | undefined;
	if (keyword !== 'commit' && keyword !== 'cherry-pick') {
		const n = NAME.exec(rest);
		if (!n) return undefined;
		name = n[1] ?? n[2];
		rest = rest.slice(n[0].length).trim();
	}
	const attributes = new Map<string, string[]>();
	const quoted = new Set<string>();
	while (rest) {
		const a = ATTRIBUTE.exec(rest);
		if (!a || !ATTRIBUTES[keyword].includes(a[1])) return undefined;
		attributes.set(a[1], [...(attributes.get(a[1]) ?? []), a[2] ?? a[3]]);
		if (a[2] !== undefined) quoted.add(a[1]);
		rest = rest.slice(a[0].length);
	}
	return { keyword, name, attributes, quoted };
}

/** Reads `type:`, written bare in capitals; undefined when it's another word. */
function typeOf(st: Statement): CommitType | undefined {
	const t = st.attributes.get('type')?.at(-1) ?? 'NORMAL';
	if (st.quoted.has('type')) return undefined;
	return (
		{ NORMAL: 'normal', REVERSE: 'reverse', HIGHLIGHT: 'highlight' } as const
	)[t as 'NORMAL'];
}

/** Returns the graph `source` holds, or undefined when it isn't a git graph this reads whole. */
export function parseGitGraph(
	source: string,
	front = ''
): GitGraph | undefined {
	const read = sourceLines(source, /^gitGraph(?:\s+(LR|TB|BT))?\s*:?$/);
	if (!read) return undefined;
	const direction = (read.head[1] ?? 'LR') as GitGraph['direction'];
	const main = mainBranchOf(source, front) ?? 'main';

	/** Holds each branch's head (a commit's index, none before its first), order and place made. */
	const branches = new Map<
		string,
		{ head?: number; order?: number; made: number }
	>([[main, { order: 0, made: 0 }]]);
	const commits: (Omit<GitCommit, 'lane'> & { branch: string })[] = [];
	const ids = new Map<string, number>();
	let current = main;

	/** Adds a commit on the current branch, or returns false when its id is taken. */
	const add = (c: Omit<GitCommit, 'lane'>) => {
		if (c.id !== undefined) {
			if (ids.has(c.id)) return false;
			ids.set(c.id, commits.length);
		}
		branches.get(current)!.head = commits.length;
		commits.push({ ...c, branch: current });
		return true;
	};
	const text = (s: string) => mermaidText(s, { quotes: false });
	const tagsOf = (st: Statement) =>
		(st.attributes.get('tag') ?? []).map(text).filter(Boolean);
	const idOf = (st: Statement) => {
		const id = st.attributes.get('id')?.at(-1);
		return id === undefined ? undefined : text(id);
	};

	for (const line of read.lines)
		for (const s of statementsOf(line)) {
			const st = readStatement(s);
			if (!st) return undefined;
			// Ids, tags and parents are strings: Mermaid reads them only quoted.
			if (
				['id', 'tag', 'parent', 'msg'].some(
					(a) => st.attributes.has(a) && !st.quoted.has(a)
				)
			)
				return undefined;
			const head = branches.get(current)!.head;
			switch (st.keyword) {
				case 'commit': {
					const type = typeOf(st);
					if (!type) return undefined;
					const ok = add({
						id: idOf(st),
						parents: head === undefined ? [] : [head],
						type,
						merge: false,
						tags: tagsOf(st)
					});
					if (!ok) return undefined;
					break;
				}
				case 'branch': {
					const name = st.name!;
					if (branches.has(name)) return undefined;
					const order = st.attributes.get('order')?.at(-1);
					if (order !== undefined && !/^\d+(?:\.\d+)?$/.test(order))
						return undefined;
					branches.set(name, {
						head,
						order: order === undefined ? undefined : Number(order),
						made: branches.size
					});
					current = name;
					break;
				}
				case 'checkout':
				case 'switch':
					if (!branches.has(st.name!)) return undefined;
					current = st.name!;
					break;
				case 'merge': {
					const other = branches.get(st.name!);
					if (!other || st.name === current) return undefined;
					if (head === undefined || other.head === undefined) return undefined;
					if (head === other.head) return undefined;
					const type = typeOf(st);
					if (!type) return undefined;
					const ok = add({
						id: idOf(st),
						parents: [head, other.head],
						type,
						merge: true,
						tags: tagsOf(st)
					});
					if (!ok) return undefined;
					break;
				}
				case 'cherry-pick': {
					const from = idOf(st);
					const source = from === undefined ? undefined : ids.get(from);
					if (source === undefined || head === undefined) return undefined;
					const picked = commits[source];
					if (picked.branch === current) return undefined;
					const written = st.attributes.get('parent')?.at(-1);
					const parent = written === undefined ? undefined : text(written);
					// A merge has two parents: Mermaid needs to be told which one it copies against.
					if (
						picked.merge
						&& !picked.parents.some((p) => commits[p].id === parent)
					)
						return undefined;
					const tags = st.attributes.has('tag')
						? tagsOf(st)
						: [`cherry-pick:${from}${picked.merge ? `|parent:${parent}` : ''}`];
					add({
						parents: [head],
						type: 'normal',
						merge: false,
						cherryPick: from,
						tags
					});
					break;
				}
			}
		}

	// Mermaid draws the main branch first, then those without an order as made, then the rest by order.
	const lanes = [...branches]
		.map(([name, b]) => ({
			name,
			key: b.order ?? b.made / (branches.size + 1),
			made: b.made
		}))
		.sort((a, b) => a.key - b.key || a.made - b.made)
		.map((b) => b.name);
	return {
		direction,
		branches: lanes,
		commits: commits.map(({ branch, ...c }) => ({
			...c,
			lane: lanes.indexOf(branch)
		}))
	};
}
