import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import MonacoEditor from './MonacoEditor.svelte';

const modelText = async () => {
	const { monaco } = await import('./monaco');
	return monaco.editor.getModels().at(-1)?.getValue();
};

it('text set after a big document without line breaks keeps LF line endings', async () => {
	const { rerender } = await render(MonacoEditor, { value: '{}' });
	await expect.poll(modelText, { timeout: 15_000 }).toBe('{}');
	// Past the size where the editor replaces the whole model; one line, nothing to take endings from.
	const big = `[${'1,'.repeat(1_100_000)}1]`;
	await rerender({ value: big });
	await expect.poll(async () => (await modelText())?.length).toBe(big.length);
	await rerender({ value: '{\n\t"a": 1\n}' });
	await expect.poll(modelText).toBe('{\n\t"a": 1\n}');
});
