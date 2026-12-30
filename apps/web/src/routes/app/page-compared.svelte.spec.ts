// A comparison across a reload: the files, which way round they are, and what their items match by.
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { freshFolder, writeFile } from '#web/workspace/opfs-testing.ts';
import { openFiles } from './open-files-testing';
import {
	forgetTile,
	NOTHING_KEPT,
	openApp,
	refreshApp,
	rememberFolder
} from './page-testing';

const BEFORE = 'id,city\n1,Brno\n2,Ostrava\n';
const AFTER = 'id,city\n1,Brno\n3,Plzen\n';
const BARE = { layout: 'side', panes: 'files,preview' };
const KEPT = 'arbitrary-ui:compared';

const swap = () => page.getByRole('button', { name: t('diff.swap') });
const match = () => page.getByRole('combobox', { name: t('diff.matchedBy') });
const direction = (before: string, after: string) =>
	expect
		.element(page.getByText(t('diff.comparing', { before, after })), {
			timeout: 5000
		})
		.toBeVisible();

/** Turns the comparison round and matches its items by their position. */
async function turnAndMatch() {
	await swap().click();
	await match().selectOptions(t('diff.byPosition'));
}
async function turnedAndMatched() {
	await direction('b', 'a');
	await expect.element(swap()).toHaveAttribute('aria-pressed', 'true');
	await expect.element(match()).toHaveDisplayValue(t('diff.byPosition'));
}

/** Opens a.csv and b.csv with the browser's own picker, which the app remembers. */
async function pickBoth() {
	const dir = await freshFolder('compared-spec');
	const handles = [
		await writeFile(dir, 'a.csv', BEFORE),
		await writeFile(dir, 'b.csv', AFTER)
	];
	vi.spyOn(window, 'showOpenFilePicker').mockResolvedValue(handles);
	onTestFinished(() => {
		vi.restoreAllMocks();
	});
	await openApp(BARE, NOTHING_KEPT);
	await page.getByRole('link', { name: t('app.openFiles') }).click();
	await direction('a', 'b');
	await expect.poll(() => localStorage.getItem(KEPT)).not.toBeNull();
}

describe('a comparison after a reload', () => {
	it('of files opened once is as the reader left it', async () => {
		await openApp(BARE, NOTHING_KEPT);
		openFiles({ 'a.csv': BEFORE, 'b.csv': AFTER });
		await direction('a', 'b');
		await turnAndMatch();
		await expect
			.poll(() => localStorage.getItem('arbitrary-ui:own-written'))
			.toContain('position');
		await refreshApp(1400);
		await turnedAndMatched();
		await expect
			.element(page.getByRole('banner').getByText('a.csv + b.csv'))
			.toBeVisible();
	});

	it('of remembered files opens again, as the reader left it, with nothing of the files kept', async () => {
		await pickBoth();
		await turnAndMatch();
		await expect.poll(() => localStorage.getItem(KEPT)).toContain('position');
		expect(JSON.stringify({ ...localStorage })).not.toMatch(/Brno|Ostrava/);
		await refreshApp(1400);
		await turnedAndMatched();
	});

	it('matches by the field the reader picked', async () => {
		await pickBoth();
		await match().selectOptions('City');
		await expect.poll(() => localStorage.getItem(KEPT)).toContain('city');
		await refreshApp(1400);
		await direction('a', 'b');
		await expect.element(match()).toHaveDisplayValue('City');
	});

	it('is offered where the browser asks first', async () => {
		await pickBoth();
		await turnAndMatch();
		await expect.poll(() => localStorage.getItem(KEPT)).toContain('position');
		const query = vi
			.spyOn(FileSystemHandle.prototype, 'queryPermission')
			.mockResolvedValue('prompt');
		vi.spyOn(FileSystemHandle.prototype, 'requestPermission').mockResolvedValue(
			'granted'
		);
		await refreshApp(1400);
		const reopen = page.getByRole('button', {
			name: t('app.reopenLastButton', { name: 'a.csv + b.csv' })
		});
		await expect.element(reopen).toBeVisible();
		expect(page.getByText('Ostrava').query()).toBeNull();
		query.mockRestore();
		await reopen.click();
		await turnedAndMatched();
	});

	it('is gone once one of its files is forgotten', async () => {
		await pickBoth();
		await page.getByRole('link', { name: 'Arbitrary UI' }).click();
		await forgetTile('b.csv');
		await expect.poll(() => localStorage.getItem(KEPT)).toBeNull();
	});

	it('gives way to a document opened after it', async () => {
		await pickBoth();
		openFiles({ 'c.json': '[{"city":"Zlin"}]' });
		await expect.element(page.getByText('Zlin')).toBeVisible();
		await expect.poll(() => localStorage.getItem(KEPT)).toBeNull();
	});

	it('of files of a folder opens again beside the folder', async () => {
		await rememberFolder({ 'a.csv': BEFORE, 'b.csv': AFTER });
		sessionStorage.setItem('arbitrary-ui:tab-shows', 'document');
		await openApp(
			{ folder: 'page-spec', layout: 'side', panes: 'files,preview' },
			{
				[KEPT]: JSON.stringify({
					files: [
						{ id: 'f', path: 'a.csv' },
						{ id: 'f', path: 'b.csv' }
					],
					viewEdits: { choices: [], comparisons: [['$', { reversed: true }]] }
				})
			}
		);
		await direction('b', 'a');
		await expect
			.element(page.getByRole('link', { name: 'a.csv' }))
			.toBeVisible();
	});
});
