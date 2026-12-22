import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { EditorView } from '@codemirror/view';
import { currentCompletions, startCompletion } from '@codemirror/autocomplete';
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
