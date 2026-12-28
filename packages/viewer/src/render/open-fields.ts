// Lists the fields open on the page that hold what the reader types until it is written: a value's, a
// markdown text's, a name's. A host that is about to leave the document or to save it asks here, whatever kind of
// field it is.

/** Describes an open field, by what leaving the page or saving needs of it. */
export interface OpenField {
	/** Says it changes the document's text, as a value's does; not a label's, nor the name of a file in a folder. */
	ofText: boolean;
	/** Tells whether it holds something other than what it opened with, not written yet. */
	changed(): boolean;
	/** Tells whether what it wrote as it was typed isn't saved yet: Esc takes that back until the reader saves. */
	unsaved?(): boolean;
	/** Gives what is typed in it. */
	text(): string;
	/**
	 * Writes what is typed; resolves to whether it did: refused, the field stays open and says why. `stay`: the
	 * reader saves and types on, so the keyboard stays where it is. Else the field closes.
	 */
	finish(stay: boolean): Promise<boolean>;
}

const open = new Set<OpenField>();
const listeners = new Set<() => void>();

/** Tells who listens (onTyped) that what is typed in a field changed: typed on, written, or let go. */
export function typedChanged() {
	for (const hear of listeners) hear();
}

/** Notes a field as open until the function returned is called. */
export function noteField(field: OpenField): () => void {
	open.add(field);
	// One the page was drawn anew around opens again with what was typed.
	if (field.changed()) typedChanged();
	return () => {
		if (open.delete(field)) typedChanged();
	};
}

/** Runs `hear` each time what is typed in the open fields changes, until the function returned is called. */
export function onTyped(hear: () => void): () => void {
	listeners.add(hear);
	return () => void listeners.delete(hear);
}

const unwritten = () => [...open].filter((f) => f.changed());

/** Tells whether any field is open. */
export const fieldsOpen = () => open.size > 0;

/** Tells whether an open field holds text that isn't written yet. */
export const typedUnwritten = () => unwritten().length > 0;

/** Gives what is typed for the document's text and isn't written yet; undefined where there is nothing. */
export function unwrittenText(): string | undefined {
	const fields = unwritten().filter((f) => f.ofText);
	return fields.length ? fields.map((f) => f.text()).join('\n\n') : undefined;
}

/**
 * Writes what is typed in the open fields (`stay`: OpenField.finish); resolves to whether the document has it
 * all: false where a field of its text was refused and is still open.
 */
export async function writeTyped({ stay = false } = {}): Promise<boolean> {
	const fields = [...open].filter(
		(f) => f.changed() || (stay && f.unsaved?.())
	);
	for (const field of fields)
		if (!(await field.finish(stay)) && field.ofText) return false;
	return true;
}

/** Tells whether a key is the one that saves: a field leaves it to the page, which has the field write first. */
export const isSaveKey = (e: KeyboardEvent) =>
	(e.ctrlKey || e.metaKey)
	&& !e.altKey
	&& !e.shiftKey
	&& e.key.toLowerCase() === 's';

/**
 * Tells whether a key opens VS Code's Command Palette (F1, Ctrl+Shift+P) or Quick Open (Ctrl+P): a field that keeps
 * its keys to itself lets these out, as the window around the page hears them there.
 */
export const isPaletteKey = (e: KeyboardEvent) =>
	(e.key === 'F1' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey)
	|| ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'p');
