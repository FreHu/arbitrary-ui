import { describe, expect, it } from 'vitest';
import type { Measured } from '@arbitrary-ui/viewer/render/diagram/measure';
import { parseSequence } from './sequence';
import { placeSequence } from './sequence-layout';

/** Measures text as a page would: 7 px a character, 16 px a line. */
const measure = (text: string): Measured => {
	const lines = text.split('\n');
	return {
		lines,
		width: Math.max(...lines.map((l) => l.length * 7)),
		height: lines.length * 16
	};
};
const place = (body: string) =>
	placeSequence(parseSequence(`sequenceDiagram\n${body}`)!, measure);

describe('placing a sequence diagram', () => {
	it('spaces the participants for the messages between them, in order down the page', () => {
		const short = place('A->>B: hi\nB->>C: ok');
		const long = place(
			'A->>B: a message long enough to need far more room than the boxes\nB->>C: ok'
		);
		const gap = (d: typeof short) => d.participants[1].x - d.participants[0].x;
		expect(gap(long)).toBeGreaterThan(gap(short));
		expect(gap(long)).toBeGreaterThanOrEqual(
			measure('a message long enough to need far more room than the boxes')
				.width
		);
		const [first, second] = long.messages;
		expect(second.y).toBeGreaterThan(first.y);
		expect([first.x1, first.x2]).toEqual([
			long.participants[0].x,
			long.participants[1].x
		]);
	});

	it('frames a block around the participants it involves, a nested one inside it', () => {
		const d = place(
			'participant A\nparticipant B\nparticipant C\nloop every minute\n  B->>C: poll\n  opt when ready\n    C->>B: data\n  end\nend\nA->>B: done'
		);
		const [inner, outer] = d.frames;
		expect(outer.kind).toBe('loop');
		expect(inner.kind).toBe('opt');
		const [, b, c] = d.participants;
		expect(outer.x).toBeLessThan(b.x);
		expect(outer.x + outer.width).toBeGreaterThan(c.x);
		// A isn't in the loop: the frame starts past its box.
		expect(outer.x).toBeGreaterThan(
			d.participants[0].x + d.participants[0].width / 2
		);
		expect(inner.x).toBeGreaterThan(outer.x);
		expect(inner.y + inner.height).toBeLessThan(outer.y + outer.height);
		// The last message is below the loop.
		expect(d.messages.at(-1)!.y).toBeGreaterThan(outer.y + outer.height);
	});

	it('starts an activation at the message that opens it, and ends arrows at its edge', () => {
		const d = place('A->>+B: call\nB-->>-A: answer');
		const [call, answer] = d.messages;
		const [bar] = d.activations;
		expect(bar.y).toBe(call.y);
		expect(bar.y + bar.height).toBe(answer.y);
		const b = d.participants[1].x;
		expect(call.x2).toBeLessThan(b);
		expect(answer.x1).toBeLessThan(b);
	});

	it('leaves room for a self message and a note beside the last participant', () => {
		const d = place(
			'A->>B: hi\nB->>B: a long think about it\nNote right of B: and a note that runs wide'
		);
		const b = d.participants[1];
		const note = d.notes[0];
		expect(note.x).toBeGreaterThan(b.x);
		expect(d.width).toBeGreaterThanOrEqual(note.x + note.width);
		expect(d.width).toBeGreaterThan(
			b.x + measure('a long think about it').width
		);
	});
});
