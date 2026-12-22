// How JSON text is stored by column. Packed, it is:
//
//   4 bytes    the header's length, highest byte first
//   header     JSON: the text's length in bytes, and the root Path
//   streams    one after the other; the header says where each starts
//
// A path is a place in the document whatever the index: `$[].customer.city` is one path, and every value it
// holds goes into the same streams. Gzip then meets like beside like, field names are written once, and
// numbers, codes and dates become bytes. It works on the text, not on the values: unpacking gives the same
// text, character for character. So integers past 2^53, a missing field beside a null, and values of several
// kinds in one column need no rule of their own.

/** Numbers the kinds of value a path can hold. */
export const Kind = {
	string: 0,
	number: 1,
	true: 2,
	false: 3,
	null: 4,
	/** An object whose keys are fields: each has a path of its own. */
	object: 5,
	array: 6,
	/** An object whose keys are data, such as IDs: its values share one path. */
	map: 7
} as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

/**
 * Describes a stream of whole numbers. Each is stored as how far it is above `low`, in `width` bytes: first
 * the lowest byte of every number, then the next byte of every number, and so on. The high bytes, mostly
 * alike, then lie together.
 */
export type Whole = [at: number, count: number, width: number, low: number];

/** Describes how a column of strings or numbers is stored, whichever of these fits its values. */
export type Column =
	/** Every value is this text. No stream. */
	| { as: 'same'; text: string }
	/** Few distinct values: their list, and which one each value is. */
	| { as: 'list'; texts: string[]; which: Whole }
	/** Whole numbers. */
	| { as: 'whole'; numbers: Whole }
	/** Decimals, as whole numbers of their last place: 1.5 and 0.25 are 150 and 25 with two `places`. */
	| { as: 'decimal'; places: number; numbers: Whole }
	/**
	 * Strings that differ only in their digits, such as `ORD-000123` and dates: the `texts` around the runs of
	 * digits, one more than there are runs, and the runs as numbers, padded with zeros to `least` digits.
	 */
	| { as: 'digits'; texts: string[]; runs: { least: number; numbers: Whole }[] }
	/** Anything else: the values as UTF-8, a line break after each. JSON text never holds a bare one. */
	| { as: 'text'; at: number };

/** Describes everything one path holds. Its values are read in the order they come in the document. */
export interface Path {
	/** The kind of all its values, or the stream of each one's. */
	kinds: Kind | Whole;
	strings?: Column;
	numbers?: Column;
	/** Its objects' fields: each distinct order of keys, a key with its path's place in `children`. */
	shapes?: [key: string, child: number][][];
	/** Which of `shapes` each object has, where there are several. */
	shape?: Whole;
	/** How many items each list or map holds. */
	lengths?: Whole;
	/** The keys of its maps. */
	keys?: Column;
	/** The place in `children` of the path its lists' items and its maps' values share. */
	item?: number;
	children?: Path[];
}

/** Holds the header: the text's length in bytes, and the document's own path. */
export type Header = [bytes: number, root: Path];

/** Sets how many levels deep a document may nest, for a phone's call stack to unpack it. */
export const MAX_DEPTH = 500;
