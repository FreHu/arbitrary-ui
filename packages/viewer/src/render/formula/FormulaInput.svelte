<script lang="ts">
	// A box to write a formula in, offering the table's fields and the functions that fit as you type
	// (a combobox: the list follows the cursor's word, the arrows walk it, Enter or Tab takes one).
	// Ctrl+Space opens the list anywhere. The text is colored by a copy under the box, and quotes and
	// brackets close as they open. A mistake shows under the box, with Fix (Ctrl+.) where the parser
	// knows what to write instead, except what is still open at the end of the text while you type
	// there: that's the rest of the formula, not yet written.
	import { tick } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		completeFormula,
		type Completion,
		type Completions
	} from '@arbitrary-ui/core/infer/formula/complete';
	import type { RecordShape } from '@arbitrary-ui/core/infer/formula/shapes';
	import {
		colorTokens,
		fixOf,
		parseFormula,
		type TextFix,
		type TokenColor
	} from '@arbitrary-ui/core/infer/formula/syntax';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { inBackground } from '../in-background';
	import {
		checkFormula,
		type CheckOptions
	} from '@arbitrary-ui/core/infer/formula/check';
	import { kindText, noteText, syntaxText } from './formula-words';

	let {
		value = $bindable(''),
		row,
		label = t('formula.label'),
		valuesOf,
		locale,
		onsubmit
	}: {
		value?: string;
		/** Describes the table's items: the fields offered, and what each holds. */
		row: RecordShape;
		label?: string;
		/** Counts each value of a field, for the note on a text that differs from the values only in case. */
		valuesOf?: CheckOptions['valuesOf'];
		/** Formats the counts in the notes. */
		locale?: string;
		/** Takes the formula on Enter while no suggestion is shown. */
		onsubmit?: (formula: string) => void;
	} = $props();

	const id = $props.id();
	let box = $state<HTMLTextAreaElement>();
	let list = $state<HTMLElement>();
	let copy = $state<HTMLElement>();
	let offered = $state<Completions>();
	let active = $state(0);
	let focused = $state(false);

	// What's wrong shows one at a time: the text's mistakes first, then what the checker notes once the
	// text reads. While you type at the end, what ends there is the rest of the formula, not yet written.
	const problems = $derived(parseFormula(value).problems);
	const notes = $derived(
		problems.length ? [] : checkFormula(value, row, { valuesOf })
	);
	const settled = (end: number) => !focused || end < value.trimEnd().length;
	const problem = $derived.by(() => {
		// A text, a name or a part still open where you type stays quiet until it's closed or you leave.
		const open = (x: (typeof problems)[number]) =>
			x.code === 'unclosedText'
			|| x.code === 'unclosedName'
			|| x.code === 'expected';
		const p = problems.find((x) =>
			open(x) ? settled(x.end) : !focused || x.start < value.trimEnd().length
		);
		if (p)
			return {
				start: p.start,
				end: p.end,
				text: syntaxText(p),
				fix: fixOf(value, p)
			};
		const n = notes.find((x) => settled(x.end));
		return (
			n && { start: n.start, end: n.end, text: noteText(n, locale), fix: n.fix }
		);
	});
	const fix = $derived(problem?.fix);

	/** Names the theme's class for each kind of piece; operators keep the text's own color. */
	const COLOR_CLASS: Record<TokenColor, string> = {
		number: 'au-syntax-number',
		text: 'au-syntax-string',
		boolean: 'au-syntax-boolean',
		keyword: 'au-syntax-keyword',
		function: 'au-syntax-function',
		field: 'au-syntax-variable',
		operator: '',
		punctuation: 'au-syntax-delimiter',
		bad: 'unreadable'
	};

	// The colored copy under the box: each piece with its class, the gaps as written, and the
	// mistake shown under the box underlined where it has a width.
	const pieces = $derived.by(() => {
		const out: { text: string; class: string }[] = [];
		const wrong = problem && problem.end > problem.start ? problem : undefined;
		let at = 0;
		for (const piece of colorTokens(value)) {
			if (piece.start > at)
				out.push({ text: value.slice(at, piece.start), class: '' });
			const bad = wrong && piece.start < wrong.end && piece.end > wrong.start;
			out.push({
				text: value.slice(piece.start, piece.end),
				class: `${COLOR_CLASS[piece.color]}${bad ? ' wrong' : ''}`
			});
			at = piece.end;
		}
		if (at < value.length) out.push({ text: value.slice(at), class: '' });
		return out;
	});

	/** Opens the suggestions for where the cursor is, or closes them where nothing fits. */
	function suggest() {
		if (!box) return;
		const c = completeFormula(value, box.selectionStart, row, valuesOf);
		offered = c?.items.length ? c : undefined;
		active = 0;
	}

	const close = () => (offered = undefined);

	/** Opens the list while a name, a dot, an opening bracket or a quote is typed; closes it otherwise. */
	function typed() {
		if (!box) return;
		const before = value[box.selectionStart - 1] ?? '';
		if (/[\p{L}\p{N}_.`[(,'"]/u.test(before)) suggest();
		else close();
	}

	/** Writes the picked suggestion over the word it completes, and offers what follows a call's `(`. */
	async function take(item: Completion) {
		if (!offered) return;
		const { from, to } = offered;
		// A call gets its closing parenthesis too, the cursor between them, unless one follows already.
		const call = item.insert.endsWith('(') && value[to] !== ')';
		await change(
			{ start: from, end: to, insert: call ? `${item.insert})` : item.insert },
			from + item.insert.length
		);
		if (item.insert.endsWith('(')) suggest();
	}

	/** Gives the closing character of each pair the box completes as it's opened. */
	const CLOSER: Record<string, string> = {
		'(': ')',
		'[': ']',
		"'": "'",
		'"': '"',
		'`': '`'
	};

	/** Tells whether `at` is inside a text in quotes, where a quote typed is text, not a new pair. */
	const inText = (at: number) =>
		colorTokens(value).some(
			(p) =>
				p.color === 'text'
				&& p.start < at
				&& (at < p.end
					|| p.end - p.start < 2
					|| value[p.end - 1] !== value[p.start])
		);

	/**
	 * Types a pair as an editor does: an opening quote or bracket brings its closing one, the cursor
	 * between; typing the closing one where it already is steps over it; a selection is wrapped.
	 * Gives whether it took the key.
	 */
	function pair(key: string): boolean {
		if (!box) return false;
		const start = box.selectionStart;
		const end = box.selectionEnd;
		const next = value[end] ?? '';
		const closes = Object.values(CLOSER).includes(key);
		if (closes && start === end && next === key) {
			inBackground(change({ start, end, insert: '' }, start + 1));
			return true;
		}
		const close = CLOSER[key];
		if (!close) return false;
		const quote = close === key;
		if (quote && inText(start)) return false;
		if (start !== end) {
			const inner = value.slice(start, end);
			inBackground(
				change({ start, end, insert: key + inner + close }, end + 1)
			);
			return true;
		}
		if (next && !/[s)],]/.test(next)) return false;
		if (quote && /[p{L}p{N}_]/u.test(value[start - 1] ?? '')) return false;
		inBackground(
			change({ start, end, insert: key + close }, start + 1).then(() => {
				if (key === '(' || key === '[' || quote) typed();
			})
		);
		return true;
	}

	/** Deletes an empty pair whole when Backspace is pressed between its two halves. */
	function unpair(): boolean {
		if (!box || box.selectionStart !== box.selectionEnd) return false;
		const at = box.selectionStart;
		if (!at || CLOSER[value[at - 1]] !== value[at]) return false;
		inBackground(change({ start: at - 1, end: at + 1, insert: '' }, at - 1));
		return true;
	}

	/** Writes a change into the formula and puts the cursor at `caret`: by default where it was, moved past what changed before it. */
	async function change(c: TextFix, caret?: number) {
		if (!box) return;
		const at = box.selectionStart;
		value = value.slice(0, c.start) + c.insert + value.slice(c.end);
		close();
		await tick();
		const moved = at >= c.end ? at + c.insert.length - (c.end - c.start) : at;
		box.focus();
		box.setSelectionRange(caret ?? moved, caret ?? moved);
	}

	function onkeydown(e: KeyboardEvent) {
		const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
		if (plain && e.key.length === 1 && pair(e.key)) {
			e.preventDefault();
			return;
		}
		if (plain && e.key === 'Backspace' && unpair()) {
			e.preventDefault();
			return;
		}
		if (e.key === '.' && e.ctrlKey && fix) {
			e.preventDefault();
			inBackground(change(fix));
			return;
		}
		if (e.key === ' ' && e.ctrlKey) {
			e.preventDefault();
			suggest();
			return;
		}
		if (offered) {
			const n = offered.items.length;
			if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
				e.preventDefault();
				active = (active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
				return;
			}
			if (e.key === 'Enter' || e.key === 'Tab') {
				e.preventDefault();
				inBackground(take(offered.items[active]));
				return;
			}
			if (e.key === 'Escape') {
				e.stopPropagation();
				close();
				return;
			}
		}
		if (e.key === 'Enter' && !e.shiftKey && onsubmit) {
			e.preventDefault();
			onsubmit(value);
		}
	}

	/**
	 * Finds where a place in the text is drawn: in the colored copy, which lays the text out letter
	 * for letter as the box does. Undefined where the copy has no such place.
	 */
	function placeBox(at: number): DOMRect | undefined {
		if (!copy) return undefined;
		const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
		let left = at;
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const length = n.textContent?.length ?? 0;
			if (left <= length) {
				const range = document.createRange();
				range.setStart(n, left);
				range.setEnd(n, left);
				const r = range.getBoundingClientRect();
				return r.height ? r : undefined;
			}
			left -= length;
		}
		return undefined;
	}

	// Under the word it completes, in the top layer, so a panel's scroll box doesn't cut the list
	// off; kept inside the window.
	$effect(() => {
		if (!list || !box || !offered) return;
		const r = box.getBoundingClientRect();
		const at = placeBox(offered.from);
		const width = Math.max(list.offsetWidth, 200);
		const left = Math.max(
			0,
			Math.min(at?.left ?? r.left, innerWidth - width - 8)
		);
		Object.assign(list.style, {
			left: `${left}px`,
			top: `${(at?.bottom ?? r.bottom) + 2}px`
		});
		if (!list.matches(':popover-open')) list.showPopover();
	});

	$effect(() => {
		list
			?.querySelector(`[aria-selected="true"]`)
			?.scrollIntoView({ block: 'nearest' });
	});

	/** Says what a suggestion is: a function's values, what a field holds, how many items have a value. */
	function detailOf(item: Completion): string {
		if (item.kind === 'function') return item.detail.slice(item.label.length);
		if (item.kind === 'value') return formatCount(Number(item.detail), locale);
		return item.detail && kindText(item.detail);
	}
</script>

<div class="formula-input">
	<div class="field">
		<!-- The colors: the box's own text is transparent over this copy, letter for letter. A space
		     at the end keeps a last empty line its height. -->
		<pre
			bind:this={copy}
			class="form-control highlight"
			aria-hidden="true">{#each pieces as p, i (i)}<span class={p.class}
					>{p.text}</span
				>{/each} </pre>
		<textarea
			bind:this={box}
			bind:value
			class="form-control"
			rows="1"
			spellcheck="false"
			autocomplete="off"
			autocapitalize="off"
			role="combobox"
			aria-label={label}
			aria-expanded={!!offered}
			aria-controls="{id}-list"
			aria-autocomplete="list"
			aria-activedescendant={offered ? `${id}-${active}` : undefined}
			aria-invalid={!!problem}
			aria-describedby={problem ? `${id}-problem` : undefined}
			oninput={typed}
			{@attach (el) => {
				// On the box itself, not delegated to the root as Svelte does: Esc closing the list
				// must stop before a popup around the box takes it as closing the popup.
				el.addEventListener('keydown', onkeydown);
				return () => el.removeEventListener('keydown', onkeydown);
			}}
			onclick={close}
			onfocus={() => (focused = true)}
			onblur={() => {
				focused = false;
				close();
			}}></textarea>
	</div>
	{#if offered}
		<!-- The arrows and Enter in the box choose; a pointer picks here, without taking the focus away. -->
		<ul
			bind:this={list}
			id="{id}-list"
			class="suggestions"
			role="listbox"
			aria-label={t('formula.suggestions')}
			popover="manual"
			onpointerdown={(e) => e.preventDefault()}
		>
			{#each offered.items as item, i (`${item.kind} ${item.label}`)}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li
					id="{id}-{i}"
					role="option"
					aria-selected={i === active}
					class={item.kind}
					onclick={() => inBackground(take(item))}
				>
					<span class="label">{item.label}</span>
					<span class="detail">{detailOf(item)}</span>
				</li>
			{/each}
		</ul>
	{/if}
	{#if problem}
		<p
			id="{id}-problem"
			class="problem"
		>
			<span>{problem.text}</span>
			{#if fix}
				{@const write = fix}
				<button
					class="tool-button compact fix"
					title={t('formula.fixTitle', { write: write.insert })}
					aria-keyshortcuts="Control+."
					onpointerdown={(e) => e.preventDefault()}
					onclick={() => inBackground(change(write))}
				>
					{t('formula.fix')}
				</button>
			{/if}
		</p>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.formula-input {
			display: grid;
			gap: 0.25rem;
		}
		/* The box and its colored copy in one cell, laid out alike so every letter falls on its twin. */
		.field {
			display: grid;
		}
		.field > * {
			grid-area: 1 / 1;
			box-sizing: border-box;
			width: 100%;
			margin: 0;
			white-space: pre-wrap;
			overflow-wrap: anywhere;
			font-family: var(--font-mono);
			/* Code fonts draw >= as one sign, which reads as a character to type. */
			font-variant-ligatures: none;
		}
		.highlight {
			border-color: transparent;
			pointer-events: none;
		}
		textarea {
			/* Grows with what's written, a line at first. */
			field-sizing: content;
			min-height: 0;
			resize: none;
			overflow: hidden;
			background-color: transparent;
			color: transparent;
			caret-color: var(--color-ink);
		}
		.wrong {
			text-decoration: wavy underline var(--color-bad);
			text-decoration-skip-ink: none;
		}
		.unreadable {
			color: var(--color-bad);
		}
		.suggestions {
			position: fixed;
			min-width: 12rem;
			inset: auto;
			margin: 0;
			padding: 0.25rem;
			max-height: 16rem;
			overflow-y: auto;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
			background-color: var(--color-surface);
			box-shadow: var(--shadow-md);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			list-style: none;
		}
		li {
			display: flex;
			gap: 1rem;
			justify-content: space-between;
			padding: 0.125rem 0.5rem;
			border-radius: var(--radius-sm);
			cursor: pointer;
			&[aria-selected='true'] {
				background-color: var(--color-accent-soft);
				color: var(--color-accent);
			}
		}
		.label {
			font-family: var(--font-mono);
			font-variant-ligatures: none;
		}
		.function .label {
			color: var(--color-accent);
		}
		.detail {
			color: var(--color-ink-soft);
			white-space: nowrap;
		}
		.problem {
			display: flex;
			gap: 0.5rem;
			align-items: baseline;
			margin: 0;
			font-size: var(--text-xs);
			color: var(--color-bad);
		}
		.fix {
			color: var(--color-ink);
		}
	}
</style>
