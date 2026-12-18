// Places a user journey (journey.ts) for drawing: the actors' legend first, then the tasks left to
// right under their sections' headers, each task's face below it at a height by its score, as
// Mermaid draws it. Pure: text is measured by the function passed in.
import type { Measured } from '@arbitrary-ui/viewer/render/diagram/measure';
import type { Journey } from './journey';

/** Says how a step feels by its score, as Mermaid draws the face: above 3 a smile, below it a frown. */
export type Mood = 'good' | 'neutral' | 'bad';

export interface PlacedJourney {
	width: number;
	height: number;
	title?: { text: Measured; x: number; y: number };
	/** Lists each actor beside its dot; `slot` is its color in the chart palette. */
	legend: {
		name: string;
		text: Measured;
		x: number;
		y: number;
		slot: number;
	}[];
	sections: {
		text: Measured;
		x: number;
		y: number;
		width: number;
		height: number;
	}[];
	tasks: PlacedTask[];
	/** Holds the y of each score's height, 5 at the top. */
	levels: { score: number; y: number }[];
	/** Spans the score area left to right, for its guide lines. */
	scoreX: [number, number];
}

export interface PlacedTask {
	text: Measured;
	x: number;
	y: number;
	width: number;
	height: number;
	/** Holds the y its name is centered on, under the dots. */
	textY: number;
	/** Places a dot per actor in the task, along the box's top, in the legend's colors. */
	dots: { x: number; y: number; slot: number; name: string }[];
	face: { x: number; y: number; score: number; mood: Mood };
}

const PAD = 12;
const GAP = 10;
const MIN_TASK = 96;
const DOT = 5;
const DOT_STEP = 14;
const LEGEND_ROW = 22;
/** Sets the room between two scores' heights. */
const LEVEL = 26;
/** Sets a face's radius. */
export const FACE = 11;

/** Returns the mood a score's face shows. */
export function moodOf(score: number): Mood {
	if (score > 3) return 'good';
	return score < 3 ? 'bad' : 'neutral';
}

/** Places `journey`, its text measured by `measure`. */
export function placeJourney(
	journey: Journey,
	measure: (text: string) => Measured
): PlacedJourney {
	const slotOf = new Map(journey.actors.map((a, i) => [a, i]));
	let top = PAD;
	let title: PlacedJourney['title'];
	if (journey.title) {
		const text = measure(journey.title);
		title = { text, x: 0, y: top + text.height / 2 };
		top += text.height + PAD;
	}

	const legendTexts = journey.actors.map((a) => measure(a));
	const legendWidth = legendTexts.length
		? Math.max(...legendTexts.map((t) => t.width)) + 2 * DOT + 8 + 2 * PAD
		: 0;
	const legend = journey.actors.map((name, i) => ({
		name,
		text: legendTexts[i],
		x: PAD,
		y: top + i * LEGEND_ROW + LEGEND_ROW / 2,
		slot: i
	}));

	// Widths: each task fits its name and its dots; a section too narrow for its name widens its tasks.
	const sectionTexts = journey.sections.map((s) => measure(s.name));
	const headerHeight = journey.sections.some((s) => s.name)
		? Math.max(...sectionTexts.map((t) => t.height)) + 12
		: 0;
	const taskTexts = journey.sections.map((s) =>
		s.tasks.map((t) => measure(t.name))
	);
	const widths = journey.sections.map((s, i) => {
		const own = s.tasks.map((t, k) =>
			Math.max(
				MIN_TASK,
				taskTexts[i][k].width + 20,
				t.actors.length * DOT_STEP + 12
			)
		);
		const room = own.reduce((a, b) => a + b, 0) + GAP * (own.length - 1);
		const short = sectionTexts[i].width + 20 - room;
		return short > 0 ? own.map((w) => w + short / own.length) : own;
	});
	const hasDots = journey.sections.some((s) =>
		s.tasks.some((t) => t.actors.length)
	);
	const textHeight = Math.max(...taskTexts.flat().map((t) => t.height));
	const taskHeight = textHeight + 16 + (hasDots ? DOT_STEP : 0);

	const left = legendWidth + PAD;
	const sections: PlacedJourney['sections'] = [];
	const tasks: PlacedTask[] = [];
	const taskTop = top + headerHeight + (headerHeight ? 6 : 0);
	const scoreTop = taskTop + taskHeight + PAD + FACE;
	// A journey that scores a step 0 gets a sixth level under the usual five.
	const lowest = journey.sections.some((s) => s.tasks.some((t) => t.score < 1))
		? 0
		: 1;
	let x = left;
	journey.sections.forEach((s, i) => {
		const start = x;
		s.tasks.forEach((task, k) => {
			const width = widths[i][k];
			const cx = x + width / 2;
			const dotsFrom = cx - ((task.actors.length - 1) * DOT_STEP) / 2;
			tasks.push({
				text: taskTexts[i][k],
				x,
				y: taskTop,
				width,
				height: taskHeight,
				textY: taskTop + taskHeight - 8 - textHeight / 2,
				dots: task.actors.map((name, d) => ({
					x: dotsFrom + d * DOT_STEP,
					y: taskTop + 4 + DOT,
					slot: slotOf.get(name)!,
					name
				})),
				face: {
					x: cx,
					y: scoreTop + (5 - task.score) * LEVEL,
					score: task.score,
					mood: moodOf(task.score)
				}
			});
			x += width + GAP;
		});
		if (headerHeight)
			sections.push({
				text: sectionTexts[i],
				x: start,
				y: top,
				width: x - GAP - start,
				height: headerHeight
			});
		// Sections sit a little further apart than tasks.
		x += GAP;
	});
	const right = x - 2 * GAP;
	const width = right + PAD;
	if (title) title.x = width / 2;
	const bottom = scoreTop + (5 - lowest) * LEVEL + FACE + PAD;
	return {
		width,
		height: Math.max(bottom, top + journey.actors.length * LEGEND_ROW + PAD),
		title,
		legend,
		sections,
		tasks,
		levels: [5, 4, 3, 2, 1, 0]
			.filter((s) => s >= lowest)
			.map((score) => ({
				score,
				y: scoreTop + (5 - score) * LEVEL
			})),
		scoreX: [left, right]
	};
}
