import type { Edit } from './protocol';

/**
 * Describes edits in words, for a person asked to allow them and for the agent. The page sends it with a save,
 * and the server builds it again from the edits: what was allowed is what is written.
 */
export function described(
	edits: readonly Edit[],
	max = 40,
	between = '; '
): string {
	const short = (s: string) => {
		// JSON would show each quote escaped.
		const words = s.replaceAll('"', "'").replace(/\s+/g, ' ').trim();
		return words.length > max ? `${words.slice(0, max)}…` : words;
	};
	return edits
		.map(({ line, was, now }) => {
			if (!was.trim()) return `line ${line}: added ${short(now) || 'space'}`;
			if (!now.trim()) return `line ${line}: removed ${short(was)}`;
			return `line ${line}: ${short(was)} → ${short(now)}`;
		})
		.join(between);
}
