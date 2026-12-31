import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { ChatFile } from './chat-file.svelte.ts';
import { NamedFiles } from './named-files.svelte.ts';
import Unsaved from './Unsaved.svelte';

const nothing = () => {};

it('says how many values changed, and what went wrong', async () => {
	const file = new ChatFile(
		{
			callTool: () => Promise.reject(new Error('Declined.')),
			readResource: () => Promise.resolve({ same: true } as never),
			tellAgent: nothing
		},
		() => Promise.resolve()
	);
	const content = '[{"a": 1, "b": 2}]';
	file.file = {
		name: 'a.json',
		path: '/a.json',
		version: '1',
		writes: true,
		beside: { schemaFiles: {}, folderAui: [] },
		content
	};
	file.draft = content;
	await render(Unsaved, {
		file,
		named: new NamedFiles(file.reader),
		onback: nothing,
		onsave: () => file.save(),
		onundo: nothing,
		onredo: nothing
	});
	await expect.element(page.getByRole('button')).not.toBeInTheDocument();

	file.editing = file.changeable = true;
	file.draft = '[{"a": 10, "b": 20}]';
	await expect
		.element(page.getByRole('status'))
		.toHaveTextContent('2 changes not saved');
	await page.getByRole('button', { name: 'More options' }).click();
	await expect
		.element(page.getByRole('menuitem', { name: 'Discard changes' }))
		.toBeVisible();
	await page.getByRole('button', { name: 'More options' }).click();
	await page.getByRole('button', { name: 'Save (2)' }).click();
	await expect
		.element(page.getByRole('alert'))
		.toHaveTextContent('Not saved: Declined.');
	await expect
		.element(page.getByRole('status'))
		.toHaveTextContent('2 changes not saved');
});
