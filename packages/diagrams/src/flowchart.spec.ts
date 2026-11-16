import { describe, expect, it } from 'vitest';
import { parseFlowchart } from './flowchart';

const edges = (text: string) =>
	parseFlowchart(`flowchart LR\n${text}`)?.edges.map((e) => {
		const { from, to, line, start, end, length, label } = e;
		return {
			from,
			to,
			line,
			start,
			end,
			length,
			label
		};
	});

describe('flowcharts', () => {
	it('read the header’s direction, `graph` and TD included', () => {
		expect(parseFlowchart('flowchart LR\nA')?.direction).toBe('LR');
		expect(parseFlowchart('graph TD;\nA')?.direction).toBe('TB');
		expect(parseFlowchart('flowchart\nA')?.direction).toBe('TB');
		expect(parseFlowchart('sequenceDiagram\nA->>B: hi')).toBeUndefined();
	});

	it('read every shape by its brackets, and the label inside', () => {
		const chart = parseFlowchart(
			[
				'flowchart TB',
				'a[Rect] --> b(Round) --> c([Stadium]) --> d[[Sub]] --> e[(DB)]',
				'f((Circle)) --> g(((Double))) --> h>Flag] --> i{Paid?} --> j{{Hex}}',
				'k[/In/] --> l[\\Out\\] --> m[/Trap\\] --> n[\\Trap alt/]'
			].join('\n')
		)!;
		expect(chart.nodes.map((n) => `${n.id}:${n.shape}:${n.label}`)).toEqual([
			'a:rect:Rect',
			'b:round:Round',
			'c:stadium:Stadium',
			'd:subroutine:Sub',
			'e:cylinder:DB',
			'f:circle:Circle',
			'g:double-circle:Double',
			'h:asymmetric:Flag',
			'i:rhombus:Paid?',
			'j:hexagon:Hex',
			'k:parallelogram:In',
			'l:parallelogram-alt:Out',
			'm:trapezoid:Trap',
			'n:trapezoid-alt:Trap alt'
		]);
	});

	it('read labels quoted, with line breaks, Mermaid’s codes and markdown strings', () => {
		const chart = parseFlowchart(
			'flowchart LR\nA["Order (paid)"] --> B["Line one<br/>line two"] --> C["#quot;Hi#quot; #35;1"] --> D["`**Bold** text`"]\nE@{ shape: cyl, label: "Warehouse DB" }'
		)!;
		expect(chart.nodes.map((n) => n.label)).toEqual([
			'Order (paid)',
			'Line one\nline two',
			'"Hi" #1',
			'Bold text',
			'Warehouse DB'
		]);
		expect(chart.nodes.at(-1)?.shape).toBe('cylinder');
	});

	it('read each kind of edge, its ends and length', () => {
		expect(
			edges(
				'A --> B\nA --- B\nA -.-> B\nA ==> B\nA ~~~ B\nA --o B\nA --x B\nA <--> B\nA ----> B\nA -..-> B'
			)
		).toEqual([
			{
				from: 'A',
				to: 'B',
				line: 'solid',
				start: 'none',
				end: 'arrow',
				length: 1
			},
			{
				from: 'A',
				to: 'B',
				line: 'solid',
				start: 'none',
				end: 'none',
				length: 1
			},
			{
				from: 'A',
				to: 'B',
				line: 'dotted',
				start: 'none',
				end: 'arrow',
				length: 1
			},
			{
				from: 'A',
				to: 'B',
				line: 'thick',
				start: 'none',
				end: 'arrow',
				length: 1
			},
			{
				from: 'A',
				to: 'B',
				line: 'invisible',
				start: 'none',
				end: 'none',
				length: 1
			},
			{
				from: 'A',
				to: 'B',
				line: 'solid',
				start: 'none',
				end: 'circle',
				length: 1
			},
			{
				from: 'A',
				to: 'B',
				line: 'solid',
				start: 'none',
				end: 'cross',
				length: 1
			},
			{
				from: 'A',
				to: 'B',
				line: 'solid',
				start: 'arrow',
				end: 'arrow',
				length: 1
			},
			{
				from: 'A',
				to: 'B',
				line: 'solid',
				start: 'none',
				end: 'arrow',
				length: 3
			},
			{
				from: 'A',
				to: 'B',
				line: 'dotted',
				start: 'none',
				end: 'arrow',
				length: 2
			}
		]);
	});

	it('read labels on edges, after or inside them, and chains and groups', () => {
		expect(
			edges(
				'A -->|yes| B\nA -- no --> C\nA -. maybe .-> D\nA == sure ==> E'
			)?.map((e) => `${e.to}:${e.line}:${e.label}`)
		).toEqual(['B:solid:yes', 'C:solid:no', 'D:dotted:maybe', 'E:thick:sure']);
		expect(
			edges('A --> B -.-> C\nD & E --> F & G')?.map((e) => `${e.from}${e.to}`)
		).toEqual(['AB', 'BC', 'DF', 'DG', 'EF', 'EG']);
		expect(edges('A-->B;B-->C')?.length).toBe(2);
		expect(edges('A:::warn --> B\ne1@--> C')).toBeUndefined();
	});

	it('read subgraphs, nested, with titles, and leave styling out', () => {
		const chart = parseFlowchart(
			[
				'flowchart TB',
				'%% a comment',
				'subgraph shop [Shop]',
				'  direction LR',
				'  A[Cart] --> B[Pay]',
				'  subgraph inner',
				'    C',
				'  end',
				'end',
				'B --> D',
				'classDef warn fill:#f96',
				'class A warn',
				'style B stroke:#333',
				'click A "https://example.com"',
				'linkStyle 0 stroke:red'
			].join('\n')
		)!;
		expect(chart.clusters).toEqual([
			{
				id: 'shop',
				title: 'Shop',
				parent: undefined
			},
			{
				id: 'inner',
				title: 'inner',
				parent: 'shop'
			}
		]);
		expect(chart.nodes.map((n) => `${n.id}:${n.parent}`)).toEqual([
			'A:shop',
			'B:shop',
			'C:inner',
			'D:undefined'
		]);
	});

	it('read charts as they’re written in the wild: the Mermaid example’s, a typical LLM’s', () => {
		const example = parseFlowchart(
			'flowchart LR\n    A[Order placed] --> B{Paid?}\n    B -- yes --> C[Pick]\n    B -- no --> D[Remind customer]\n    D --> B\n    C --> E[(Warehouse DB)]\n    C --> F([Ship])\n'
		)!;
		expect(example.nodes.map((n) => `${n.id}:${n.shape}`)).toEqual([
			'A:rect',
			'B:rhombus',
			'C:rect',
			'D:rect',
			'E:cylinder',
			'F:stadium'
		]);
		expect(example.edges.map((e) => e.label ?? '')).toEqual([
			'',
			'yes',
			'no',
			'',
			'',
			''
		]);
		const llm = parseFlowchart(
			'graph TD\n    A[Start] --> B{Is it working?}\n    B -->|Yes| C[Great!]\n    B -->|No| D[Debug]\n    D --> B\n    C --> E((End))'
		)!;
		expect(llm.nodes.map((n) => n.label)).toEqual([
			'Start',
			'Is it working?',
			'Great!',
			'Debug',
			'End'
		]);
		expect(llm.edges).toHaveLength(5);
	});

	it('leave a chart it can’t read whole unread', () => {
		expect(
			parseFlowchart('flowchart LR\nA --> B\nthis is not mermaid ->> x')
		).toBeUndefined();
		expect(parseFlowchart('flowchart LR\nsubgraph S\nA')).toBeUndefined();
		expect(parseFlowchart('flowchart LR\nA[unclosed --> B')).toBeUndefined();
	});
});
