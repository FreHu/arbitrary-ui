// Put into a tab by background.js when the person chooses "Show in Arbitrary UI…" from the page's
// right-click menu; never registered for any site. Runs in the extension's isolated world, after
// relay.js, and hands it what the person chose:
// - the text they had selected, if any;
// - else, once they click one, a block of the page: hovering outlines the code block, text box or
//   table under the pointer (any other element otherwise), a click takes it, Esc stops.
// It changes nothing on the page but its own outline, and takes it out when done. capture.spec.ts and
// pick.svelte.spec.ts run it.
// Types are named inline: relay.js imports the same names, and plain scripts share one scope.
(() => {
	const marks =
		/** @type {{ arbitraryUiRelay?: import('../src/capture').RelayHandle, arbitraryUiPicker?: { stop(): void } }} */ (
			/** @type {unknown} */ (window)
		);
	const relay = marks.arbitraryUiRelay;
	if (!relay) return;
	// Chosen again while picking: start afresh, with this click's selection.
	marks.arbitraryUiPicker?.stop();

	/** Sets the length of a selection's start that names it in the list. */
	const LABEL_CHARS = 40;

	/**
	 * Gives the selected text, in a text box or on the page, and whether it came from a text box or
	 * a code block: such text keeps its spacing if it turns out not to be data.
	 */
	function selected() {
		const box = document.activeElement;
		if (
			box instanceof HTMLTextAreaElement
			|| (box instanceof HTMLInputElement && box.type === 'text')
		)
			return {
				text: box.value.slice(box.selectionStart ?? 0, box.selectionEnd ?? 0),
				code: true
			};
		const selection = window.getSelection();
		const start = selection?.anchorNode;
		const at = start instanceof Element ? start : start?.parentElement;
		return {
			text: selection?.toString() ?? '',
			code: !!at?.closest('pre, code')
		};
	}

	const chosen = selected();
	if (chosen.text.trim()) {
		const words = chosen.text.trim().replace(/\s+/g, ' ');
		relay.pick({
			text: chosen.text,
			label:
				words.length > LABEL_CHARS ? `${words.slice(0, LABEL_CHARS)}…` : words,
			code: chosen.code
		});
		return;
	}

	/**
	 * Finds the block a pointer over `el` means: the code block, text box or table it is in, else
	 * itself. Not the whole page.
	 * @param {Element | null} el
	 * @returns {Element | null}
	 */
	function blockOf(el) {
		const block = el?.closest('pre, textarea, table') ?? el;
		if (!block || block === document.body || block === document.documentElement)
			return null;
		return block;
	}

	/**
	 * Names a block as a selector would, short: `pre`, `table#prices`, `textarea.payload`.
	 * @param {Element} el
	 */
	function labelOf(el) {
		const tag = el.tagName.toLowerCase();
		if (el.id) return `${tag}#${el.id}`;
		const cls = el.classList[0];
		return cls ? `${tag}.${cls}` : tag;
	}

	/**
	 * Reads a block's text. A table's rows as tab-separated cells, so it reads as a table; a text box's
	 * value; anything else as the page shows it, line breaks kept.
	 * @param {Element} el
	 * @returns {import('../src/capture').PickedBlock}
	 */
	function read(el) {
		const label = labelOf(el);
		if (el instanceof HTMLTableElement) {
			const rows = Array.from(el.rows, (row) =>
				Array.from(row.cells, (cell) =>
					cell.innerText.replace(/\s+/g, ' ').trim()
				).join('\t')
			);
			return { text: rows.join('\n'), label, name: 'table.tsv' };
		}
		if (el instanceof HTMLTextAreaElement)
			return { text: el.value, label, code: true };
		const text = el instanceof HTMLElement ? el.innerText : el.textContent;
		// A code block's text keeps its spacing if it turns out not to be data: shown as code.
		return { text: text ?? '', label, code: el.matches('pre, code') };
	}

	// The outline: fixed over the block, letting the pointer through to what is under it.
	const outline = document.createElement('div');
	outline.setAttribute('aria-hidden', 'true');
	for (const [k, v] of Object.entries({
		position: 'fixed',
		'z-index': '2147483647',
		'pointer-events': 'none',
		'box-sizing': 'border-box',
		border: '2px solid #2563eb',
		'border-radius': '3px',
		background: 'rgba(37, 99, 235, 0.12)',
		display: 'none',
		margin: '0',
		padding: '0'
	}))
		outline.style.setProperty(k, v, 'important');
	document.documentElement.append(outline);
	const cursor = document.documentElement.style.getPropertyValue('cursor');
	document.documentElement.style.setProperty(
		'cursor',
		'crosshair',
		'important'
	);

	/** @type {Element | null} */
	let over = null;
	function place() {
		if (!over) {
			outline.style.setProperty('display', 'none', 'important');
			return;
		}
		const r = over.getBoundingClientRect();
		outline.style.setProperty('display', 'block', 'important');
		outline.style.setProperty('left', `${r.left}px`, 'important');
		outline.style.setProperty('top', `${r.top}px`, 'important');
		outline.style.setProperty('width', `${r.width}px`, 'important');
		outline.style.setProperty('height', `${r.height}px`, 'important');
	}

	/** @param {Event} e */
	const swallow = (e) => {
		e.preventDefault();
		e.stopImmediatePropagation();
	};
	/** @param {MouseEvent} e */
	const onMove = (e) => {
		over = blockOf(
			e.target instanceof Element
				? e.target
				: document.elementFromPoint(e.clientX, e.clientY)
		);
		place();
	};
	/** @param {MouseEvent} e */
	const onClick = (e) => {
		swallow(e);
		const block = blockOf(e.target instanceof Element ? e.target : null);
		if (!block) return;
		stop();
		relay.pick(read(block));
	};
	/** @param {KeyboardEvent} e */
	const onKey = (e) => {
		if (e.key !== 'Escape') return;
		swallow(e);
		stop();
	};
	// The page doesn't see the clicks that pick: they would follow a link or press a button.
	const SWALLOWED = [
		'mousedown',
		'mouseup',
		'pointerdown',
		'pointerup',
		'dblclick',
		'auxclick'
	];
	const opts = { capture: true };
	addEventListener('mousemove', onMove, opts);
	addEventListener('click', onClick, opts);
	addEventListener('keydown', onKey, opts);
	addEventListener('scroll', place, opts);
	addEventListener('resize', place, opts);
	for (const name of SWALLOWED) addEventListener(name, swallow, opts);

	function stop() {
		removeEventListener('mousemove', onMove, opts);
		removeEventListener('click', onClick, opts);
		removeEventListener('keydown', onKey, opts);
		removeEventListener('scroll', place, opts);
		removeEventListener('resize', place, opts);
		for (const name of SWALLOWED) removeEventListener(name, swallow, opts);
		outline.remove();
		document.documentElement.style.setProperty('cursor', cursor);
		delete marks.arbitraryUiPicker;
		relay?.picking(false);
	}
	marks.arbitraryUiPicker = { stop };
	relay.picking(true);
})();
