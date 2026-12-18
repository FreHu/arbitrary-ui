import { describe, expect, it } from 'vitest';
import { parseGitGraph, type GitGraph } from './gitgraph';
import { placeGitGraph } from './gitgraph-layout';
import { readMermaid } from './mermaid';

const read = (body: string, head = 'gitGraph') =>
	parseGitGraph(`${head}\n${body}`);

/** Describes each commit in a word or two: its branch, id, parents, kind and tags. */
const brief = (g: GitGraph) =>
	g.commits.map((c) =>
		[
			g.branches[c.lane],
			c.id ?? '-',
			`<${c.parents.join(',')}`,
			c.merge ? 'merge' : c.type,
			...c.tags
		].join(' ')
	);

describe('git graphs', () => {
	it('read commits on the branch checked out, merges with both parents', () => {
		const g = read(
			'commit\nbranch develop\ncommit id: "A"\ncommit\ncheckout main\nmerge develop\ncommit'
		)!;
		expect(g.direction).toBe('LR');
		expect(g.branches).toEqual(['main', 'develop']);
		expect(brief(g)).toEqual([
			'main - < normal',
			'develop A <0 normal',
			'develop - <1 normal',
			'main - <0,2 merge',
			'main - <3 normal'
		]);
	});

	it('read ids, types and tags in any order, and on a merge', () => {
		const g = read(
			'commit id: "Normal" tag: "v1"\ncommit tag: "RC" type: REVERSE id: "Reverse"\ncommit type: HIGHLIGHT id:"Hi"\nbranch b\ncommit\ncheckout main\nmerge b id: "M" tag: "v2" type: REVERSE'
		)!;
		expect(brief(g)).toEqual([
			'main Normal < normal v1',
			'main Reverse <0 reverse RC',
			'main Hi <1 highlight',
			'b - <2 normal',
			'main M <2,3 merge v2'
		]);
		expect(g.commits[4].type).toBe('reverse');
	});

	it('read switch as checkout, quoted branch names, statements split by ;', () => {
		const g = read(
			'commit; branch "feature/x-1"; commit\nswitch main\ncommit\nmerge "feature/x-1"'
		)!;
		expect(g.branches).toEqual(['main', 'feature/x-1']);
		expect(g.commits).toHaveLength(4);
	});

	it('read the direction, with or without its colon', () => {
		expect(read('commit', 'gitGraph TB:')!.direction).toBe('TB');
		expect(read('commit', 'gitGraph BT:')!.direction).toBe('BT');
		expect(read('commit', 'gitGraph:')!.direction).toBe('LR');
		expect(read('commit', 'gitGraph RL:')).toBeUndefined();
	});

	it('order lanes: main, then branches without an order as made, then by order', () => {
		const g = read(
			'commit\nbranch c order: 2\nbranch b order: 1\nbranch x\nbranch y'
		)!;
		expect(g.branches).toEqual(['main', 'x', 'y', 'b', 'c']);
	});

	it('read cherry-picks, tagged with the commit they copy', () => {
		const g = read(
			'commit id: "ZERO"\nbranch develop\ncommit id: "A"\ncheckout main\ncommit\ncherry-pick id: "A"'
		)!;
		expect(brief(g).at(-1)).toBe('main - <2 normal cherry-pick:A');
		expect(g.commits.at(-1)!.cherryPick).toBe('A');
	});

	it('read a cherry-picked merge only with one of its parents named', () => {
		const body =
			'commit id: "Z"\nbranch dev\ncommit id: "B"\ncheckout main\ncommit id: "C"\nmerge dev id: "M"\nbranch rel\ncheckout dev\ncommit\n';
		expect(brief(read(`${body}cherry-pick id: "M" parent: "B"`)!).at(-1)).toBe(
			'dev - <4 normal cherry-pick:M|parent:B'
		);
		expect(read(`${body}cherry-pick id: "M"`)).toBeUndefined();
		expect(read(`${body}cherry-pick id: "M" parent: "Z"`)).toBeUndefined();
	});

	it('take the main branch’s name from an init directive', () => {
		const g = parseGitGraph(
			"%%{init: { 'gitGraph': {'mainBranchName': 'trunk'}} }%%\ngitGraph\ncommit\nbranch x\ncommit\ncheckout trunk\nmerge x"
		)!;
		expect(g.branches).toEqual(['trunk', 'x']);
	});

	it('take it from an init directive written over several lines too', () => {
		const found = readMermaid(
			"%%{init: {\n  'gitGraph': {'mainBranchName': 'trunk'}\n}}%%\ngitGraph\ncommit\nbranch x\ncommit\ncheckout trunk\nmerge x"
		);
		expect(found?.kind === 'gitgraph' && found.graph.branches).toEqual([
			'trunk',
			'x'
		]);
	});

	it('take the main branch’s name from the front matter’s configuration', () => {
		const found = readMermaid(
			'---\ntitle: Releases\nconfig:\n  gitGraph:\n    mainBranchName: "trunk"\n---\ngitGraph\ncommit\nbranch x\ncommit\ncheckout trunk\nmerge x'
		);
		expect(found?.kind === 'gitgraph' && found.graph.branches).toEqual([
			'trunk',
			'x'
		]);
	});

	it('leave as code what Mermaid stops at', () => {
		for (const body of [
			'commit\ncheckout nowhere',
			'commit\nmerge nowhere',
			'commit\nbranch b\ncommit\nmerge b',
			'commit\nbranch b\ncheckout main\nmerge b',
			'branch b\ncommit\ncheckout main\nmerge b',
			'commit\nbranch main',
			'commit id: "A"\ncommit id: "A"',
			'commit id: "A"\ncherry-pick id: "A"',
			'commit\ncherry-pick id: "nope"',
			'commit id: A',
			'commit type: SPECIAL',
			'commit foo: "x"',
			'branch b order: x',
			'rebase main',
			'pull'
		])
			expect(read(body), body).toBeUndefined();
	});

	it('read nothing else as a git graph', () => {
		expect(parseGitGraph('flowchart LR\nA-->B')).toBeUndefined();
	});
});

describe('placing a git graph', () => {
	/** Measures text as 7 pixels a character and one line 16 high. */
	const measure = (s: string) => ({
		lines: [s],
		width: s.length * 7,
		height: 16
	});

	it('left to right: commits step right in order, a lane per branch, ids under tags above', () => {
		const g = read(
			'commit id: "one" tag: "v1"\nbranch dev\ncommit\ncheckout main\nmerge dev'
		)!;
		const p = placeGitGraph(g, measure);
		const xs = p.commits.map((c) => c.x);
		expect([...xs].sort((a, b) => a - b)).toEqual(xs);
		expect(p.commits[1].y).toBeGreaterThan(p.commits[0].y);
		expect(p.commits[2].y).toBe(p.commits[0].y);
		expect(p.commits[0].id!.y).toBeGreaterThan(p.commits[0].y);
		expect(p.commits[0].tags[0].y + p.commits[0].tags[0].height).toBeLessThan(
			p.commits[0].y
		);
		// The branch's line and the merge's line, each in the branch's color.
		expect(p.edges.map((e) => e.lane)).toEqual([1, 0, 1]);
		for (const c of p.commits) {
			expect(c.x).toBeLessThan(p.width);
			expect(c.y).toBeLessThan(p.height);
		}
	});

	it('top to bottom runs down, bottom to top runs up', () => {
		const body = 'commit id: "a"\ncommit id: "b"\nbranch x\ncommit';
		const down = placeGitGraph(read(body, 'gitGraph TB:')!, measure);
		const up = placeGitGraph(read(body, 'gitGraph BT:')!, measure);
		expect(down.commits[1].y).toBeGreaterThan(down.commits[0].y);
		expect(up.commits[1].y).toBeLessThan(up.commits[0].y);
		expect(down.commits[2].x).toBeGreaterThan(down.commits[0].x);
		// Names at the start of time: above in one, below in the other.
		expect(down.lanes[0].box.y).toBeLessThan(down.commits[0].y);
		expect(up.lanes[0].box.y).toBeGreaterThan(up.commits[0].y);
		// Ids left of the dot, away from the branches leaving it.
		expect(down.commits[0].id!.x).toBeLessThan(down.commits[0].x);
	});
});
