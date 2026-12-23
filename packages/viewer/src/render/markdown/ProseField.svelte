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
	 * Starts loading the field's code before a field opens (Edit values turned on), so the first click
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
	import type { Component } from 'svelte';
	import { fenceComponentFor, type FenceProps } from '../../plugins';
	import { inBackground } from '../in-background';
	import { settings } from '../context';
	import type { Draft } from './prose-editing';

	/**
	 * Edits one element of a markdown file's text (a paragraph, a heading, a list) as its markdown, in
	 * its place on the page: opened by a click on it while Edit values is on (prose-editing.ts). The
	 * markdown reads as it will show, its markup hidden away from the cursor (live-markdown.ts); a plain
	 * field stands in while that loads, or where it can't. Leaving the field or Ctrl+Enter writes the
	 * change; Esc puts the element back as it was. A change the file refuses keeps the field open,
	 * saying why. What is typed is kept in `draft`, for the field to open again with it when the page
	 * is rendered anew around it (the file changed elsewhere).
	 */
	let {
		source,
		caret,
		draft,
		note,
		placeholder,
		focus = true,
		save,
		onclose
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
		/** Takes the keyboard as it opens: not where it opens again while the reader types elsewhere. */
		focus?: boolean;
		/** Writes the markdown; resolves to why it wasn't, or undefined once written. */
		save: (to: string) => Promise<string | undefined>;
		/** Puts the element back: nothing more to write. `keyboard`: the field had it, for the element to take. */
		onclose: (keyboard: boolean) => void;
	} = $props();

	const s = settings();

	// The field starts from the draft; the file's text later reaches it only by opening it again.
	// svelte-ignore state_referenced_locally
	let text = $state(draft.text);
	let problem = $state<string>();
	let ready = $state(!!live);
	if (!live)
		loadLive().then(
			() => (ready = true),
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

	async function done() {
		// Closing it blurs it, which must not write again.
		if (draft.busy) return;
		draft.busy = true;
		problem = text === source ? undefined : await save(text);
		if (problem === undefined) onclose(focused());
		else draft.busy = false;
	}

	let box = $state<HTMLElement>();
	/** Tells whether the keyboard is in the field: elsewhere, the reader went on, and it stays there. */
	const focused = () => {
		const root = box?.getRootNode() as Document | ShadowRoot | undefined;
		return !!box?.contains(root?.activeElement ?? null);
	};

	function close() {
		draft.busy = true;
		onclose(true);
	}

	/**
	 * Writes once the keyboard leaves the field, all of it (the text, a code block's language), unless
	 * the field left the page: the page rendered anew around it (prose-editing.ts keeps the draft)
	 * takes it away, which blurs it too.
	 */
	function left() {
		setTimeout(() => {
			if (!box?.isConnected || focused()) return;
			draft.focused = false;
			inBackground(done());
		});
	}

	function typed(e: Event & { currentTarget: HTMLTextAreaElement }) {
		text = e.currentTarget.value;
		draft.text = text;
		draft.caret = e.currentTarget.selectionStart;
	}

	function keydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			close();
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
		node.setSelectionRange(caret, caret);
		if (focus) node.focus({ preventScroll: true });
	}

	/** Puts the field that reads as it shows in `node`, from what is typed so far. */
	function editor(node: HTMLElement) {
		if (!live) return;
		const view: EditorView = live.liveMarkdown(node, {
			text: draft.text,
			caret: draft.caret,
			label: t('value.markdownEditField'),
			hint: t('value.markdownEditHint'),
			placeholder,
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
			onchange: (to, at) => {
				text = to;
				draft.text = to;
				draft.caret = at;
			},
			onsave: () => inBackground(done()),
			onclose: close
		});
		if (focus && draft.focused) view.focus();
		return () => view.destroy();
	}
</script>

<div
	bind:this={box}
	class="au-prose-field"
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
	{#if ready}
		<div
			class="live"
			{@attach editor}
		></div>
	{:else}
		<textarea
			value={text}
			aria-label={t('value.markdownEditField')}
			title={t('value.markdownEditHint')}
			{placeholder}
			spellcheck="true"
			oninput={typed}
			onkeydown={keydown}
			{@attach fit}
			{@attach start}></textarea>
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
		/* The text stays where the page had it; a bar in the margin and a faint tint say it's being
		   edited, the bar in the accent while it has the keyboard. Its margins are the element's
		   (prose-editing.ts), so nothing below moves. */
		.au-prose-field {
			margin-inline: -0.625rem 0;
			padding-inline-start: calc(0.625rem - 2px);
			border-inline-start: 2px solid var(--color-line);
			background: var(--color-tint);
			&:focus-within {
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
