import type { Edit } from './protocol';
import type { Made } from '@arbitrary-ui/core/infer/waiting-renames';

/** Shortens a text to one line of at most `max` characters. */
function short(s: string, max = 40) {
	// JSON would show each quote escaped.
	const words = s.replaceAll('"', "'").replace(/\s+/g, ' ').trim();
	return words.length > max ? `${words.slice(0, max)}…` : words;
}

/**
 * Describes edits in words, for a person asked to allow them and for the agent. The page sends it with a save,
 * and the server builds it again from the edits: what was allowed is what is written.
 */
export function described(
	edits: readonly Edit[],
	max = 40,
	between = '; '
): string {
	return edits
		.map(({ line, was, now }) => {
			if (!was.trim())
				return `line ${line}: added ${short(now, max) || 'space'}`;
			if (!now.trim()) return `line ${line}: removed ${short(was, max)}`;
			return `line ${line}: ${short(was, max)} → ${short(now, max)}`;
		})
		.join(between);
}

/**
 * Describes all a save writes: what is renamed in the aui file `aui` first, as a chat app may show the first lines
 * alone, then the edits.
 */
export const describedSave = (
	edits: readonly Edit[],
	aui: string,
	renames: readonly Made[]
): string =>
	[describedRenames(aui, renames), described(edits)].filter(Boolean).join('; ');

/** Describes what is renamed in the aui file `aui`, in words; empty where nothing is. */
export const describedRenames = (
	aui: string,
	renames: readonly Made[]
): string =>
	renames.length
		? `${aui}: ${renames.map((r) => `${short(r.from)} → ${short(r.to)}${r.kept ? ' (keeps the old too)' : ''}`).join(', ')}`
		: '';
