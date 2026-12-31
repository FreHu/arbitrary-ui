<!-- Changes a value in place: a field over a table's cell, in the row below it, or where a value or a name shows. -->
<script lang="ts">
	import { flushSync, onMount, untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { activeElement } from '../active-element';
	import { AsTyped } from '../as-typed';
	import { followField } from '../floating';
	import { inBackground } from '../in-background';
	import { chordText } from '../key-list';
	import { sayLost } from '../lost-edit';
	import { toast } from '../toast';
	import { takeFocus } from '../take-focus';
	import {
		isPaletteKey,
		isSaveKey,
		noteField,
		typedChanged
	} from '../open-fields';
	import type { FieldClose, RowEdit } from './row-commands';
	import { composing } from '../typing';

	let {
		edit,
		ondone
	}: {
		edit: RowEdit;
		/** Closes the field: saved, unchanged, or cancelled; `how` says how, and where to go next. */
		ondone: (how: FieldClose) => void;
	} = $props();

	// The edit as the field opened with it: the row it belongs to may be gone by the time it closes.
	const ed = untrack(() => edit);
	/** Holds how the text breaks its lines: a field holds each break as \n, and it is written back as it was. */
	const lineEnd = /\r\n|\r/.exec(ed.value)?.[0] ?? '\n';
	/** Gives a text as the field holds it. */
	function asTyped(text: string) {
		return ed.below ? text.replace(/\r\n?/g, '\n') : text;
	}
	// What it starts as; typing changes it from there.
	let value = $state(ed.draft?.value ?? asTyped(ed.value));
	/** The field holds the value as written in the file (F2), not in the reader's spelling. */
	let plain = $state(ed.draft?.plain ?? false);
	/** Holds what the field started as, in the spelling it now holds: unchanged, nothing is saved. */
	const started = $derived(
		asTyped(plain && ed.asWritten ? ed.asWritten.value : ed.value)
	);

	/**
	 * Swaps the field between the value the way the reader writes it and as written in the file, the
	 * value it opened with in that spelling, selected whole.
	 */
	function swapSpelling() {
		if (!ed.asWritten) return;
		plain = !plain;
		value = plain ? ed.asWritten.value : ed.value;
		problem = undefined;
		live?.hear();
		queueMicrotask(() => input?.select());
	}
	const problemId = $props.id();
	let problem = $state<string>();
	/** Holds the save on its way, which tells whether it closed the field. */
	let saving: Promise<boolean> | undefined;
	/** Holds where the field goes once the save on its way is in. */
	let going: FieldClose | undefined;
	/** Notes the field as closed on the document. */
	let leaves: (() => void) | undefined;
	/** Marks the field closed: the blur its removal sends saves nothing. */
	let closed = false;
	let input = $state<HTMLTextAreaElement>();
	let box = $state<HTMLElement>();
	/** Marks a field over a cell whose text is aligned to its end: it grows toward the start. */
	let end = $state(false);
	/** Marks a field over a cell whose value is on several lines: as wide as the cell, it breaks them where the value did. */
	let wrapped = $state(false);
	/** Says what is said under the field lies over what comes after it, where a table's scroll box would cut it off. */
	const floats = !!(ed.over || ed.among);
	/** Keeps this far (px) from the field, whose focus ring lies around it. */
	const RING = 4;

	/** Shows what is said of the field at it, above everything. */
	function atField(said: HTMLElement) {
		const at = input;
		if (!at || !floats) return;
		// Its text changes with these.
		void [plain, problem];
		const toEnd = end;
		return untrack(() =>
			followField(said, at, {
				anchor: () => {
					const { left, right, top, bottom } = at.getBoundingClientRect();
					return { left, right, top: top - RING, bottom: bottom + RING };
				},
				end: toEnd
			})
		).destroy;
	}
	/** Holds the field's height, which its cell keeps room for. */
	let height = $state(0);

	onMount(() => {
		const cell = ed.over ? box?.closest('td, th') : undefined;
		if (cell) {
			const align = getComputedStyle(cell).textAlign;
			end = align === 'right' || align === 'end';
			wrapped = wraps(cell);
		}
		if (input) takeFocus(input);
		const [start, stop] = ed.draft?.caret ?? ed.select ?? [0, value.length];
		input?.setSelectionRange(start, stop);
		if (ed.draft) ed.draft.moving = false;
		// Drawn anew by the change it made: it ends as the field before it would have.
		if (ed.saving) {
			ed.saving.taken = true;
			inBackground(ends(ed.saving));
		}
		const notes = [
			ed.opened?.(() => save('away')),
			noteField({
				ofText: !!ed.opened,
				changed,
				unsaved: () => !closed && !!ed.live && ed.inFile !== ed.kept,
				text: typed,
				finish: (stay) =>
					stay && live ? writeOn(live) : save(stay ? 'stay' : 'away')
			})
		];
		// Drawn anew before it was written.
		if (changed()) live?.hear();
		leaves = () => notes.forEach((end) => end?.());
		return () => {
			leaves?.();
			live?.stop();
			// Its place is taken: a save still on its way closes nothing.
			closed = true;
		};
	});

	/** Measures the field over a cell. Not by an observer: the room it makes sets off the table's own. */
	const measure = () => (height = (ed.over && input?.offsetHeight) || 0);
	$effect(() => {
		void [value, wrapped];
		measure();
	});

	/** Tells whether a cell's value, which comes after the field, is on several lines. */
	function wraps(cell: Element) {
		const value = document.createRange();
		value.selectNodeContents(cell);
		if (box) value.setStartAfter(box);
		const tops = [...value.getClientRects()]
			.filter((r) => r.width)
			.map((r) => r.top);
		const line = parseFloat(getComputedStyle(cell).lineHeight);
		return Math.max(...tops) - Math.min(...tops) > line / 2;
	}

	/** Gives what is typed as it would be saved: a long text keeps the space and the empty lines around it, as they are part of it. */
	const typed = () => (ed.below ? value : value.trim());

	/** Tells whether the file has the field's text: as it opened, as saved since, or as written while it was typed. */
	function written() {
		return ed.inFile ? holds(ed.inFile) : unchanged();
	}
	const holds = (was: { text: string; plain: boolean }) =>
		typed() === was.text && plain === was.plain;
	/** Tells whether the field holds what it opened with, or what Ctrl+S saved since. */
	const unchanged = () => (ed.kept ? holds(ed.kept) : typed() === started);
	const changed = () => !closed && !written();

	/** Says why the file didn't take what was typed last. */
	let wrongTyped: string | undefined;
	const live =
		ed.live
		&& new AsTyped(async () => {
			// What closes the field writes it.
			if (closed || saving || ed.draft?.moving || !changed()) return true;
			const text = typed();
			const as = plain;
			if (unchanged()) {
				await ed.live?.takeBack(true);
				ed.inFile = ed.kept;
			} else {
				wrongTyped = await ed.live?.write(inLines(text), as);
				if (wrongTyped !== undefined) return false;
				ed.inFile = { text, plain: as };
			}
			typedChanged();
			return true;
		});
	const inLines = (text: string) => text.replaceAll('\n', lineEnd);

	/** Writes what is typed and stays open, as a text editor saves (Ctrl+S). */
	async function writeOn(typing: AsTyped): Promise<boolean> {
		if (saving) return saving;
		if (!(await typing.flush())) {
			if (!closed) problem = wrongTyped;
			return false;
		}
		await ed.live?.keep();
		ed.kept = ed.inFile;
		return true;
	}

	/** Keeps what is typed with the edit: the text may change under the field, which is then drawn on another row. */
	function keep() {
		if (!input) return;
		ed.draft = {
			value,
			plain,
			caret: [input.selectionStart ?? 0, input.selectionEnd ?? 0]
		};
	}

	function close(how: FieldClose) {
		if (closed) return;
		closed = true;
		leaves?.();
		ondone(how);
	}

	/**
	 * Saves what was typed, unless it's what was there, then closes `how`; a problem keeps the field
	 * open, said under it. Tells whether the field is closed.
	 */
	function save(how: FieldClose): Promise<boolean> {
		if (saving) return saving;
		if (closed || ed.draft?.moving) return Promise.resolve(true);
		live?.stop();
		const text = typed();
		// Written as it was typed, it is still to be taken back, or to stay.
		if (ed.live && unchanged()) return drop(ed.live, how);
		if (!ed.live && written()) {
			close(how);
			return Promise.resolve(true);
		}
		// Told of the text as it is before the change.
		const said = ed.says?.(text, plain);
		const viewer = box?.closest('.au-root');
		const done = (plain && ed.asWritten ? ed.asWritten : ed)
			.save(inLines(text))
			.then((wrong) => {
				if (wrong === undefined && said) toast(said, viewer, { tone: 'warn' });
				return wrong;
			});
		const on = { text, how, done };
		ed.saving = on;
		return ends(on);
	}

	/** Takes back what was written as it was typed, then closes: what opens next goes by the text without it. */
	function drop(written: NonNullable<RowEdit['live']>, how: FieldClose) {
		going = how;
		saving = written
			.takeBack()
			.then(() => close(how))
			.then(() => true)
			.finally(() => (saving = undefined));
		return saving;
	}

	/** Has the field end with the save `on` its way. */
	function ends(on: NonNullable<RowEdit['saving']>) {
		going = on.how;
		const ended = saved(on).finally(() => (saving = undefined));
		saving = ended;
		return ended;
	}

	async function saved(on: NonNullable<RowEdit['saving']>) {
		const viewer = box?.closest('.au-root');
		const { text, how } = on;
		const as = plain;
		const wrong = await on.done;
		if (ed.saving === on) ed.saving = undefined;
		if (closed) {
			// Another field took its place meanwhile: nothing is left to say it under.
			if (wrong !== undefined && !on.taken) sayLost(text, viewer, wrong);
			return true;
		}
		problem = wrong;
		if (wrong !== undefined) {
			if (input) takeFocus(input);
			return false;
		}
		if (typed() === text) {
			close(how);
			return true;
		}
		// Typed on before the host answered: that is still to be written, so the field stays.
		ed.inFile = { text, plain: as };
		typedChanged();
		return true;
	}

	/** Says where Enter or Tab goes once the value is saved; undefined for a key that doesn't close the field. */
	function goes(e: KeyboardEvent): FieldClose | undefined {
		const inTable = ed.over || ed.below || ed.among;
		if (e.key === 'Enter' && (!inTable || ed.among)) return 'stay';
		if (e.key === 'Enter') return e.shiftKey ? 'up' : 'down';
		if (e.key === 'Tab' && (inTable || ed.heading))
			return e.shiftKey ? 'previous' : 'next';
		return undefined;
	}

	/** Pastes several lines as one, where the value takes no line break. */
	function onpaste(e: ClipboardEvent) {
		const text = e.clipboardData?.getData('text/plain') ?? '';
		if (ed.below || !/[\r\n]/.test(text)) return;
		e.preventDefault();
		document.execCommand(
			'insertText',
			false,
			text.trim().replace(/\s*[\r\n]+\s*/g, ' ')
		);
	}

	/** Starts a new line at the caret, where the field takes one, as typing it would: Ctrl+Z takes it back. */
	function newLine(e: KeyboardEvent): boolean {
		if (!ed.below || e.key !== 'Enter' || !(e.altKey || e.ctrlKey))
			return false;
		// The one way in that the field's own undo knows.
		document.execCommand('insertText', false, '\n');
		return true;
	}

	/**
	 * Goes on before the host has answered for the text, on a key pressed meanwhile: it is meant for where the
	 * keyboard was sent. A letter lands there by itself, once that has the focus; Tab and Enter are handed on.
	 */
	function goesOn(e: KeyboardEvent): boolean {
		if (!saving || !going || going === 'away' || going === 'stay') return false;
		const moves = e.key === 'Tab' || e.key === 'Enter';
		const types = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
		if (!moves && !types) return false;
		const how = going;
		flushSync(() => close(how));
		if (moves) {
			e.preventDefault();
			activeElement()?.dispatchEvent(new KeyboardEvent('keydown', e));
		}
		return true;
	}

	function onkeydown(e: KeyboardEvent) {
		// The page saves, with what is typed here (writeTyped).
		if (isSaveKey(e) || isPaletteKey(e)) return;
		// The field's keys are its own: not the row's, not the table's.
		e.stopPropagation();
		if (composing(e)) return;
		if (goesOn(e)) return;
		if (newLine(e)) {
			e.preventDefault();
			return;
		}
		const how = goes(e);
		if (how) {
			e.preventDefault();
			inBackground(save(how));
		} else if (e.key === 'Escape') {
			e.preventDefault();
			live?.stop();
			if (!ed.live) close('stay');
			else if (!saving) inBackground(drop(ed.live, 'stay'));
		} else if (e.key === 'F2' && ed.asWritten) {
			e.preventDefault();
			swapSpelling();
		}
	}

	/** Holds when a press began, which takes the keyboard with it. */
	let pressedAt = -Infinity;
	const press = (e: Event) => (pressedAt = e.timeStamp);

	/** Holds how long (ms) the page may take to lose the keyboard after the field in it has. */
	const LEAVES_WITHIN = 100;

	/**
	 * Saves as the keyboard goes elsewhere. Not where nothing took it: a row that changes its place in the table is moved
	 * in the page, which drops the keyboard of the field in it. That gets it back at once. Otherwise the window around
	 * the page may be taking it, which shows a moment later: the field stays open, for the reader to come back to.
	 */
	function left(e: FocusEvent) {
		const taken =
			e.relatedTarget || e.timeStamp - pressedAt < 50 || !document.hasFocus();
		if (taken) {
			inBackground(save('away'));
			return;
		}
		const moves = new MutationObserver(() => undefined);
		const root = box?.getRootNode();
		if (root) moves.observe(root, { childList: true, subtree: true });
		const again = () => {
			const on = activeElement();
			if (closed || !input) return;
			if (input.isConnected && (!on || on === document.body))
				takeFocus(input, { preventScroll: true });
			else if (on !== input) inBackground(save('away'));
		};
		queueMicrotask(() => {
			const moved = moves
				.takeRecords()
				.some((r) => [...r.addedNodes].some((n) => n.contains(input ?? null)));
			moves.disconnect();
			if (moved) again();
			else setTimeout(again, LEAVES_WITHIN);
		});
	}

	const shared = $derived({
		'aria-label': ed.label,
		'aria-invalid': problem !== undefined,
		'aria-describedby': problem || ed.hint ? problemId : undefined,
		onpaste,
		oninput: () => {
			// Dropped or dictated: a line break the value doesn't take.
			if (!ed.below && value.includes('\n')) value = value.replace(/\n+/g, ' ');
			problem = undefined;
			keep();
			typedChanged();
			live?.hear();
		},
		onselect: keep,
		onkeyup: keep,
		onkeydown,
		onblur: left,
		// Neither the row's nor the cell's.
		onclick: (e: MouseEvent) => e.stopPropagation(),
		ondblclick: (e: MouseEvent) => e.stopPropagation()
	});
</script>

<svelte:window
	onpointerdowncapture={press}
	onmousedowncapture={press}
	onresize={measure}
/>

{#if ed.over}
	<!-- Takes no width, and makes the cell as tall as the field over it. -->
	<span
		class="room"
		style:height="{height}px"
	></span>
{/if}
<span
	bind:this={box}
	class={[
		'rename',
		{
			over: ed.over,
			wrapped,
			below: ed.below,
			among: ed.among,
			naming: ed.heading,
			end
		}
	]}
>
	<textarea
		bind:this={input}
		bind:value
		class="form-control field"
		rows="1"
		enterkeyhint={ed.below ? undefined : 'done'}
		{...shared}></textarea>
	{#if ed.below && !problem}
		<span
			class="hint keys-only"
			popover={floats ? 'manual' : undefined}
			{@attach atField}
		>
			{t('table.editNewLine', { key: chordText('Alt+Enter') })}
		</span>
	{/if}
	{#if ed.asWritten && !problem}
		<span
			class="hint keys-only"
			popover={floats ? 'manual' : undefined}
			{@attach atField}
		>
			{plain ? t('table.editYourWay') : t('table.editAsWritten')}
		</span>
	{/if}
	{#if ed.hint && !problem}
		<span
			id={problemId}
			class="hint"
			popover={floats ? 'manual' : undefined}
			{@attach atField}
		>
			{ed.hint}
		</span>
	{/if}
	{#if ed.raw && !problem}
		<span
			class="hint"
			popover={floats ? 'manual' : undefined}
			{@attach atField}
		>
			{t('table.editRaw')}
		</span>
	{/if}
	{#if problem}
		<span
			id={problemId}
			class="problem"
			role="alert"
			popover={floats ? 'manual' : undefined}
			{@attach atField}
		>
			{problem}
		</span>
	{/if}
</span>

<style>
	@layer reset, base, components;
	@layer components {
		.rename {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
			min-width: 0;
		}
		/* On its own, beside its label: room for a value before one is typed. */
		.rename:not(.over, .below, .among, .naming) {
			min-width: min(12rem, 100%);
		}
		.field {
			width: 100%;
			min-width: 6rem;
			padding: 0.125rem 0.375rem;
			font: inherit;
			letter-spacing: inherit;
			text-align: inherit;
			text-wrap: inherit;
			white-space: pre-wrap;
			overflow-wrap: anywhere;
			/* As tall as its text, up to most of the screen. */
			max-height: 70vh;
			resize: none;
			field-sizing: content;
		}
		/* Laid over the cell, whose content stays under it, so the column keeps its width. The box
		   takes the cell's padding: the field starts where the value does, and wraps at the cell's
		   width. A cell too narrow for a few words has the field reach over the ones beside it. It
		   covers the cell, a wrapped value's other lines too. The table puts the cell in position
		   (.au-editing-cell). */
		.rename.over {
			position: absolute;
			inset: 0;
			z-index: 1;
			display: flex;
			flex-direction: row;
			align-items: flex-start;
			padding: inherit;
			background-color: var(--color-canvas);
			--edge: calc(0.375rem + 1px);
		}
		/* Grown toward the start: the overflow of flex-end goes past the start edge. */
		.rename.over.end {
			justify-content: flex-end;
		}
		.over .field {
			--cell: calc(100% + 2 * var(--edge));
			flex: none;
			margin-block-start: calc(-0.125rem - 1px);
			margin-inline: calc(-1 * var(--edge));
			width: auto;
			min-width: var(--cell);
			max-width: max(var(--cell), 10rem);
		}
		.over.wrapped .field {
			width: var(--cell);
			max-width: none;
		}
		.room {
			float: inline-start;
			width: 0;
			/* The field's own padding and border, which lie in the cell's. */
			margin-block-end: calc(-0.25rem - 2px);
		}
		/* As wide as the row below the cell. Its text lies where the opened text did. */
		.below .field {
			margin-inline: calc(-0.375rem - 1px);
			width: calc(100% + 0.75rem + 2px);
			resize: vertical;
		}
		/* In the value's place, the text where it was: the lines around it stay. */
		.among {
			position: relative;
			margin-block: calc(-0.125rem - 1px);
		}
		.among:not(.below) .field {
			margin-inline: calc(-0.375rem - 1px);
			width: auto;
			max-width: min(40rem, 100% + 0.75rem + 2px);
			align-self: flex-start;
		}
		.hint {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			text-align: start;
		}
		/* In the top layer, over what comes after, which stays where it is (atField). */
		:is(.over, .among) :is(.hint, .problem) {
			position: fixed;
			width: max-content;
			max-width: min(24rem, calc(100vw - 1rem));
			padding: 0.125rem 0.375rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-sm, 0.25rem);
			background-color: var(--color-canvas);
			box-shadow: var(--shadow-sm);
			white-space: normal;
		}
		/* In a heading: what is said under the field wraps to its width, so the column stays as wide. */
		.naming {
			flex: 1;
			/* The name stays where it was, and the heading as high. */
			margin-block: calc(-0.125rem - 1px);
			margin-inline-start: calc(-0.375rem - 1px);
			.field {
				min-width: 10rem;
				/* What is typed doesn't widen the column. */
				contain: inline-size;
			}
			:is(.hint, .problem) {
				width: 0;
				min-width: 100%;
				padding-inline: calc(0.375rem + 1px);
				box-sizing: border-box;
				white-space: normal;
				font-weight: 400;
			}
		}
		.problem {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-bad-ink);
			text-align: start;
		}
	}
</style>
