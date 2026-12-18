// Reads Mermaid's timelines (```mermaid with `timeline`) into sections of periods, each with its
// events: by Mermaid's documentation (https://mermaid.js.org/syntax/timeline.html) and its grammar.
// A line it can't read leaves the block as its code.
import { mermaidText, sourceLines, titleOf } from './source-lines';

export interface TimelinePeriod {
	label: string;
	events: string[];
}

export interface TimelineSection {
	/** Holds the section's name; undefined for the periods written before any `section`. */
	name?: string;
	periods: TimelinePeriod[];
}

export interface Timeline {
	title: string;
	/** Holds the periods in groups: one unnamed group when the timeline has no `section`. */
	sections: TimelineSection[];
}

/** Reads a label as the timeline's grammar keeps it: quotes are text, `<br>` breaks, tags left out. */
const text = (raw: string) => mermaidText(raw, { quotes: false, tags: true });

/**
 * Returns a line's events, the line starting at a `:`: each starts at a `:` with a blank after it,
 * so `10:30` stays one. Returns undefined when one is empty.
 */
function eventsOf(rest: string): string[] | undefined {
	if (!/^:(?:\s|$)/.test(rest)) return undefined;
	const events = rest
		.slice(1)
		.split(/:(?=\s|$)/)
		.map((e) => text(e));
	return events.every(Boolean) ? events : undefined;
}

/** Returns the timeline `source` holds, or undefined when it isn't one this reads whole. */
export function parseTimeline(source: string): Timeline | undefined {
	// `timeline`, `timeline LR`, `timeline TD`; keywords in any case.
	const read = sourceLines(source, /^timeline(?:\s+(?:LR|TD))?$/i);
	if (!read) return undefined;
	const timeline: Timeline = { title: '', sections: [] };
	let period: TimelinePeriod | undefined;
	const group = () => {
		if (!timeline.sections.length) timeline.sections.push({ periods: [] });
		return timeline.sections[timeline.sections.length - 1];
	};
	for (const line of read.lines) {
		let m: RegExpExecArray | null;
		const title = titleOf(line.replace(/^title\b/i, 'title'));
		if (title !== undefined) {
			timeline.title = text(title);
			continue;
		}
		if ((m = /^section\s+(.*)$/i.exec(line))) {
			if (m[1].includes(':')) return undefined;
			timeline.sections.push({ name: text(m[1]), periods: [] });
			continue;
		}
		if (line.startsWith(':')) {
			const events = eventsOf(line);
			if (!period || !events) return undefined;
			period.events.push(...events);
			continue;
		}
		if (/^(?:title|section)$/i.test(line)) return undefined;
		// A period runs to its first `:`, or to a `#`, which comments out the rest of the line
		// (`#59;` is a character, not a comment).
		const end = /:|#(?!\w+;)/.exec(line)?.index ?? line.length;
		if (end === 0) continue;
		const label = text(line.slice(0, end));
		const events = line[end] === ':' ? eventsOf(line.slice(end)) : [];
		if (!label || !events) return undefined;
		period = { label, events };
		group().periods.push(period);
	}
	return timeline.sections.some((s) => s.periods.length) ? timeline : undefined;
}
