// Carries what is typed in a markdown field over the page rendering anew around it (the file changed
// elsewhere): the field opens again where its element or gap is now, in whichever block that is, or says it
// is lost, with what was typed to copy.
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { tick } from 'svelte';
import type { ValueEditing } from '../context';
import { inBackground } from '../in-background';
import { sayLost } from '../lost-edit';
import type { Draft, Still } from './prose-editing';
import { whenFree } from '../when-free';

/** Holds what is typed in a field that left the page: on an element (`part`), or of a new one after `at` (`gap`). */
export interface KeptDraft {
	kind: 'part' | 'gap';
	/** Holds the editing the field was opened with, which `at` is a path of. */
	edit: ValueEditing;
	at: Path;
	draft: Draft;
	/** Opens a list on a new item at its end, of the list as it is by then. */
	adds?: boolean;
	/** Says something was typed in it: lost otherwise, it goes without a word. */
	typed: boolean;
	/** Holds what stays where it is on the screen as the field opens. */
	still?: Still;
}

/** Opens a kept field again where `at` is its place now; says whether it did. */
type Claim = (kept: KeptDraft, at: Path) => boolean;

/** Holds who can open a field, by the document's edits: another file never gets it. */
const claims = new WeakMap<ValueEditing, Set<Claim>>();

/** Offers a field left on the page before to `claim`, until the function returned is called. */
export function claimDrafts(edit: ValueEditing, claim: Claim): () => void {
	const all = claims.get(edit) ?? new Set();
	claims.set(edit, all.add(claim));
	return () => void all.delete(claim);
}

/**
 * Keeps a field that is leaving the page, for the page drawn next to open it again: what is typed in it, or
 * the keyboard alone, as the reader is about to type.
 */
export function keepDraft(edit: ValueEditing, kept: KeptDraft) {
	inBackground(
		tick().then(() => {
			if ((kept.draft.live ?? kept.draft.saved) !== undefined)
				kept = goesOn(edit, kept);
			const at = kept.edit.now(kept.at);
			const all = [...(claims.get(edit) ?? [])];
			// None left: the document itself is gone, and its fields with it, or its host ended the editing.
			if (!all.length && edit.on) return;
			const opened = at && all.some((claim) => claim(kept, at));
			if (!opened && kept.typed) sayLost(kept.draft.text);
		})
	);
}

/**
 * Gives the field to open for one whose text was written while it was open (Ctrl+S, or as it was typed): on the element that text is
 * now, for the reader to type on, a new element's too. Where it became several (two paragraphs), on the one
 * the cursor is in.
 */
function goesOn(edit: ValueEditing, kept: KeptDraft): KeptDraft {
	const { saved: byKey = '', live, ...rest } = kept.draft;
	const draft = { ...rest, base: undefined };
	// The page doesn't have it yet: the field stays what it is, on the text it opened with.
	if (kept.edit.behind) return { ...kept, typed: true };
	const saved = live ?? byKey;
	const on = kept.edit.proseWritten(draft.caret);
	const one = !!on && edit.prose(on.at)?.trimEnd() === saved.trimEnd();
	// Typed on, and what was written is several elements now: it stays as it is.
	if (!on || (!one && draft.text !== saved)) return { ...kept, typed: true };
	return {
		kind: 'part',
		edit: edit.started(),
		at: on.at,
		draft: one ? draft : { ...draft, caret: on.offset, anchor: undefined },
		typed: one && draft.text !== saved
	};
}

/** Opens a field once the one open has written its text: where its place is by then, as the page may be drawn anew. */
export const openNext = (edit: ValueEditing, next: KeptDraft) =>
	whenFree(edit, () => keepDraft(edit, next));
