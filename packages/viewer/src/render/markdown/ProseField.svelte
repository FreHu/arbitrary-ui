<script
	lang="ts"
	module
>
	/** Holds the field that draws markdown as it reads (live-markdown.ts) once its code has loaded. */
	let live: typeof import('./live-markdown') | undefined;
	let loading: Promise<unknown> | undefined;
	const loadLive = () =>
		(loading ??= import('./live-markdown').then((m) => (live = m)));

	/**
	 * Starts loading the field's code before a field opens (Edit turned on), so the first click
	 * opens the live field, not the plain one. Where the code loads from a file of its own (the VS Code
	 * preview), loading takes long enough to see. A failure leaves the plain field, as when a field opens.
	 */
	export function preloadLive() {
		loadLive().catch(() => {});
	}
</script>

<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { soleFence } from '@arbitrary-ui/core/infer/markdown';
	import type { EditorView } from '@codemirror/view';
	import { untrack, type Component } from 'svelte';
	import { fenceComponentFor, type FenceProps } from '../../plugins';
	import { AsTyped, type LiveWrites } from '../as-typed';
	import { inBackground } from '../in-background';
	import { settings } from '../context';
	import { sayLost } from '../lost-edit';
	import { noteField, typedChanged } from '../open-fields';
	import TouchListKeys from './TouchListKeys.svelte';
	import { withoutEmptyEnd } from './list-keys';
	import { cursorTops, holdStill, leftFor, stillPage } from './hold-still';
	import type { Draft, Still } from './prose-editing';
	import { takeFocus } from '../take-focus';
	import { composing } from '../typing';

	/**
	 * Edits one element of a markdown file's text (a paragraph, a heading, a list) as its markdown, in
	 * its place on the page: opened by a click on it while Edit is on (prose-editing.ts). The
	 * markdown reads as it will show, its markup hidden away from the cursor (live-markdown.ts); a plain
	 * field stands in while that loads, or where it can't. Leaving the field or Ctrl+Enter writes the
	 * change, and so does Esc. A change the file refuses keeps the field open, saying why; Esc then closes it
	 * and offers what was typed to copy. What is typed is kept in `draft`, for the field to open again with it when the page
	 * is rendered anew around it (the file changed elsewhere).
	 */
	let {
		source,
		caret,
		draft,
		note,
		placeholder,
		code,
		focus = true,
		still,
		shape,
		save,
		asTyped,
		onclose: closes
	}: {
		/** Holds the element's markdown as written in the file. */
		source: string;
		/** Holds where in the text the caret starts: where the element was clicked. */
		caret: number;
		/** Holds what is typed and where the caret is, and whether the field is writing or done. */
		draft: Draft;
		/** Says something the reader should know before writing, above the field. */
		note?: string;
		/** Says what to type while the field is empty: a new element's. */
		placeholder?: string;
		/** Names the language of a text that is code, not markdown: front matter's. */
		code?: string;
		/** Takes the keyboard as it opens: not where it opens again while the reader types elsewhere. */
		focus?: boolean;
		/** Holds what stays where it is on the screen as the field opens. */
		still?: Still;
		/** Holds the styles of the element it stands for that make its box, so nothing moves (prose-editing.ts, `boxOf`). */
		shape?: string;
		/** Writes the markdown; resolves to why it wasn't, or undefined once written. */
		save: (to: string) => Promise<string | undefined>;
		/** Writes what is typed so far, where the host takes that. */
		asTyped?: LiveWrites<[to: string]>;
		/** Puts the element back: nothing more to write. `keyboard`: the field had it, for the element to take. */
		onclose: (keyboard: boolean) => void;
	} = $props();

	/** Names what tells a screen reader how to leave the field. */
	const leaveId = $props.id();

	const s = settings();

	// The field starts from the draft; the file's text later reaches it only by opening it again.
	// svelte-ignore state_referenced_locally
	let text = $state(draft.text);
	let problem = $state<string>();
	let ready = $state(!!live);
	if (!live)
		loadLive().then(
			() => {
				select(box?.querySelector('textarea'));
				ready = true;
			},
			// The plain field stays.
			() => {}
		);

	/** Holds how long typing pauses before the drawing under the field follows the text. */
	const REDRAW_AFTER = 150;

	// The text the drawing was last made from: what is typed, once typing pauses.
	// svelte-ignore state_referenced_locally
	let settled = $state(text);
	$effect(() => {
		const to = text;
		if (to === settled) return;
		const timer = setTimeout(() => (settled = to), REDRAW_AFTER);
		return () => clearTimeout(timer);
	});

	/** Remembers the last drawing the text made, shown dimmed while what is typed doesn't draw. */
	let lastDrawn:
		| { component: Component<FenceProps>; code: string; lang: string }
		| undefined;

	/**
	 * Draws a code block the page draws (a diagram, a formula) under the field, from what is typed:
	 * only where the field holds that one block. Where the text doesn't draw, the last drawing it
	 * made stays, `stale`; none where its language is one nothing draws.
	 */
	const drawing = $derived.by(() => {
		const fence = soleFence(settled);
		const lang = fence?.lang.toLowerCase();
		if (!fence || !lang || !fenceComponentFor(lang))
			return (lastDrawn = undefined);
		const component = fenceComponentFor(lang, { code: fence.code });
		if (component) {
			lastDrawn = { component, code: fence.code, lang };
			return { ...lastDrawn, stale: false };
		}
		return lastDrawn
			? { ...lastDrawn, stale: true }
			: { component: undefined, stale: true };
	});

	/** Gives the element's markdown the field's text is told from: as saved while it was open, else as it opened. */
	const base = () => draft.saved ?? draft.base ?? source;
	/** Gives what is typed as it would be written. */
	const toWrite = () => {
		// The slash an empty field may open with only asks for the list of blocks (InsertGap).
		if (!base() && ['', '/'].includes(text.trim())) return '';
		return withoutEmptyEnd(text, base());
	};

	/** Tells whether the file has what is typed: as it was, or written since. */
	const inText = () => toWrite() === (draft.live ?? base());

	/** Says why the file didn't take what was typed last. */
	let wrongTyped: string | undefined;
	// svelte-ignore state_referenced_locally
	const typing =
		asTyped
		&& new AsTyped(async () => {
			// What closes the field writes it.
			if (draft.busy || writing || inText()) return true;
			// A block is being picked from the list.
			if (!base() && /^\/\S*$/.test(text.trim())) return true;
			const to = toWrite();
			const was = draft.live;
			if (to === base()) {
				await asTyped.takeBack(true);
				draft.live = undefined;
			} else {
				// Noted first: the page may be drawn anew before the host answers.
				draft.base ??= base();
				draft.live = to;
				wrongTyped = await asTyped.write(to);
				if (wrongTyped !== undefined) {
					draft.live = was;
					return false;
				}
			}
			typedChanged();
			return true;
		});

	/** Remembers the text the file refused: the same again, Esc closes the field instead of trying it anew. */
	let refused: string | undefined;
	/** Holds the write on its way, which tells whether it closed the field. */
	let writing: Promise<boolean> | undefined;
	/** Writes what was typed and closes the field; tells whether it did: refused, it stays open, saying why. */
	function done(): Promise<boolean> {
		if (writing) return writing;
		// Closing it blurs it, which must not write again.
		if (draft.busy) return Promise.resolve(true);
		draft.busy = true;
		typing?.stop();
		if (toWrite() === base()) {
			if (asTyped) return dropped(asTyped);
			onclose(focused());
			return Promise.resolve(true);
		}
		writing = written().finally(() => (writing = undefined));
		return writing;
	}

	/** Takes back what was written as it was typed, then closes. */
	async function dropped(live: LiveWrites<[string]>) {
		await live.takeBack();
		onclose(focused());
		return true;
	}

	async function written() {
		const typed = text;
		const viewer = box?.closest('.au-root');
		const to = withoutEmptyEnd(typed, base());
		const wrong = await save(to);
		if (wrong === undefined && box?.isConnected && text !== typed) {
			// Typed on before the host answered: that is still to be written, so the field stays.
			draft.saved = to;
			draft.live = undefined;
			draft.busy = false;
			typedChanged();
			typing?.hear();
			return true;
		}
		if (wrong === undefined) {
			onclose(focused());
			return true;
		}
		if (!box?.isConnected) {
			// The page was drawn anew meanwhile: nothing is left to say it under.
			sayLost(typed, viewer, wrong);
			return true;
		}
		problem = wrong;
		refused = typed;
		draft.busy = false;
		return false;
	}

	/**
	 * Writes what was typed and keeps the field open, the cursor where it is (Ctrl+S). The page is drawn anew
	 * around it, and the field opens again there (kept-drafts.ts).
	 */
	async function writeOn(): Promise<boolean> {
		if (writing) return writing;
		if (typing) return keep(typing);
		const was = draft.saved;
		const to = withoutEmptyEnd(text, base());
		const typed = text;
		draft.saved = to;
		writing = save(to).then((wrong) => {
			if (wrong === undefined) return true;
			draft.saved = was;
			problem = wrong;
			refused = typed;
			return false;
		});
		const written = await writing.finally(() => (writing = undefined));
		typedChanged();
		return written;
	}

	/** Writes what is typed and has it stay, whatever is typed next. */
	async function keep(live: AsTyped): Promise<boolean> {
		if (!(await live.flush())) {
			problem = wrongTyped;
			refused = text;
			return false;
		}
		await asTyped?.keep();
		draft.saved = draft.live ?? draft.saved;
		draft.live = undefined;
		return true;
	}

	/** Has the field write before the next one opens, or Edit goes off; refused, it takes the keyboard back. */
	async function finish() {
		draft.focused = false;
		const closed = await done();
		if (!closed) {
			box?.scrollIntoView({ block: 'nearest' });
			const typed = box?.querySelector<HTMLElement>('.cm-content, textarea');
			if (typed) takeFocus(typed, { preventScroll: true });
		}
		return closed;
	}
	$effect(() => untrack(() => s.edit)?.opened(finish));

	/** Tells whether the field holds text to write: not once it is written, nor for a new element left empty. */
	function changed() {
		if (writing || typing?.writing) return true;
		if (draft.busy) return false;
		return !inText();
	}
	$effect(() => {
		if (untrack(changed)) typing?.hear();
		return () => typing?.stop();
	});
	// Noted once: what it reads of the text as it opens is no reason to note it again.
	$effect(() =>
		untrack(() =>
			noteField({
				ofText: true,
				changed,
				unsaved: () => !draft.busy && draft.live !== undefined,
				text: () => text,
				finish: (stay) => (stay ? writeOn() : finish())
			})
		)
	);

	let box = $state<HTMLElement>();
	/** Puts the element back, the place the reader went on to staying where it is on the screen. */
	function onclose(keyboard: boolean) {
		const hold = stillPage(box?.closest('.au-markdown-doc'));
		closes(keyboard);
		hold?.();
	}
	$effect(() => {
		if (!box) return;
		cursorTops.set(box, () =>
			draft.focused && field
				? field.coordsAtPos(field.state.selection.main.head)?.top
				: undefined
		);
	});
	/** Tells whether the keyboard is in the field: elsewhere, the reader went on, and it stays there. */
	const focused = () => {
		const root = box?.getRootNode() as Document | ShadowRoot | undefined;
		return !!box?.contains(root?.activeElement ?? null);
	};

	/** Writes and closes on Esc; a text that can't be written is offered to copy, as the field goes. */
	function escape() {
		if (text !== refused && note === undefined) {
			inBackground(done());
			return;
		}
		if (draft.busy) return;
		draft.busy = true;
		typing?.stop();
		if (asTyped) inBackground(asTyped.takeBack());
		const viewer = box?.closest('.au-root');
		onclose(true);
		if (text !== base()) sayLost(text, viewer, t('value.markdownEditDropped'));
	}

	/**
	 * Writes once the keyboard leaves the field, all of it (the text, a code block's language), unless
	 * the field left the page: the page rendered anew around it (prose-editing.ts keeps the draft)
	 * takes it away, which blurs it too.
	 */
	function left(e: FocusEvent) {
		const target = pressed?.[0] ?? e.relatedTarget;
		const page = box?.closest('.au-markdown-doc');
		if (page && target instanceof Element && page.contains(target))
			leftFor(page, target);
		const write = () => {
			if (!box?.isConnected || focused()) return;
			draft.focused = false;
			inBackground(done());
		};
		if (pressed && goesAway(pressed) && text !== base()) inBackground(finish());
		else if (pressed) release = () => setTimeout(write);
		else setTimeout(write);
	}

	/** Holds what the mouse is pressed on, from the outermost in, while it is down. */
	let pressed: EventTarget[] | undefined;
	/** Runs once the mouse is up and its click has landed. */
	let release: (() => void) | undefined;
	/**
	 * Tells whether a press may take the document away or end the editing: one outside the text (another file,
	 * the pencil), or on a link. The text is then written before the click. For one inside, the write waits
	 * until the click has landed: the page drawn anew between press and release would lose it.
	 */
	function goesAway(path: EventTarget[]) {
		const page = box?.closest('.au-markdown-doc');
		if (!page || !path.includes(page)) return true;
		const on = path[0] instanceof Element ? path[0] : undefined;
		return !!on?.closest('a[href]') && !on.closest('.au-prose-editable');
	}
	function released() {
		pressed = undefined;
		release?.();
		release = undefined;
	}

	/** Notes what is selected in the plain field, for the editor that takes its place to go on with. */
	function select(plain: HTMLTextAreaElement | null | undefined) {
		if (!plain) return;
		const { selectionStart: from, selectionEnd: to } = plain;
		const back = plain.selectionDirection === 'backward';
		draft.caret = back ? from : to;
		draft.anchor = back ? to : from;
	}

	function typed(e: Event & { currentTarget: HTMLTextAreaElement }) {
		text = e.currentTarget.value;
		draft.text = text;
		typedChanged();
		typing?.hear();
		select(e.currentTarget);
	}

	function keydown(e: KeyboardEvent) {
		if (composing(e)) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			escape();
		} else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
			e.preventDefault();
			inBackground(done());
		}
	}

	/** Grows the plain field with its text, so the page around it doesn't scroll in a box. */
	function fit(node: HTMLTextAreaElement) {
		void text;
		node.style.height = 'auto';
		node.style.height = `${node.scrollHeight + 2}px`;
	}

	function start(node: HTMLTextAreaElement) {
		const from = draft.anchor ?? caret;
		node.setSelectionRange(
			Math.min(from, caret),
			Math.max(from, caret),
			caret < from ? 'backward' : 'forward'
		);
		if (focus) takeFocus(node, { preventScroll: true });
	}

	/** Says the page was held once, as the field opened. */
	let held = false;
	let field = $state.raw<EditorView>();
	/** Tells whether the cursor is in a list, for the buttons that work in one. */
	let listed = $state(false);

	/** Puts the field that reads as it shows in `node`, from what is typed so far. */
	function editor(node: HTMLElement) {
		if (!live) return;
		const view: EditorView = live.liveMarkdown(node, {
			text: draft.text,
			caret: draft.caret,
			anchor: draft.anchor,
			label: t('value.markdownEditField'),
			describedBy: leaveId,
			placeholder,
			code,
			files: s.filesBeside,
			names: {
				done: t('value.markdownTaskDone'),
				open: t('value.markdownTaskOpen'),
				language: t('common.language'),
				calloutKind: t('value.markdownCalloutKind'),
				calloutTitle: (kind) => t('value.markdownCallout', { kind }),
				codeBlock: t('value.markdownInsertCodeBlock'),
				table: t('common.table'),
				taskList: t('value.markdownInsertTaskList'),
				embed: t('value.markdownInsertEmbed'),
				column: (n) => t('value.markdownInsertColumn', { n })
			},
			onchange: (to, at, anchor) => {
				text = to;
				draft.text = to;
				draft.caret = at;
				draft.anchor = anchor;
				typedChanged();
				typing?.hear();
				listed = !!field && !!live?.inList(field);
			},
			onsave: () => inBackground(done()),
			onclose: escape
		});
		field = view;
		listed = live.inList(view);
		if (focus && draft.focused)
			takeFocus(view.contentDOM, undefined, () => view.focus());
		if (still && !held) {
			const { at, y, end } = still;
			const { doc } = view.state;
			// Typed in: the reader goes on from here, and the place may be gone.
			holdStill(node, y, () => {
				if (view.state.doc !== doc) return undefined;
				if (at === undefined)
					return node.closest('.au-prose-field')?.getBoundingClientRect().top;
				return view.coordsAtPos(at)?.[end ? 'bottom' : 'top'];
			});
		}
		held = true;
		return () => {
			field = undefined;
			view.destroy();
		};
	}
</script>

<svelte:window
	onmousedowncapture={(e) => {
		if (e.button === 0) pressed = e.composedPath();
	}}
	onmouseupcapture={released}
	ondragendcapture={released}
	onblur={released}
/>

<div
	bind:this={box}
	class="au-prose-field"
	style={shape}
	onfocusin={() => (draft.focused = true)}
	onfocusout={left}
>
	{#if note}
		<p
			class="note"
			role="status"
		>
			{note}
		</p>
	{/if}
	<span
		id={leaveId}
		class="sr-only"
	>
		{t('value.markdownEditLeave')}
	</span>
	{#if ready}
		<div
			class="live"
			{@attach editor}
		></div>
	{:else}
		<textarea
			value={text}
			aria-label={t('value.markdownEditField')}
			aria-describedby={leaveId}
			{placeholder}
			spellcheck="true"
			oninput={typed}
			onkeydown={keydown}
			{@attach fit}
			{@attach start}></textarea>
	{/if}
	{#if field && listed}
		{const view = $derived(field)}
		<TouchListKeys
			onpress={(what) => live?.listPresses[what](view)}
			ondone={() => view.contentDOM.blur()}
		/>
	{/if}
	{#if drawing}
		{#if drawing.stale}
			<p
				class="note stale-note"
				role="status"
			>
				{t('value.markdownDrawingStale')}
			</p>
		{/if}
		{#if drawing.component}
			<div class={['au-prose-drawing', { stale: drawing.stale }]}>
				<drawing.component
					code={drawing.code}
					lang={drawing.lang}
				/>
			</div>
		{/if}
	{/if}
	{#if problem}
		<p
			class="problem"
			role="alert"
		>
			{problem}
		</p>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		/* The box is the one the element has under the pointer (hooks.css), in its size (`shape`); a bar along
		   its start, bent with its corners, says it's being edited, in the accent while it has the keyboard. */
		.au-prose-field {
			position: relative;
			&::before {
				content: '';
				position: absolute;
				inset: -0.25rem;
				border-inline-start: 2px solid var(--color-line);
				border-radius: calc(2 * var(--radius-sm));
				pointer-events: none;
			}
			&:focus-within::before {
				border-inline-start-color: var(--color-accent);
			}
		}
		textarea {
			box-sizing: border-box;
			display: block;
			width: 100%;
			padding: 0;
			overflow: hidden;
			resize: none;
			border: none;
			background: transparent;
			color: inherit;
			font: inherit;
			&:focus-visible {
				outline: none;
			}
		}
		.problem {
			margin-block: 0.25rem 0;
			color: var(--color-bad-ink);
			font-size: var(--text-sm);
		}
		/* The drawing of the code being typed, under it; dimmed while the code doesn't draw. */
		.au-prose-drawing {
			margin-block-start: 0.5rem;
			line-height: 1.5;
			transition: opacity 0.15s;
			&.stale {
				opacity: 0.45;
			}
		}
		.note {
			margin-block: 0 0.25rem;
			color: var(--color-muted);
			font-size: var(--text-sm);
		}
		.stale-note {
			margin-block-start: 0.5rem;
		}
	}
</style>
