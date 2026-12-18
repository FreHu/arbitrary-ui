import { describe, expect, it } from 'vitest';
import { parseJourney } from './journey';
import { moodOf, placeJourney } from './journey-layout';

const DAY = `journey
    title My working day
    section Go to work
      Make tea: 5: Me
      Go upstairs: 3: Me
      Do work: 1: Me, Cat
    section Go home
      Go downstairs: 5: Me
      Sit down: 5: Me`;

describe('user journeys', () => {
	it('read the title, sections, scored tasks and actors in order of first part', () => {
		const journey = parseJourney(DAY);
		expect(journey?.title).toBe('My working day');
		expect(journey?.actors).toEqual(['Me', 'Cat']);
		expect(journey?.sections.map((s) => s.name)).toEqual([
			'Go to work',
			'Go home'
		]);
		expect(journey?.sections[0].tasks[2]).toEqual({
			name: 'Do work',
			score: 1,
			actors: ['Me', 'Cat']
		});
	});

	it('read tasks without actors or before any section, keywords in any case, comments left out', () => {
		const journey = parseJourney(
			'journey\n  Wake up: 2  # too early\n  %% a note\n  SECTION Lunch\n  Eat: 4: Me,\n'
		);
		expect(journey).toEqual({
			title: '',
			actors: ['Me'],
			sections: [
				{ name: '', tasks: [{ name: 'Wake up', score: 2, actors: [] }] },
				{ name: 'Lunch', tasks: [{ name: 'Eat', score: 4, actors: ['Me'] }] }
			]
		});
	});

	it('resolve character codes, not reading them as comments', () => {
		expect(
			parseJourney('journey\n  section A#59; B\n  Pay #quot;now#quot;: 3: Me')
				?.sections[0]
		).toEqual({
			name: 'A; B',
			tasks: [{ name: 'Pay "now"', score: 3, actors: ['Me'] }]
		});
	});

	it('leave a journey it can’t read whole unread', () => {
		expect(parseJourney('journey\n  Make tea: 6: Me')).toBeUndefined();
		expect(parseJourney('journey\n  Make tea: high: Me')).toBeUndefined();
		expect(parseJourney('journey\n  Make tea')).toBeUndefined();
		expect(parseJourney('journey\n  section A: 3')).toBeUndefined();
		expect(parseJourney('journey\n  A: 3: Me; B: 4: Me')).toBeUndefined();
		expect(parseJourney('journey\n  title Only a title')).toBeUndefined();
		expect(parseJourney('journeys\n  A: 3: Me')).toBeUndefined();
	});
});

describe('user journey layout', () => {
	/** Measures each character 7 wide and a line 16 high. */
	const measure = (text: string) => ({
		lines: [text],
		width: text.length * 7,
		height: 16
	});

	it('places tasks left to right, a higher score higher, each section over its tasks', () => {
		const placed = placeJourney(parseJourney(DAY)!, measure);
		const xs = placed.tasks.map((t) => t.x);
		expect(xs).toEqual([...xs].sort((a, b) => a - b));
		const [tea, upstairs, work] = placed.tasks;
		expect(tea.face.y).toBeLessThan(upstairs.face.y);
		expect(upstairs.face.y).toBeLessThan(work.face.y);
		const [toWork, home] = placed.sections;
		expect(toWork.x).toBe(tea.x);
		expect(toWork.x + toWork.width).toBe(work.x + work.width);
		expect(home.x).toBeGreaterThan(toWork.x + toWork.width);
		expect(work.dots.map((d) => d.slot)).toEqual([0, 1]);
		// The legend stays left of every task.
		expect(
			Math.max(...placed.legend.map((a) => a.x + 18 + a.text.width))
		).toBeLessThan(tea.x);
		expect(placed.width).toBeGreaterThan(
			placed.tasks.at(-1)!.x + placed.tasks.at(-1)!.width
		);
	});

	it('give a step scored 0 a level under 1, and only then', () => {
		const levels = (code: string) =>
			placeJourney(parseJourney(code)!, measure).levels.map((l) => l.score);
		expect(levels('journey\n  A: 1: Me')).toEqual([5, 4, 3, 2, 1]);
		const zero = placeJourney(
			parseJourney('journey\n  A: 1: Me\n  B: 0: Me')!,
			measure
		);
		expect(zero.levels.map((l) => l.score)).toEqual([5, 4, 3, 2, 1, 0]);
		expect(zero.tasks[1].face.y).toBeGreaterThan(zero.tasks[0].face.y);
	});

	it('widen a section’s tasks to fit its name', () => {
		const placed = placeJourney(
			parseJourney(
				'journey\n  section A very long section name for one task\n  X: 3'
			)!,
			measure
		);
		expect(placed.tasks[0].width).toBeGreaterThanOrEqual(
			placed.sections[0].text.width
		);
	});

	it('smile above 3, frown below it', () => {
		expect([5, 3.5, 3, 2].map(moodOf)).toEqual([
			'good',
			'good',
			'neutral',
			'bad'
		]);
	});
});
