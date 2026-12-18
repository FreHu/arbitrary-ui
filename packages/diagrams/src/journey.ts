// Reads Mermaid's user journeys (```mermaid with `journey`) into sections of scored tasks and the
// actors in them: by Mermaid's documentation (https://mermaid.js.org/syntax/userJourney.html). A
// line it can't read, or a score that isn't 1 to 5, leaves the block as its code.
import { mermaidText, sourceLines, titleOf } from './source-lines';

export interface JourneyTask {
	name: string;
	/** Holds how the step feels, 1 (worst) to 5 (best). */
	score: number;
	actors: string[];
}

export interface JourneySection {
	/** Holds the section's name, or '' for tasks written before the first `section`. */
	name: string;
	tasks: JourneyTask[];
}

export interface Journey {
	title: string;
	sections: JourneySection[];
	/** Lists every actor once, in the order they first take part. */
	actors: string[];
}

/** Matches `#` starting a comment, not a character code (`#59;`, `#quot;`). */
const COMMENT = /#(?!\w+;).*$/;

/** Returns the journey `source` holds, or undefined when it isn't one this reads whole. */
export function parseJourney(source: string): Journey | undefined {
	const read = sourceLines(source, /^journey$/i);
	if (!read) return undefined;
	let title = '';
	const sections: JourneySection[] = [];
	const actors: string[] = [];
	for (const written of read.lines) {
		const line = written.replace(COMMENT, '').trim();
		if (!line) continue;
		// Mermaid reads no `;` between statements in a journey.
		if (line.replace(/#\w+;/g, '').includes(';')) return undefined;
		let m: RegExpExecArray | null;
		const titled = titleOf(line);
		if (titled !== undefined) {
			title = mermaidText(titled);
			continue;
		}
		// A section's name holds no `:`; Mermaid reads `section A: 3` as neither section nor task.
		if (/^section\s/i.test(line)) {
			if (line.includes(':')) return undefined;
			sections.push({ name: mermaidText(line.slice(8)), tasks: [] });
			continue;
		}
		if ((m = /^([^:]+):([^:]*)(?::(.*))?$/.exec(line))) {
			const score = m[2].trim();
			if (!/^\d+(?:\.\d+)?$/.test(score)) return undefined;
			const value = Number(score);
			if (value < 1 || value > 5) return undefined;
			const people = (m[3] ?? '')
				.split(',')
				.map((p) => mermaidText(p))
				.filter(Boolean);
			for (const p of people) if (!actors.includes(p)) actors.push(p);
			if (!sections.length) sections.push({ name: '', tasks: [] });
			sections.at(-1)!.tasks.push({
				name: mermaidText(m[1]),
				score: value,
				actors: [...new Set(people)]
			});
			continue;
		}
		return undefined;
	}
	const tasks = sections.flatMap((s) => s.tasks);
	return tasks.length
		? { title, sections: sections.filter((s) => s.tasks.length), actors }
		: undefined;
}
