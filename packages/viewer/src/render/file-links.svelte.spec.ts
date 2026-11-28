import { describe, expect, it, onTestFinished } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import Preview from './Preview.svelte';
import type { LinkOpened } from './links';
import './layout.css';

const DOC =
	'# Links\n\n[setup](setup.md#install) [missing](nowhere.md) [up](../../x.md) [docs](./) [web](https://example.com/)\n';

/** Tells whether a click on the link reached the browser: the page didn't take it. */
function followed() {
	const seen: boolean[] = [];
	const listen = (e: MouseEvent) => seen.push(!e.defaultPrevented);
	// Bubbles last, after the preview's own listener.
	document.addEventListener('click', listen);
	onTestFinished(() => document.removeEventListener('click', listen));
	return seen;
}

/** Renders DOC, with every link answered by `answer`; `asked` gets each address. */
function showDoc(answer: (href: string) => LinkOpened, asked: string[] = []) {
	return render(Preview, {
		value: parseMarkdown(DOC),
		openLink: (href: string) => {
			asked.push(href);
			return Promise.resolve(answer(href));
		}
	});
}

/** Reads the note under a link, its text; null while there is none. */
const note = () =>
	document.querySelector('.au-link-note[role=status]')?.textContent ?? null;

describe('links to other files', () => {
	it('go to the host as written, never to the browser; a web address does', async () => {
		const seen = followed();
		const asked: string[] = [];
		await showDoc(() => ({ opened: true }), asked);
		await page.getByRole('link', { name: 'setup' }).click();
		await page.getByRole('link', { name: 'up' }).click();
		expect(asked).toEqual(['setup.md#install', '../../x.md']);
		expect(seen).toEqual([false, false]);
		await expect.poll(note).toBeNull();
		// Kept from opening: the test page would leave.
		document.addEventListener('click', (e) => e.preventDefault(), {
			once: true
		});
		const web = page.getByRole('link', { name: 'web' });
		await web.click();
		expect(asked).toHaveLength(2);
		await expect.element(web).toHaveAttribute('target', '_blank');
	});

	it('say in place when the file is missing, and create it only on a click', async () => {
		const seen = followed();
		let created = 0;
		await showDoc(() => ({
			missing: true,
			create: () =>
				Promise.resolve(++created > 0 ? { made: true } : { refused: true })
		}));
		await page.getByRole('link', { name: 'missing' }).click();
		await expect
			.poll(note)
			.toContain(t('link.missing', { file: 'nowhere.md' }));
		expect(created).toBe(0);
		expect(seen).toEqual([false]);
		await page.getByRole('button', { name: t('link.create') }).click();
		expect(created).toBe(1);
		await expect.poll(note).toBeNull();
	});

	it('offer each file that differs only in letter case, opening the one picked at the heading', async () => {
		const asked: string[] = [];
		await showDoc(
			(href) =>
				href === 'setup.md#install'
					? { several: ['README.md', 'docs/my notes.md'] }
					: { opened: true },
			asked
		);
		await page.getByRole('link', { name: 'setup' }).click();
		await expect.poll(note).toMatch(t('link.several', { file: 'setup.md' }));
		expect(document.querySelector('.au-link-note button')).not.toBeNull();
		await page.getByRole('button', { name: 'docs/my notes.md' }).click();
		expect(asked).toEqual(['setup.md#install', '/docs/my%20notes.md#install']);
		await expect.poll(note).toBeNull();
	});

	it('say why a create failed: the folder refused writing, or the error the browser gave', async () => {
		let tries = 0;
		await showDoc(() => ({
			missing: true,
			create: () =>
				++tries === 1
					? Promise.resolve({ refused: true })
					: Promise.reject(new Error('The disk is full'))
		}));
		const create = async () => {
			await page.getByRole('link', { name: 'missing' }).click();
			await page.getByRole('button', { name: t('link.create') }).click();
		};
		await create();
		await expect.poll(note).toContain(t('link.createRefused'));
		await userEvent.keyboard('{Escape}');
		await expect.poll(note).toBeNull();
		await create();
		await expect
			.poll(note)
			.toContain(t('link.createFailed', { reason: 'The disk is full' }));
	});

	it('say a failed create, a path out of the folder, a folder and a document from no folder', async () => {
		const answers: Record<string, LinkOpened> = {
			'nowhere.md': {
				missing: true,
				create: () => Promise.resolve({ refused: true })
			},
			'../../x.md': { outside: true },
			'./': { folder: true },
			'setup.md#install': { noFolder: true }
		};
		await showDoc((href) => answers[href]);
		await page.getByRole('link', { name: 'missing' }).click();
		await page.getByRole('button', { name: t('link.create') }).click();
		await expect.poll(note).toMatch(/Couldn't create/);

		await page.getByRole('link', { name: 'up' }).click();
		await expect
			.poll(note)
			.toMatch('“../../x.md” lies outside the opened folder');
		await page.getByRole('link', { name: 'docs' }).click();
		await expect.poll(note).toMatch(/is a folder/);
		await page.getByRole('link', { name: 'setup' }).click();
		await expect.poll(note).toMatch(/open the folder/i);
	});

	it('a folder the host showed in its own list says nothing', async () => {
		await showDoc(() => ({ folder: true, revealed: true }));
		await page.getByRole('link', { name: 'docs' }).click();
		await expect.poll(note).toBeNull();
	});
});

describe('the heading a link names, in the file it opened', () => {
	const TEXT = `# Setup\n\nIntro\n\n${'Filler.\n\n'.repeat(80)}## Install\n\nSteps\n`;

	it('comes into view, found by its slug', async () => {
		await render(Preview, {
			value: parseMarkdown(TEXT),
			atHeading: { fragment: 'install' }
		});
		const h = page.getByRole('heading', { name: 'Install' });
		await expect.element(h).toBeInViewport();
		expect(document.activeElement).toBe(h.element());
	});

	it('a repeated heading is found by its number, as GitHub links it', async () => {
		await render(Preview, {
			value: parseMarkdown(
				`${TEXT}\n${'Filler.\n\n'.repeat(80)}## Install\n\nAgain\n`
			),
			atHeading: { fragment: 'install-1' }
		});
		const second = page.getByRole('heading', { name: 'Install' }).nth(1);
		await expect.element(second).toBeInViewport();
		expect(document.activeElement).toBe(second.element());
	});

	it('says when the file has no such heading', async () => {
		await render(Preview, {
			value: parseMarkdown(TEXT),
			atHeading: { fragment: 'no-such-heading' }
		});
		await expect
			.poll(() => document.querySelector('.au-toast')?.textContent)
			.toBe(t('link.noHeading', { heading: 'no-such-heading' }));
	});
});
