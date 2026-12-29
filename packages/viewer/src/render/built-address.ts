// Tells an address a formula built from one that stands in the data. A formula in an aui file can put
// values into the address of an image or a sound (`'https://…?d=' + token`), so loading it would send
// them: being allowed to load from a site isn't enough (web-media.ts).
//
// Asked the other way round: an address is built unless the data has it. So whatever way a formula's
// text takes to the page (a cell, markdown, JSON in a text), it can't pass for one of the data's own, and
// a field a formula only passes on is as written.
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import type { RenderSettings } from './context';

/** Names the settings that tell where an address comes from. */
export type AddressSettings = Partial<
	Pick<RenderSettings, 'auiOptions' | 'schemaOptions' | 'root' | 'embeddedData'>
>;

/** Holds a document's texts that could hold an address. */
interface Written {
	/** Holds each one whole. */
	all: Set<string>;
	/** Lists those with more than an address in them: a paragraph, JSON in a text. */
	long: string[];
	/** Remembers the answers for addresses looked for in the long ones. */
	inLong: Map<string, boolean>;
}

const writtenIn = new WeakMap<object, Written>();
const formulasIn = new WeakMap<AuiOptions, boolean>();

/** Tells whether options add a column by a formula: without one, every address is the data's own. */
function hasFormulas(options: AuiOptions | undefined): boolean {
	if (!options) return false;
	let has = formulasIn.get(options);
	if (has === undefined) {
		has = Object.values(options).some((o) => !!o.compute);
		formulasIn.set(options, has);
	}
	return has;
}

function readWritten(data: object): Written {
	const known = writtenIn.get(data);
	if (known) return known;
	const out: Written = { all: new Set(), long: [], inLong: new Map() };
	const seen = new Set<object>([data]);
	const left: object[] = [data];
	const take = (v: unknown) => {
		if (typeof v === 'string') {
			// No address goes without one of these, an entity's & among them (`https&#58;…`).
			if (!/[/\\&]/.test(v) || out.all.has(v)) return;
			out.all.add(v);
			if (/[\s"'<>()]/.test(v)) out.long.push(v);
		} else if (typeof v === 'object' && v !== null && !seen.has(v)) {
			seen.add(v);
			left.push(v);
		}
	};
	for (let at = left.pop(); at; at = left.pop())
		if (Array.isArray(at)) for (const v of at) take(v);
		else
			for (const [k, v] of Object.entries(at)) {
				take(k);
				take(v);
			}
	writtenIn.set(data, out);
	return out;
}

/** Tells whether `text`, an address or a text that holds one, comes from a formula rather than from the data. */
export function isBuilt(s: AddressSettings, text: string): boolean {
	if (!hasFormulas(s.auiOptions) && !hasFormulas(s.schemaOptions)) return false;
	const data = s.embeddedData ?? s.root;
	if (typeof data !== 'object' || data === null) return data !== text;
	const { all, long, inLong } = readWritten(data);
	if (all.has(text)) return false;
	let found = inLong.get(text);
	if (found === undefined) {
		found = long.some((l) => l.includes(text));
		inLong.set(text, found);
	}
	return !found;
}
