import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { EditorView } from '@codemirror/view';
import { currentCompletions, startCompletion } from '@codemirror/autocomplete';
import { userEvent } from 'vitest/browser';
import CodeEditor from './CodeEditor.svelte';
import { AUI_URI } from './uris';

/** Finds the editor view rendered in a container. */
const viewIn = (container: HTMLElement) => {
	const el = container.querySelector<HTMLElement>('.cm-editor');
	return el ? EditorView.findFromDOM(el) : null;
};

/** Types text at the cursor as a reader would. */
const type = (view: EditorView, text: string) =>
	view.dispatch(
		view.state.update({
			changes: { from: view.state.selection.main.head, insert: text },
			userEvent: 'input.type'
		})
	);

it('shows the value and gives back what is typed', async () => {
	let value = '{}';
	const { container } = await render(CodeEditor, {
		get value() {
			return value;
		},
		set value(v) {
			value = v;
		}
	});
	const view = viewIn(container)!;
	expect(view.state.doc.toString()).toBe('{}');
	view.dispatch({ selection: { anchor: 1 } });
	type(view, '"a": 1');
	expect(value).toBe('{"a": 1}');
});

it('a selection within the cursor’s line shows through its highlight', async () => {
	const { container } = await render(CodeEditor, { value: '{"name": "Ada"}' });
	container.style.setProperty('--color-ink', 'black');
	container.style.setProperty('--color-subtle', '#eee');
	const view = viewIn(container)!;
	view.dispatch({ selection: { anchor: 10, head: 13 } });
	await expect
		.poll(() => container.querySelector('.cm-selectionBackground'))
		.not.toBeNull();
	// The selection is drawn behind the text: an opaque line would hide it.
	const line = container.querySelector('.cm-activeLine')!;
	expect(getComputedStyle(line).backgroundColor).toMatch(
		/\/ 0?\.\d+\)$|rgba\(.*, 0?\.\d+\)$/
	);
});

it('colors a CSV by column, a quoted delimiter or line break inside its field', async () => {
	const { container } = await render(CodeEditor, {
		value: 'name;amount\n"Smith; John";5\n"two\nlines";7',
		language: 'csv'
	});
	for (const [role, color] of [
		['ink', 'rgb(1, 1, 1)'],
		['key', 'rgb(2, 2, 2)'],
		['muted', 'rgb(3, 3, 3)']
	])
		container.style.setProperty(`--color-${role}`, color);
	/** Finds the color of the token that reads `text`. */
	const colorOf = (text: string) => {
		const el = [...container.querySelectorAll('.cm-line span')].find(
			(s) => s.textContent === text
		);
		return el && getComputedStyle(el).color;
	};
	await expect.poll(() => colorOf('amount')).toBe('rgb(2, 2, 2)');
	expect(colorOf('name')).toBe('rgb(1, 1, 1)');
	expect(colorOf('"Smith; John"')).toBe('rgb(1, 1, 1)');
	expect(colorOf('5')).toBe('rgb(2, 2, 2)');
	expect(colorOf('lines"')).toBe('rgb(1, 1, 1)');
	expect(colorOf('7')).toBe('rgb(2, 2, 2)');
	expect(colorOf(';')).toBe('rgb(3, 3, 3)');
});

it('text set after a big document without line breaks is the text given', async () => {
	const { container, rerender } = await render(CodeEditor, { value: '{}' });
	const big = `[${'1,'.repeat(1_100_000)}1]`;
	await rerender({ value: big });
	await expect.poll(() => viewIn(container)?.state.doc.length).toBe(big.length);
	await rerender({ value: '{\n\t"a": 1\n}' });
	await expect
		.poll(() => viewIn(container)?.state.doc.toString())
		.toBe('{\n\t"a": 1\n}');
});

it('a change to the same document keeps the cursor; another document starts at its top', async () => {
	const doc = {};
	const text = 'sku,price\nA-1,10.50\nB-2,20.00\nC-3,30.00\n';
	const { container, rerender } = await render(CodeEditor, {
		value: text,
		opened: doc,
		language: 'csv'
	});
	const view = viewIn(container)!;
	const near = text.indexOf('C-3');
	view.dispatch({ selection: { anchor: near } });
	// A value changed in the preview, ahead of the cursor: the cursor moves with its text.
	const changed = text.replace('10.50', '11.255');
	await rerender({ value: changed });
	await expect.poll(() => view.state.doc.toString()).toBe(changed);
	expect(view.state.selection.main.head).toBe(near + 1);
	await rerender({ value: 'id\n1\n', opened: {} });
	await expect.poll(() => view.state.doc.toString()).toBe('id\n1\n');
	expect(view.state.selection.main.head).toBe(0);
});

it('editors sharing a key edit one text', async () => {
	const one = await render(CodeEditor, { value: '[]', share: 'spec' });
	const two = await render(CodeEditor, { value: '[]', share: 'spec' });
	const a = viewIn(one.container)!;
	const b = viewIn(two.container)!;
	a.dispatch({ selection: { anchor: 1 } });
	type(a, '1');
	expect(b.state.doc.toString()).toBe('[1]');
	b.dispatch({ selection: { anchor: 2 } });
	type(b, ', 2');
	expect(a.state.doc.toString()).toBe('[1, 2]');
});

it('formatting keeps numbers JSON.parse would round', async () => {
	const { container, component } = await render(CodeEditor, {
		value: '{"id":12345678901234567890}'
	});
	component.format();
	expect(viewIn(container)!.state.doc.toString()).toBe(
		'{\n  "id": 12345678901234567890\n}'
	);
});

it('the options tab offers what the options schema allows', async () => {
	const { container } = await render(CodeEditor, {
		value: '{ "amount": {  } }',
		uri: AUI_URI
	});
	const view = viewIn(container)!;
	view.focus();
	view.dispatch({ selection: { anchor: 14 } });
	startCompletion(view);
	await expect
		.poll(() => currentCompletions(view.state).map((c) => c.label))
		.toContain('format');
});

it("offers the page's keys beside the schema's", async () => {
	const { container } = await render(CodeEditor, {
		value: '{ "" }',
		uri: AUI_URI,
		suggest: (_text: string, offset: number) => ({
			from: offset,
			to: offset,
			options: [
				{
					label: '$.orders[].status',
					apply: '$.orders[].status',
					type: 'variable'
				}
			]
		})
	});
	const view = viewIn(container)!;
	view.focus();
	view.dispatch({ selection: { anchor: 3 } });
	startCompletion(view);
	await expect
		.poll(() => currentCompletions(view.state).map((c) => c.label))
		.toContain('$.orders[].status');
});

it('marks what the page found, only in the text it was found in', async () => {
	const text = '{"id": 1, "id": 2}';
	const mark = {
		from: 10,
		to: 17,
		severity: 'warning' as const,
		message: 'written twice'
	};
	const { container, rerender } = await render(CodeEditor, {
		value: text,
		language: 'markdown',
		marks: { text, list: [mark] }
	});
	await expect
		.poll(() => container.querySelector('.cm-lintRange-warning')?.textContent)
		.toBe('"id": 2');
	await rerender({ marks: { text: 'an older text', list: [mark] } });
	await expect
		.poll(() => container.querySelector('.cm-lintRange-warning'))
		.toBeNull();
});

it('reports schema problems in the options tab', async () => {
	const { container } = await render(CodeEditor, {
		value: '{ "amount": { "format": 5 } }',
		uri: AUI_URI
	});
	await expect
		.poll(
			() =>
				container.querySelector('.cm-lintRange-error, .cm-lintRange-warning'),
			{
				timeout: 5000
			}
		)
		.not.toBeNull();
});

it('opens text past readOnlyAbove as read-only and blocks edits and formatting', async () => {
	let value = '{"a":1}';
	const { container, component, rerender } = await render(CodeEditor, {
		get value() {
			return value;
		},
		set value(v) {
			value = v;
		},
		readOnlyAbove: 5
	});
	const view = viewIn(container)!;
	expect(view.state.readOnly).toBe(true);
	await expect
		.poll(() => container.querySelector('.readonly-note')?.textContent)
		.toMatch(/Read-only/);
	view.dispatch({ selection: { anchor: 1 } });
	type(view, '"b":2,');
	component.format();
	expect(view.state.doc.toString()).toBe('{"a":1}');
	expect(value).toBe('{"a":1}');

	// Switching to a smaller file lifts read-only and hides the notice.
	await rerender({ value: '{}' });
	await expect.poll(() => view.state.readOnly).toBe(false);
	expect(container.querySelector('.readonly-note')).toBeNull();
	view.dispatch({ selection: { anchor: 1 } });
	type(view, '"x":1');
	expect(view.state.doc.toString()).toBe('{"x":1}');
});

/** Holds a bound text, as the page binds it. */
const bound = (text: string) => {
	const box = { text };
	return {
		box,
		props: {
			get value() {
				return box.text;
			},
			set value(v: string) {
				box.text = v;
			}
		}
	};
};

it('undo takes back the paste that made the text too large, and the lock lifts', async () => {
	const { box, props } = bound('{}');
	const { container } = await render(
		CodeEditor,
		Object.assign(props, {
			readOnlyAbove: 20
		})
	);
	const view = viewIn(container)!;
	view.focus();
	view.dispatch({ selection: { anchor: 1 } });
	type(view, '"name": "a long pasted value"');
	await expect
		.poll(() => container.querySelector('.readonly-note'))
		.not.toBeNull();
	type(view, 'more');
	expect(box.text).toBe('{"name": "a long pasted value"}');
	await userEvent.keyboard('{Control>}z{/Control}');
	expect(box.text).toBe('{}');
	await expect.poll(() => container.querySelector('.readonly-note')).toBeNull();
	type(view, '1');
	expect(box.text).toBe('{1}');
});

it('takes a paste itself, the one that locks it and the ones after', async () => {
	const { box, props } = bound('{}');
	const { container } = await render(
		CodeEditor,
		Object.assign(props, { readOnlyAbove: 20 })
	);
	/** Pastes as the browser does, and says whether the page may still take it. */
	const paste = (text: string) => {
		const clipboardData = new DataTransfer();
		clipboardData.setData('text/plain', text);
		return container.querySelector('.cm-content')!.dispatchEvent(
			new ClipboardEvent('paste', {
				clipboardData,
				bubbles: true,
				cancelable: true
			})
		);
	};
	expect(paste('a text longer than the limit ')).toBe(false);
	expect(viewIn(container)!.contentDOM.isContentEditable).toBe(false);
	const pasted = box.text;
	expect(pasted).toContain('longer than');
	expect(paste('[1]')).toBe(false);
	expect(box.text).toBe(pasted);
});

it('a locked editor takes the keyboard: focus by Tab, search by Ctrl+F, no typing', async () => {
	const { box, props } = bound('{"name":"Ada"}');
	const { container } = await render(
		CodeEditor,
		Object.assign(props, {
			readOnlyAbove: 5
		})
	);
	container.style.height = '300px';
	const content = container.querySelector('.cm-content')!;
	await userEvent.keyboard('{Tab}');
	expect(document.activeElement).toBe(content);
	(document.activeElement as HTMLElement).blur();
	await userEvent.click(container.querySelector('.cm-line')!);
	expect(document.activeElement).toBe(content);
	await userEvent.keyboard('x{Enter}{Backspace}');
	expect(box.text).toBe('{"name":"Ada"}');
	await userEvent.keyboard('{Control>}f{/Control}');
	await expect.poll(() => container.querySelector('.cm-search')).not.toBeNull();
});

it.each(['as it is mounted', 'after it'])(
	'finds places in a file with Windows line ends opened %s, and keeps them in an edit',
	async (when) => {
		const text = '{\r\n"a": 1,\r\n"b": 2\r\n}';
		let at = -1;
		let revealed = -1;
		const { box, props } = bound(when === 'after it' ? '{}' : text);
		const { container, component, rerender } = await render(
			CodeEditor,
			Object.assign(props, {
				opened: text,
				oncursor: (offset: number) => (at = offset),
				onreveal: (offset: number) => (revealed = offset),
				explain: (offset: number) => ({
					from: offset,
					to: offset + 1,
					text: text[offset]
				})
			})
		);
		container.style.height = '300px';
		if (when === 'after it') {
			await rerender({ value: text });
			box.text = text;
		}
		const view = viewIn(container)!;
		await expect.poll(() => view.state.doc.lines).toBe(4);
		const b = text.indexOf('"b"');
		component.select(b, b + 3);
		const { from, to } = view.state.selection.main;
		expect(view.state.sliceDoc(from, to)).toBe('"b"');
		await expect.poll(() => at).toBe(b + 3);
		await userEvent.keyboard('{Alt>}{Enter}{/Alt}');
		expect(revealed).toBe(b + 3);
		if (when === 'after it') return;
		type(view, 'c');
		expect(box.text).toBe(text.replace('"b"', '"b"c'));
	}
);

it('a value changed in a file with Windows line ends keeps the cursor and the marks in place', async () => {
	const opened = {};
	const text = 'sku,price\r\nA-1,10.50\r\nB-2,20.00\r\n';
	const mark = (of: string) => ({
		text: of,
		list: [
			{
				from: of.indexOf('B-2'),
				to: of.indexOf('B-2') + 3,
				severity: 'warning' as const,
				message: 'twice'
			}
		]
	});
	const { container, rerender } = await render(CodeEditor, {
		value: text,
		opened,
		language: 'csv',
		marks: mark(text)
	});
	const view = viewIn(container)!;
	await expect
		.poll(() => container.querySelector('.cm-lintRange-warning')?.textContent)
		.toBe('B-2');
	view.dispatch({ selection: { anchor: view.state.doc.line(3).from } });
	const changed = text.replace('10.50', '11.255');
	await rerender({ value: changed, marks: mark(changed) });
	await expect
		.poll(() => view.state.doc.toString())
		.toBe(changed.replaceAll('\r\n', '\n'));
	expect(view.state.selection.main.head).toBe(view.state.doc.line(3).from);
});

it('editors sharing a file with Windows line ends keep them', async () => {
	const { box, props } = bound('1\r\n2');
	const one = await render(
		CodeEditor,
		Object.assign(props, {
			share: 'crlf'
		})
	);
	const two = bound('1\r\n2');
	const other = await render(
		CodeEditor,
		Object.assign(two.props, {
			share: 'crlf'
		})
	);
	expect(two.box.text).toBe('1\r\n2');
	type(viewIn(one.container)!, '0');
	expect(box.text).toBe('01\r\n2');
	type(viewIn(other.container)!, '9');
	expect(two.box.text).toBe('901\r\n2');
});

it('toggles read-only when switching into a text past readOnlyAbove', async () => {
	const { container, rerender } = await render(CodeEditor, {
		value: '{}',
		readOnlyAbove: 10
	});
	const view = viewIn(container)!;
	expect(view.state.readOnly).toBe(false);
	expect(container.querySelector('.readonly-note')).toBeNull();

	await rerender({ value: '{"name":"Ada"}' });
	await expect.poll(() => view.state.readOnly).toBe(true);
	expect(container.querySelector('.readonly-note')).not.toBeNull();
});
