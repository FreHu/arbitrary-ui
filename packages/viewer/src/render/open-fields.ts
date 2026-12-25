// Lists the fields open on the page that hold what the reader types until it is written: a value's, a
// markdown text's, a name's. A host that is about to leave the document asks here, whatever kind of field it is.

/** Describes an open field, by what leaving the page needs of it. */
export interface OpenField {
	/** Says it changes the document's text, as a value's does; not a label's, nor the name of a file in a folder. */
	ofText: boolean;
	/** Tells whether it holds something other than what it opened with, not written yet. */
	changed(): boolean;
	/** Writes what is typed and closes the field; resolves to whether it did: refused, it stays open and says why. */
	finish(): Promise<boolean>;
}

const open = new Set<OpenField>();

/** Notes a field as open until the function returned is called. */
export function noteField(field: OpenField): () => void {
	open.add(field);
	return () => void open.delete(field);
}

/** Tells whether an open field holds text that isn't written yet. */
export const typedUnwritten = () => [...open].some((f) => f.changed());

/**
 * Writes what is typed in the open fields; resolves to whether the document has it all: false where a field
 * of its text was refused and is still open.
 */
export async function writeTyped(): Promise<boolean> {
	for (const field of [...open])
		if (field.changed() && !(await field.finish()) && field.ofText)
			return false;
	return true;
}
