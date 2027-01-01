import { describe, expect, it } from 'vitest';
import { parseSequence, type Step } from './sequence';

const read = (body: string) => parseSequence(`sequenceDiagram\n${body}`);

/** Describes a step in a word or two, to compare a diagram's steps at a glance. */
function brief(s: Step): string {
	switch (s.type) {
		case 'message':
			return `msg ${s.from}>${s.to} ${s.text}`;
		case 'note':
			return `note ${s.side} ${s.of.join(',')} ${s.text}`;
		case 'start':
			return `${s.kind}:${s.label}`;
		case 'part':
			return `part:${s.label}`;
		case 'activate':
		case 'deactivate':
			return `${s.type} ${s.who}`;
		default:
			return s.type;
	}
}

describe('sequence diagrams', () => {
	it('read participants as declared, aliased, or met in a message, in order', () => {
		const d = read(
			'actor C as Customer\nparticipant S as Shop<br>front\nC->>S: Order\nS->>P: Charge'
		)!;
		expect(d.participants).toEqual([
			{
				id: 'C',
				label: 'Customer',
				kind: 'actor'
			},
			{
				id: 'S',
				label: 'Shop\nfront',
				kind: 'participant'
			},
			{
				id: 'P',
				label: 'P',
				kind: 'participant'
			}
		]);
	});

	it('read each kind of arrow', () => {
		const d = read(
			[
				'A->B: a',
				'A-->B: b',
				'A->>B: c',
				'A-->>B: d',
				'A-xB: e',
				'A--xB: f',
				'A-)B: g',
				'A--)B: h',
				'A<<->>B: i',
				'A<<-->>B: j'
			].join('\n')
		)!;
		expect(
			d.steps.map((s) =>
				s.type === 'message' ? `${s.line}:${s.head}:${s.both}` : s.type
			)
		).toEqual([
			'solid:none:false',
			'dotted:none:false',
			'solid:arrow:false',
			'dotted:arrow:false',
			'solid:cross:false',
			'dotted:cross:false',
			'solid:open:false',
			'dotted:open:false',
			'solid:arrow:true',
			'dotted:arrow:true'
		]);
	});

	it('read activations, by shortcut or by line, and notes beside or over', () => {
		const d = read(
			'Alice->>+John: Hello\nJohn-->>-Alice: Hi\nactivate Alice\nNote right of John: thinks\nNote over Alice,John: both\ndeactivate Alice'
		)!;
		expect(d.steps.map(brief)).toEqual([
			'msg Alice>John Hello',
			'activate John',
			'msg John>Alice Hi',
			'deactivate John',
			'activate Alice',
			'note right John thinks',
			'note over Alice,John both',
			'deactivate Alice'
		]);
	});

	it('read blocks, their parts, nesting and autonumber; leave a box out', () => {
		const d = read(
			[
				'autonumber',
				'box Shop',
				'participant A',
				'end',
				'loop Every minute',
				'  alt is paid',
				'    A->>B: Ship',
				'  else not yet',
				'    A->>B: Remind',
				'  end',
				'end',
				'rect rgb(200, 220, 255)',
				'  A->>B: Done',
				'end'
			].join('\n')
		)!;
		expect(d.numbered).toBe(true);
		expect(d.steps.filter((s) => s.type !== 'message').map(brief)).toEqual([
			'loop:Every minute',
			'alt:is paid',
			'part:not yet',
			'end',
			'end',
			'rect:rgb(200, 220, 255)',
			'end'
		]);
	});

	it('take no word every object inherits for a frame', () => {
		for (const word of ['constructor', 'toString'])
			expect(read(`A->>B: hi\n${word} foo\nA->>B: in\nend`)).toBeUndefined();
	});

	it('leave a diagram it can’t read whole unread', () => {
		expect(read('A->>B: hi\ncreate participant C')).toBeUndefined();
		expect(read('loop forever\nA->>B: hi')).toBeUndefined();
		expect(read('A->>B: hi\nelse what')).toBeUndefined();
		expect(read('A->>B hi without a colon')).toBeUndefined();
		expect(parseSequence('flowchart LR\nA-->B')).toBeUndefined();
	});

	it('read a hyphen inside a name, `participant … AS …` in any case, and a `;` after the header', () => {
		const s = parseSequence(
			'sequenceDiagram;\nParticipant api-gw AS Gateway\nweb-app->>api-gw: call'
		)!;
		expect(s.participants.map((p) => `${p.id} ${p.label} ${p.kind}`)).toEqual([
			'api-gw Gateway participant',
			'web-app web-app participant'
		]);
		expect(s.steps.map(brief)).toEqual(['msg web-app>api-gw call']);
	});
});
