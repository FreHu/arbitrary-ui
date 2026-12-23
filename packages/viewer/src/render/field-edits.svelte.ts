// Changes the values an object's fields or a list's items show, in place, with a table cell's
// gestures: a double-click, or with Edit values on a click or the value's own button (Changeable.svelte).
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { tick, untrack } from 'svelte';
import { notInPlace, samePath, type RenderSettings } from './context';
import { inBackground } from './in-background';
import { sayLost, typedIn } from './lost-edit';
import {
	changeOf,
	readonlyReason,
	takesField,
	type ShownValue
} from './value-field';
import { DoubleClicks } from './table/double-click';
import { pickedRange } from './table/picked-range';
import type { FieldClose, RowEdit } from './table/row-commands';
import { LONG_TEXT } from './table/table-view';
import { sayAt } from './tooltip.svelte.ts';
import { whenFree } from './when-free';

/** Describes a value shown in place. */
export interface Slot extends ShownValue {
	/** Names it among the values beside it: its element's `data-change`. */
	id: string;
}

/** Selects what holds values of its own to change: a click inside one is not the outer one's. */
export const HOLDERS = '.au-object, .au-list, .au-table';

/** Tells whether the text `el` shows takes several lines there. */
const wraps = (el: Element) =>
	(el.querySelector('.au-text')?.getClientRects().length ?? 0) > 1;

/**
 * Gives where the field of a value outside a table's cells goes: in its place, the text's when it is
 * long or takes several lines, starting from what the reader picked in it.
 */
export function placeAmong(el: Element | undefined, written: string) {
	const select = pickedRange(el, written);
	const long =
		/[\r\n]/.test(written)
		|| written.length >= LONG_TEXT
		|| (!!el && wraps(el));
	return (text: boolean): Partial<RowEdit> =>
		text && long ? { among: true, below: true, select } : { among: true };
}

/**
 * Keeps an open field on its value when the text changes elsewhere: moves it to where the value shows
 * now (`find`), or closes it and gives what was typed to copy. It never stays over another value.
 */
export function followValue<K>(
	open: () => { at: K; edit: RowEdit } | undefined,
	find: (path: Path) => K | undefined,
	move: (to: K | undefined, edit: RowEdit) => void,
	near: () => Element | undefined
) {
	$effect(() => {
		const field = open();
		if (!field?.edit.now) return;
		const { at, edit } = field;
		const path = field.edit.now();
		const to = path && find(path);
		if (to === at) return;
		untrack(() => {
			if (to !== undefined && edit.draft) edit.draft.moving = true;
			move(to, edit);
			if (to === undefined) sayLost(typedIn(edit), near());
		});
	});
}

export class FieldEdits {
	readonly #s: RenderSettings;
	/** Lists the values that show, in their order: where Tab goes. */
	readonly #slots: () => Slot[];
	/** Says these values sit elsewhere in the text, or nowhere by themselves (notInPlace). */
	readonly #elsewhere = notInPlace();
	readonly #doubles = new DoubleClicks();
	#root: Element | undefined;
	#open = $state.raw<{ at: string; edit: RowEdit }>();

	constructor(s: RenderSettings, slots: () => Slot[]) {
		this.#s = s;
		this.#slots = slots;
		followValue(
			() => this.#open,
			(path) => this.#slots().find((f) => samePath(f.path, path))?.id,
			(at, edit) => (this.#open = at === undefined ? undefined : { at, edit }),
			() => this.#root
		);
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
		return this.#open?.at === id ? this.#open.edit : undefined;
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
			['click', this.#press],
			['dblclick', this.#press],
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

	#press = (e: MouseEvent) => {
		const at = this.#slotOf(e.target);
		if (at && this.#doubles.starts(e, this.on, at.slot.value, at.el))
			this.#start(e, at);
	};

	#keydown = (e: KeyboardEvent) => {
		const at = this.#slotOf(e.target);
		if (at && e.key === 'F2' && (e.target as Element).closest('.au-change'))
			this.#start(e, at);
	};

	#start(e: Event, { slot, el }: { slot: Slot; el: HTMLElement }) {
		// Not the table's or the object's around this one.
		e.stopPropagation();
		if (e.type !== 'dblclick') e.preventDefault();
		this.#change(slot, el);
	}

	/** Gives a value as a change of it takes it, with why this place refuses any. */
	#shown = (slot: Slot): ShownValue =>
		this.#elsewhere ? { ...slot, why: t('table.editPlace') } : slot;

	/** Opens a value's field, or flips a yes or no; says why where it can't be changed. */
	#change(slot: Slot, el: HTMLElement) {
		const { edit } = this.#s;
		const change = changeOf(this.#s, this.#shown(slot));
		if ('refused' in change) {
			sayAt(el, change.refused);
			return;
		}
		if ('flip' in change) {
			whenFree(edit, () =>
				inBackground(
					change.flip().then((problem) => {
						if (problem !== undefined) sayAt(el, problem);
					})
				)
			);
			return;
		}
		const place = placeAmong(el, change.written);
		const open = (at: string) =>
			(this.#open = { at, edit: change.field(slot.id, place) });
		if (!edit?.typing) {
			open(slot.id);
			return;
		}
		const from = edit.started();
		whenFree(edit, () => {
			const path = from.now(slot.path);
			const at = this.#slots().find((f) => path && samePath(f.path, path))?.id;
			if (at !== undefined) open(at);
		});
	}

	/** Closes the field, and goes where its keys asked: back to the value, or on to the next that can be changed. */
	close = (how: FieldClose) => {
		const id = this.#open?.at;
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
			if (!el || !takesField(this.#s, this.#shown(slot))) continue;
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
