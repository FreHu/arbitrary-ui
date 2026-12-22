// Changes the values an object's fields or a list's items show, in place, with a table cell's
// gestures: a double-click, or with Edit values on a click or the value's own button (Changeable.svelte).
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { tick, untrack } from 'svelte';
import { notInPlace, samePath, type RenderSettings } from './context';
import { inBackground } from './in-background';
import { sayLost, typedIn } from './lost-edit';
import {
	dayOf,
	flipped,
	readonlyReason,
	refusalAt,
	valueEdit,
	writtenAt,
	type ChangedValue
} from './value-field';
import { DoubleClicks, hasOwnClick, holdsControl } from './table/double-click';
import { pickedRange } from './table/picked-range';
import type { FieldClose, RowEdit } from './table/row-commands';
import { LONG_TEXT } from './table/table-view';
import { sayAt } from './tooltip.svelte.ts';

/** Describes a value shown in place, by what a change of it needs. */
export interface Slot {
	/** Names it among the values beside it: its element's `data-change`. */
	id: string;
	path: Path;
	value: unknown;
	key?: string;
	parent?: unknown;
	options?: FieldOptions;
	label: string;
}

/** Selects what holds values of its own to change: a click inside one is not the outer one's. */
const HOLDERS = '.au-object, .au-list, .au-table';

/** Tells whether the text `el` shows takes several lines there. */
const wraps = (el: Element) =>
	(el.querySelector('.au-text')?.getClientRects().length ?? 0) > 1;

/**
 * Gives where the field of a value outside a table's cells goes: in its place, the text's when it is
 * long or takes several lines, starting from what the reader picked in it.
 */
export function placeAmong(el: Element | undefined, written: string) {
	const shown = el?.querySelector('.au-text');
	const select = shown ? pickedRange(shown, written) : undefined;
	const long =
		/[\r\n]/.test(written)
		|| written.length >= LONG_TEXT
		|| (!!el && wraps(el));
	return (text: boolean): Partial<RowEdit> =>
		text && long ? { among: true, below: true, select } : { among: true };
}

export class FieldEdits {
	readonly #s: RenderSettings;
	/** Lists the values that show, in their order: where Tab goes. */
	readonly #slots: () => Slot[];
	/** Says these values sit elsewhere in the text, or nowhere by themselves (notInPlace). */
	readonly #elsewhere = notInPlace();
	readonly #doubles = new DoubleClicks();
	#root: Element | undefined;
	#open = $state.raw<{ id: string; edit: RowEdit }>();

	constructor(s: RenderSettings, slots: () => Slot[]) {
		this.#s = s;
		this.#slots = slots;
		// The text changed elsewhere while a field is open: it goes on with its value, or closes.
		$effect(() => {
			const open = this.#open;
			if (!open?.edit.now) return;
			const at = open.edit.now();
			const slot = at && this.#slots().find((f) => samePath(f.path, at));
			if (slot?.id === open.id) return;
			untrack(() => {
				if (!slot) {
					this.#open = undefined;
					sayLost(typedIn(open.edit), this.#root);
					return;
				}
				if (open.edit.draft) open.edit.draft.moving = true;
				this.#open = { id: slot.id, edit: open.edit };
			});
		});
	}

	/** Tells whether the values can be changed at all: the host writes the text, and they are its. */
	get able() {
		return (
			!!this.#s.edit
			&& (this.#elsewhere === undefined || this.#elsewhere === 'elsewhere')
		);
	}

	/** Tells whether a click changes a value: Edit values is on. */
	get on() {
		return this.able && !!this.#s.edit?.on;
	}

	/** Gives the field a value is being changed in. */
	at(id: string): RowEdit | undefined {
		return this.#open?.id === id ? this.#open.edit : undefined;
	}

	/** Says why a value can't be changed, while Edit values is on; undefined for one that can. */
	readonly(path: Path, value: unknown): string | undefined {
		if (!this.on) return undefined;
		return this.#elsewhere
			? t('table.editPlace')
			: readonlyReason(this.#s, path, value);
	}

	/** Attaches the gestures to the element around the values; none where they can't be changed. */
	listen = (root: HTMLElement) => {
		if (!this.able) return;
		this.#root = root;
		const on: [string, (e: never) => void][] = [
			['pointerdown', this.#doubles.pointerdown],
			['mousedown', this.#doubles.mousedown],
			['mouseup', this.#doubles.mouseup],
			['click', this.#click],
			['dblclick', this.#dblclick],
			['keydown', this.#keydown]
		];
		for (const [name, f] of on) root.addEventListener(name, f as EventListener);
		return () => {
			for (const [name, f] of on)
				root.removeEventListener(name, f as EventListener);
		};
	};

	/** Finds the value of these an event landed on, not one inside it. */
	#slotOf(target: EventTarget | null) {
		const el = (target as Element).closest<HTMLElement>('[data-change]');
		if (!el || (target as Element).closest(HOLDERS) !== this.#root)
			return undefined;
		const slot = this.#slots().find((f) => f.id === el.dataset.change);
		return slot && { slot, el };
	}

	#click = (e: MouseEvent) => {
		if (!this.on) return;
		const own = !!(e.target as Element).closest('.au-change');
		if (!own && (!this.#doubles.single(e) || hasOwnClick(e.target))) return;
		this.#start(e);
	};

	#dblclick = (e: MouseEvent) => {
		// With Edit values on, the first click did it.
		if (this.on || !this.#doubles.is(e) || hasOwnClick(e.target)) return;
		const at = this.#slotOf(e.target);
		// A yes or no has nothing to type, and flips only on Edit values' click.
		if (!at || holdsControl(at.el) || typeof at.slot.value === 'boolean')
			return;
		this.#start(e);
	};

	#keydown = (e: KeyboardEvent) => {
		if (e.key === 'F2' && (e.target as Element).closest('.au-change'))
			this.#start(e);
	};

	#start(e: Event) {
		const at = this.#slotOf(e.target);
		if (!at) return;
		// Not the table's or the object's around this one.
		e.stopPropagation();
		if (e.type !== 'dblclick') e.preventDefault();
		this.#change(at.slot, at.el);
	}

	/** Opens a value's field, or flips a yes or no; says why where it can't be changed. */
	#change(slot: Slot, el: HTMLElement) {
		const s = this.#s;
		const { path, value: held, label } = slot;
		const why = this.#elsewhere
			? t('table.editPlace')
			: refusalAt(s, path, held);
		const written = why === undefined ? writtenAt(s, path) : undefined;
		if (written === undefined) {
			sayAt(el, why ?? t('table.editPlace'));
			return;
		}
		const v: ChangedValue = {
			path,
			held,
			written,
			label,
			day: dayOf(s, slot.key, held, slot.parent, slot.options)
		};
		const made = flipped(s, v);
		if (made) {
			inBackground(
				made.then((problem) => {
					if (problem !== undefined) sayAt(el, problem);
				})
			);
			return;
		}
		this.#open = {
			id: slot.id,
			edit: valueEdit(s, v, slot.id, placeAmong(el, written))
		};
	}

	/** Closes the field, and goes where its keys asked: back to the value, or on to the next that can be changed. */
	close = (how: FieldClose) => {
		const id = this.#open?.id;
		this.#open = undefined;
		if (id !== undefined && how !== 'away') inBackground(this.#goOn(id, how));
	};

	async #goOn(id: string, how: FieldClose) {
		await tick();
		const slots = this.#slots();
		const from = slots.findIndex((f) => f.id === id);
		const step = { next: 1, previous: -1 }[how as string];
		for (let i = from + (step ?? 0); step && slots[i]; i += step) {
			const slot = slots[i];
			const el = this.#elementOf(slot.id);
			if (!el || typeof slot.value === 'boolean') continue;
			if (refusalAt(this.#s, slot.path, slot.value) !== undefined) continue;
			this.#change(slot, el);
			return;
		}
		const el = this.#elementOf(id);
		const button = el?.querySelector<HTMLElement>('.au-change');
		// With Edit values off the value has no button: the keyboard still goes on from it.
		if (el && !button) el.tabIndex = -1;
		(button ?? el)?.focus({ preventScroll: true });
	}

	#elementOf(id: string) {
		const root = this.#root;
		const named = `[data-change="${CSS.escape(id)}"]`;
		// A list of one item is that item's element too.
		if (root?.matches(named)) return root as HTMLElement;
		return [...(root?.querySelectorAll<HTMLElement>(named) ?? [])].find(
			(el) => el.parentElement?.closest(HOLDERS) === root
		);
	}
}
