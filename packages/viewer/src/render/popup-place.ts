// Works out where a popup goes in what shows of the window: a menu at the point it opened, a list
// below its field or above it. Arithmetic only; floating.ts puts it on the page.

/** Holds what shows of the window (viewport.ts's `visiblePart`). */
export interface Room {
	left: number;
	top: number;
	width: number;
	height: number;
}

/** Holds what a popup opens at: a field's box, or a point, its sides then on each other. */
export interface Anchor {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export interface PlaceOptions {
	/** Lines the popup up with the anchor's start (the default), its end or its middle. */
	align?: 'start' | 'end' | 'center';
	/** Lets it slide over the anchor to fit, as a menu does. Else it stays below or above. */
	over?: boolean;
	/** Keeps this much between the anchor and a popup below or above it. */
	gap?: number;
	/** Holds the side it is on already, which it keeps; unset as it opens. */
	side?: 'below' | 'above';
	/** Says the anchor moved on the screen (a scroll, a keyboard coming up): the side may have to change. */
	moved?: boolean;
}

export interface Spot {
	left: number;
	top: number;
	/** Holds the height it scrolls in, where all of it doesn't fit. */
	maxHeight?: number;
	side: 'below' | 'above';
}

/** Keeps this far off the edges of what shows. */
const EDGE = 8;

/** Finds the room at either side of `anchor`, to the edges of what shows. */
const roomBeside = (anchor: Anchor, room: Room) => ({
	before: anchor.left - room.left - EDGE,
	after: room.left + room.width - EDGE - anchor.right
});

/** Gives the most a popup beside `anchor` (placeBeside) can be wide: the room at its roomier side. */
export function widestBeside(anchor: Anchor, room: Room): number {
	const { before, after } = roomBeside(anchor, room);
	return Math.max(0, before, after);
}

/**
 * Places a popup of `size` beside `anchor`, touching it, so the pointer goes from one into the other
 * without leaving both: before it, or after it where only there is room. Its middle is at the height
 * `middle`, or unset its top at the anchor's, as far as what shows lets it.
 */
export function placeBeside(
	size: { width: number; height: number },
	anchor: Anchor,
	room: Room,
	middle?: number
): Omit<Spot, 'side'> {
	const { before, after } = roomBeside(anchor, room);
	const most = room.height - 2 * EDGE;
	const tall = Math.min(size.height, most);
	const top = middle === undefined ? anchor.top : middle - tall / 2;
	return {
		left:
			size.width <= before || before >= after
				? anchor.left - size.width
				: anchor.right,
		top: Math.max(
			room.top + EDGE,
			Math.min(top, room.top + room.height - tall - EDGE)
		),
		maxHeight: size.height > most ? most : undefined
	};
}

/**
 * Places a popup of `size` at `anchor`, inside `room`. A menu (`over`) opens from the anchor, flips
 * left at the edge and slides up at the foot. A list opens below the anchor, or above it where there
 * is no room below and more above, never over it; where neither side fits, it takes the larger and
 * scrolls inside it. It keeps its side while its own size changes, and after the anchor moved only
 * gives it up where it no longer fits there and the other side has more.
 */
export function popupPlace(
	size: { width: number; height: number },
	anchor: Anchor,
	room: Room,
	o: PlaceOptions
): Spot {
	const { width, height } = size;
	const end = room.left + room.width;
	const foot = room.top + room.height;
	const clampLeft = (left: number) =>
		Math.max(room.left + EDGE, Math.min(left, end - width - EDGE));
	const starts = {
		start: anchor.left,
		end: anchor.right - width,
		center: (anchor.left + anchor.right) / 2 - width / 2
	};
	const aligned = starts[o.align ?? 'start'];

	if (o.over) {
		const flipped =
			o.align !== 'center' && anchor.left + width > end - EDGE
				? anchor.right - width
				: aligned;
		const most = room.height - 2 * EDGE;
		const tall = Math.min(height, most);
		const y = anchor.top;
		return {
			left: clampLeft(flipped),
			top:
				y + tall > foot - EDGE
					? Math.max(room.top + EDGE, foot - tall - EDGE)
					: Math.max(room.top, y),
			maxHeight: height > most ? most : undefined,
			side: 'below'
		};
	}

	const gap = o.gap ?? 0;
	const space = {
		below: foot - EDGE - (anchor.bottom + gap),
		above: anchor.top - gap - (room.top + EDGE)
	};
	const other = (side: 'below' | 'above') =>
		side === 'below' ? 'above' : 'below';
	let side =
		o.side
		?? (height <= space.below || space.below >= space.above
			? 'below'
			: 'above');
	if (o.moved && height > space[side] && space[other(side)] > space[side])
		side = other(side);
	const most = Math.max(0, space[side]);
	const tall = Math.min(height, most);
	return {
		left: clampLeft(aligned),
		top: side === 'below' ? anchor.bottom + gap : anchor.top - gap - tall,
		maxHeight: height > most ? most : undefined,
		side
	};
}
