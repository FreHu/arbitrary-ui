import { describe, expect, it } from 'vitest';
import { parseStates } from './states';

const read = (body: string) => parseStates(`stateDiagram-v2\n${body}`)!;
const edges = (body: string) =>
	read(body).edges.map(
		(e) => `${e.from}>${e.to}${e.label ? `:${e.label}` : ''}`
	);

describe('state diagrams', () => {
	it('read states and transitions, [*] a start dot as the source and an end as the target', () => {
		const d = read('[*] --> Still\nStill --> Moving : push\nMoving --> [*]');
		expect(d.nodes.map((n) => `${n.id}:${n.shape}`)).toEqual([
			'Still:round',
			'Moving:round',
			'[*]start::start',
			'[*]end::end'
		]);
		expect(
			edges('[*] --> Still\nStill --> Moving : push\nMoving --> [*]')
		).toEqual(['[*]start:>Still', 'Still>Moving:push', 'Moving>[*]end:']);
	});

	it('read names, descriptions, forks, choices and the direction', () => {
		const d = read(
			'direction LR\nstate "Waiting for payment" as Wait\nWait : up to a day\nstate split <<fork>>\nstate paid <<choice>>\nWait --> split\nsplit --> paid'
		);
		expect(d.direction).toBe('LR');
		const byId = Object.fromEntries(d.nodes.map((n) => [n.id, n]));
		expect(byId.Wait.label).toBe('Waiting for payment\nup to a day');
		expect(byId.split.shape).toBe('fork');
		expect(byId.paid).toMatchObject({ shape: 'rhombus', label: '' });
	});

	it('frame a composite state around its own, with its own start and end', () => {
		const d = read(
			'[*] --> First\nFirst --> Second\nstate Second {\n  [*] --> Inner\n  Inner --> [*]\n}\nSecond --> [*]'
		);
		expect(d.clusters).toEqual([
			{
				id: 'Second',
				title: 'Second',
				parent: undefined
			}
		]);
		expect(d.nodes.find((n) => n.id === 'Inner')?.parent).toBe('Second');
		// Into the frame at its own start, out of it from its own end.
		expect(
			edges(
				'[*] --> First\nFirst --> Second\nstate Second {\n  [*] --> Inner\n  Inner --> [*]\n}\nSecond --> [*]'
			)
		).toEqual([
			'[*]start:>First',
			'First>[*]start:Second',
			'[*]start:Second>Inner',
			'Inner>[*]end:Second',
			'[*]end:Second>[*]end:'
		]);
	});

	it('read notes, on one line or several, and leave styling and concurrency marks out', () => {
		const d = read(
			'A --> B\nnote right of A : starts here\nnote left of B\n  two\n  lines\nend note\nclassDef warn fill:#f96\nclass A warn\nhide empty description\n--'
		);
		const notes = d.nodes.filter((n) => n.shape === 'note');
		expect(notes.map((n) => n.label)).toEqual(['starts here', 'two\nlines']);
		expect(d.edges.filter((e) => e.line === 'dotted')).toHaveLength(2);
	});

	it('leave a diagram it can’t read whole unread', () => {
		expect(
			parseStates('stateDiagram-v2\nA --> B\nthis is not a state line ->')
		).toBeUndefined();
		expect(parseStates('stateDiagram-v2\nstate A {\nB')).toBeUndefined();
		expect(parseStates('flowchart LR\nA-->B')).toBeUndefined();
	});

	it('resolve character codes in a description and a transition label', () => {
		const chart = parseStates(
			'stateDiagram-v2\nA --> B : go#59; now\nA : x#quot;y#quot;'
		);
		expect(chart?.edges[0].label).toBe('go; now');
		expect(chart?.nodes.find((n) => n.id === 'A')?.label).toContain('x"y"');
	});
});
