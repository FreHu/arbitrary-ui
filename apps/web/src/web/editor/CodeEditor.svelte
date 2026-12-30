<script
	lang="ts"
	module
>
	import {
		Annotation,
		Compartment,
		EditorState,
		Transaction,
		type Text
	} from '@codemirror/state';
	import { EditorView, keymap } from '@codemirror/view';
	import { isolateHistory } from '@codemirror/commands';

	/** Holds one of the editors of a text, and that text as the file has it. */
	interface Peer {
		view: EditorView;
		text: () => FileText | undefined;
	}
	/** Holds the editors that edit one text, by their `share` key. */
	const shared: Record<string, Set<Peer>> = {};

	/** Marks a change another editor of the same text made, with that text. */
	const fromPeer = Annotation.define<FileText>();
	/** Marks a change that puts `value` in, with that text. */
	const fromValue = Annotation.define<FileText>();

	/** Sets the size above which lines don't wrap and new text replaces the old with no undo, which would keep a copy of it. */
	const LARGE = 2_000_000;
	/**
	 * Sets the size (characters) above which the editor opens read-only so editing can't trigger
	 * a full `doc.toString()` copy on every keystroke. Measured on indented JSON rows: 148 MB hits
	 * 1.1–2.7 GB heap after typing, 446 MB freezes for 17 s per keystroke at 3.2 GB.
	 */
	export const READ_ONLY_ABOVE = 150_000_000;
	/** Limits formatted pastes, in characters. */
	const FORMAT_PASTE_LIMIT = 200_000;
	const JSON_START = /^\s*[[{]/;

	/**
	 * Tells whether a text is too heavy to color and check: large, or with a line too long for
	 * colors to show anything useful. Both parse on the page: coloring the 20 MB example took
	 * 1.2 s and checking it 0.3 s, 1 MB 68 and 16 ms (measured). A long line is parsed whole to
	 * color any of it.
	 */
	function weigh(doc: Text) {
		const large = doc.length > 1_000_000;
		let longLine = false;
		if (!large && doc.length > 20_000) {
			for (const lines = doc.iterLines(); !lines.next().done && !longLine;)
				longLine = lines.value.length > 20_000;
		}
		return { large, longLine };
	}

	const wrapFor = (length: number) =>
		length > LARGE ? [] : EditorView.lineWrapping;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { EditorLanguage } from './languages';
	import {
		basics,
		jsonAssist,
		colored,
		pageHelp,
		helpChanged,
		type PageHelp,
		type EditorPlace
	} from './codemirror';
	import { forceLinting } from '@codemirror/lint';
	import { changedRange } from '@arbitrary-ui/core/input/changed-range';
	import { FileText } from './file-text';
	import { forget, formatEdits } from './json-service';

	let {
		value = $bindable(''),
		label,
		dark = false,
		measureKey,
		language = 'json',
		uri,
		share,
		onreveal,
		oncursor,
		suggest,
		marks,
		explain,
		opened,
		readOnlyAbove = READ_ONLY_ABOVE
	}: {
		value?: string;
		/** Names the field for a screen reader: what is edited in it. */
		label?: string;
		/**
		 * Names the document `value` is the text of. Text of another one starts at its top; a change to
		 * the same one keeps the cursor and the scroll. Unset, every new text starts at the top.
		 */
		opened?: unknown;
		/** Sets the character count above which the editor locks read-only; defaults to `READ_ONLY_ABOVE`. */
		readOnlyAbove?: number;
		dark?: boolean;
		/** Measures the text again whenever this changes: give it the theme and fonts. */
		measureKey?: string;
		language?: EditorLanguage;
		/** Sets the text's address; lets the JSON schema registered for it apply. */
		uri?: string;
		/** Editors with the same key edit one text; each keeps its own undo history. */
		share?: string;
		/** Is called on Alt+click or Alt+Enter, to show what's at this text offset elsewhere; `from` is the editor, for the pane it sits in. */
		onreveal?: (offset: number, from: Element) => void;
		/** Is called with the cursor's text offset, once it has rested after moving. */
		oncursor?: (offset: number) => void;
		/** Offers keys where one is being typed, from what the page knows (the data's fields). */
		suggest?: PageHelp['suggest'];
		/** Marks problems the page found in the text, with the text they were found in. */
		marks?: PageHelp['marks'];
		/** Says on hover what the value at an offset reads as. */
		explain?: PageHelp['explain'];
	} = $props();

	/** Names the text for the JSON service: its problems and completion are kept per address. */
	const address = $derived(
		uri
			?? `inmemory://arbitrary-ui/${share ?? Math.random().toString(36).slice(2)}.json`
	);

	let el: HTMLDivElement;
	let view: EditorView | undefined;
	const languageSlot = new Compartment();
	const assistSlot = new Compartment();
	const wrapSlot = new Compartment();
	const darkSlot = new Compartment();
	const readOnlySlot = new Compartment();
	/** Remembers what the language slots hold, so they are filled again only when that changes. */
	let configured = '';
	/** Tells whether the text shows plain: too heavy to color, check or explain. */
	let plain = false;
	/** Tells whether the text is too large to edit safely without full-document string copies. */
	let readOnly = $state(false);
	/** Remembers the last text the editor and `value` agreed on, so changes are checked against it instead of reading the whole text. */
	let synced: FileText | undefined;
	/** Remembers which document `synced` was text of (`opened`). */
	let syncedOf: unknown;

	/** Tells whether the text shows as plain text, with no colors or checks. */
	function plainFor(doc: Text) {
		const { large, longLine } = weigh(doc);
		// Markdown's long lines (a query log's base64) are one paragraph to it: cheap to color.
		return large || (longLine && language !== 'markdown');
	}

	/** Lists the language slots' changes the text and language now call for, or none. */
	function languageEffects(doc: Text) {
		plain = plainFor(doc);
		const key = `${plain ? 'plaintext' : language}|${address}`;
		if (key === configured) return [];
		configured = key;
		return [
			languageSlot.reconfigure(plain ? [] : colored(language)),
			assistSlot.reconfigure(
				!plain && language === 'json' ? jsonAssist(address) : []
			)
		];
	}

	/**
	 * Returns what locks the editor: no edits, but the text still selects, copies and searches, by the
	 * keyboard too. After an edit that made the text too large (`byEdit`), Undo still runs, which takes
	 * that edit back; `readOnly` would refuse it.
	 */
	const readOnlyExt = (byEdit: boolean) => [
		EditorState.readOnly.of(!byEdit),
		EditorView.editable.of(false),
		EditorView.contentAttributes.of({ 'aria-readonly': 'true' }),
		EditorState.transactionFilter.of((tr) =>
			tr.docChanged
			&& !tr.annotation(fromValue)
			&& !tr.annotation(fromPeer)
			&& !(byEdit && tr.isUserEvent('undo'))
				? []
				: tr
		)
	];

	/** Lists the read-only slot's change when `doc` crosses `readOnlyAbove`, by an edit or as it was opened, or none. */
	function readOnlyEffects(doc: Text, byEdit = false) {
		const next = doc.length > readOnlyAbove;
		if (next === readOnly) return [];
		readOnly = next;
		return [readOnlySlot.reconfigure(next ? readOnlyExt(byEdit) : [])];
	}

	/** Reformats JSON by edits to its text, which keeps numbers JSON.parse would round. */
	export function format() {
		if (!view || readOnly || language !== 'json' || plainFor(view.state.doc))
			return;
		const changes = formatEdits(address, view.state.doc);
		if (changes.length)
			view.dispatch({
				changes,
				annotations: isolateHistory.of('full'),
				userEvent: 'format'
			});
	}

	/** Turns an offset in `value` into its place in the editor, which counts a \r\n as one character. */
	const docPlace = (offset: number) =>
		Math.min(synced!.toDoc(view!.state.doc, offset), view!.state.doc.length);
	/** Turns a place in the editor into its offset in `value`. */
	const valueOffset = (place: number) => synced!.toText(view!.state.doc, place);

	/** Selects text by offsets in `value` and scrolls it into the middle of the editor. */
	export function select(start: number, end: number) {
		if (!view) return;
		// Called as the editor is shown, before it has noticed: the offsets are into the text now.
		syncText();
		const anchor = docPlace(start);
		const head = docPlace(end);
		view.dispatch({
			selection: { anchor, head },
			effects: EditorView.scrollIntoView(anchor, { y: 'center' })
		});
		view.focus();
	}

	/** Tells where the editor is: its selection and how far it is scrolled, for Back to return to. */
	export function place(): EditorPlace | undefined {
		if (!view) return undefined;
		const { anchor, head } = view.state.selection.main;
		return { anchor, head, top: view.scrollDOM.scrollTop };
	}

	/** Puts the selection and the scroll back where `place` found them, as far as the text still reaches. */
	export function restore(p: EditorPlace) {
		if (!view) return;
		syncText();
		const length = view.state.doc.length;
		view.dispatch({
			selection: {
				anchor: Math.min(p.anchor, length),
				head: Math.min(p.head, length)
			}
		});
		view.scrollDOM.scrollTop = p.top;
	}

	/** Applies transactions, passes edits to the other editors of the text, and reports them. */
	function dispatched(trs: readonly Transaction[], v: EditorView) {
		v.update(trs);
		let changed = false;
		let pasted = 0;
		let moved = false;
		for (const tr of trs) {
			moved ||= !!tr.selection;
			if (!tr.docChanged) continue;
			const told = tr.annotation(fromPeer) ?? tr.annotation(fromValue);
			if (told) synced = told;
			else changed = true;
			if (tr.isUserEvent('input.paste'))
				tr.changes.iterChanges(
					(_a, _b, _c, _d, text) => (pasted += text.length)
				);
		}
		const doc = v.state.doc;
		if (trs.some((tr) => tr.docChanged)) {
			// Before the next frame draws: a paste can turn the text heavy or read-only.
			const effects = [
				...languageEffects(doc),
				...readOnlyEffects(doc, changed)
			];
			if (effects.length) v.dispatch({ effects });
		}
		if (changed) {
			const [first, ...others] = trs;
			synced = synced!.edited(
				first.startState.doc,
				others.reduce((all, tr) => all.compose(tr.changes), first.changes),
				trs.at(-1)!.newDoc
			);
			value = synced.text;
		}
		const peers = share ? shared[share] : undefined;
		if (peers && peers.size > 1) {
			const text = changed ? synced! : undefined;
			for (const tr of trs) {
				if (!tr.docChanged || tr.annotation(fromPeer)) continue;
				const told = text ?? tr.annotation(fromValue)!;
				for (const { view: peer } of peers)
					if (peer !== v)
						peer.dispatch({
							changes: tr.changes,
							annotations: [
								fromPeer.of(told),
								Transaction.addToHistory.of(false)
							]
						});
			}
		}
		// Format pasted JSON, but not big pastes, and not YAML pasted where the language hasn't
		// followed it yet: the JSON formatter would mangle it.
		if (
			pasted
			&& pasted <= FORMAT_PASTE_LIMIT
			&& JSON_START.test(doc.sliceString(0, 4096))
		)
			queueMicrotask(format);
		if (moved && oncursor) restCursor(v);
	}

	let rest: ReturnType<typeof setTimeout> | undefined;
	/** Reports the cursor once it rests: holding an arrow key would look the path up on every line. */
	function restCursor(v: EditorView) {
		clearTimeout(rest);
		rest = setTimeout(
			() => oncursor?.(valueOffset(v.state.selection.main.head)),
			200
		);
	}

	onMount(() => {
		// Nothing renders from who shares a text: a plain Set.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const peers = share ? (shared[share] ??= new Set()) : undefined;
		const other = peers?.values().next().value;
		const doc = EditorState.create({
			doc: other ? other.view.state.doc : value
		}).doc;
		const docLength = doc.length;
		readOnly = docLength > readOnlyAbove;
		const state = EditorState.create({
			doc,
			extensions: [
				basics(),
				languageSlot.of([]),
				assistSlot.of([]),
				wrapSlot.of(wrapFor(docLength)),
				darkSlot.of(EditorView.darkTheme.of(dark)),
				readOnlySlot.of(readOnly ? readOnlyExt(false) : []),
				// Focusable by itself, not only as editable: a text locked while being edited keeps the keyboard.
				EditorView.contentAttributes.of(() => ({
					tabindex: '0',
					...(label && { 'aria-label': label })
				})),
				suggest || marks || explain
					? pageHelp(() => ({
							suggest,
							marks,
							explain,
							value,
							plain,
							docPlace,
							valueOffset
						}))
					: [],
				onreveal
					? [
							EditorView.domEventHandlers({
								mousedown(e, v) {
									if (!e.altKey) return false;
									const at = v.posAtCoords(e);
									if (at !== null) onreveal(valueOffset(at), v.dom);
									return false;
								}
							}),
							keymap.of([
								{
									key: 'Alt-Enter',
									run: (v) => {
										onreveal(valueOffset(v.state.selection.main.head), v.dom);
										return true;
									}
								}
							])
						]
					: []
			]
		});
		// The other editor's document, and so its text: `value` may be ahead of both.
		synced = other?.text() ?? new FileText(value);
		view = new EditorView({
			state,
			parent: el,
			dispatchTransactions: dispatched
		});
		const own: Peer = { view, text: () => synced };
		peers?.add(own);
		const effects = languageEffects(view.state.doc);
		if (effects.length) view.dispatch({ effects });
		syncedOf = opened;
		if (synced.text !== value) value = synced.text;
		return () => {
			clearTimeout(rest);
			const v = view!;
			view = undefined;
			v.destroy();
			if (peers) {
				peers.delete(own);
				if (peers.size) return;
				delete shared[share!];
			}
			forget(address);
		};
	});

	$effect(() => {
		void marks;
		if (!view) return;
		view.dispatch({ effects: helpChanged.of(null) });
		forceLinting(view);
	});

	$effect(() => {
		void language;
		if (!view) return;
		const effects = languageEffects(view.state.doc);
		if (effects.length) view.dispatch({ effects });
	});

	$effect(() => {
		void readOnlyAbove;
		if (!view) return;
		const effects = readOnlyEffects(view.state.doc);
		if (effects.length) view.dispatch({ effects });
	});

	$effect(() => {
		const d = dark;
		view?.dispatch({
			effects: darkSlot.reconfigure(EditorView.darkTheme.of(d))
		});
	});

	$effect(() => {
		void measureKey;
		// After the page's own effects, which set the theme's fonts: the editor measures glyphs.
		const frame = requestAnimationFrame(() => view?.requestMeasure());
		return () => cancelAnimationFrame(frame);
	});

	/**
	 * The editor takes up room on the page. A hidden one (its pane not shown) takes new text only
	 * once shown: a file opened behind a full preview cost the page tens of milliseconds a switch
	 * for an editor nobody saw, and several files passed through become one undo step.
	 */
	let shown = $state(false);
	$effect(() => {
		const ro = new ResizeObserver(([e]) => {
			shown = e.contentRect.width > 0 && e.contentRect.height > 0;
		});
		ro.observe(el);
		return () => ro.disconnect();
	});
	$effect(() => {
		void value;
		if (shown) syncText();
	});

	/**
	 * Puts `value` in the editor, unless it holds it already. Another document starts at its top, as
	 * one undo step; a change to the same one (a value changed in the preview) replaces only the
	 * characters that differ, keeping the cursor, the scroll and the undo history.
	 */
	function syncText() {
		if (!view || value === synced?.text) return;
		const text = value;
		const next = new FileText(text);
		const was = synced;
		const same = syncedOf === opened && opened !== undefined;
		synced = next;
		syncedOf = opened;
		const doc = view.state.doc;
		// Another editor of the same text may have put it there already.
		if (
			text.length <= readOnlyAbove
			&& next.fits(doc)
			&& doc.eq(view.state.toText(text))
		)
			return;
		if (same && was?.fits(doc) && text.length <= readOnlyAbove) {
			const { start, endWas, endNow } = changedRange(was.text, text);
			view.dispatch({
				changes: {
					from: was.toDoc(doc, start),
					to: was.toDoc(doc, endWas),
					insert: text.slice(start, endNow)
				},
				annotations: [
					fromValue.of(next),
					...(text.length > LARGE ? [Transaction.addToHistory.of(false)] : [])
				]
			});
			return;
		}
		view.dispatch({
			changes: { from: 0, to: doc.length, insert: text },
			selection: { anchor: 0 },
			// One undo step; a large text not at all, which would keep a copy of what it replaced.
			annotations: [
				fromValue.of(next),
				text.length > LARGE
					? Transaction.addToHistory.of(false)
					: isolateHistory.of('full')
			],
			effects: [
				wrapSlot.reconfigure(wrapFor(text.length)),
				EditorView.scrollIntoView(0)
			]
		});
	}
</script>

<div class="editor">
	{#if readOnly}
		<div
			class="readonly-note"
			role="status"
		>
			{t('app.editorReadOnly')}
		</div>
	{/if}
	<div
		bind:this={el}
		class="cm-host"
	></div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.editor {
			display: flex;
			flex-direction: column;
			width: 100%;
			height: 100%;
		}
		.readonly-note {
			flex: 0 0 auto;
			padding: 0.35rem 0.75rem;
			font-family: var(--font-sans);
			font-size: 0.75rem;
			color: var(--color-muted);
			background-color: var(--color-tint);
			border-bottom: 1px solid var(--color-line);
		}
		.cm-host {
			flex: 1 1 auto;
			min-height: 0;
		}
	}
</style>
