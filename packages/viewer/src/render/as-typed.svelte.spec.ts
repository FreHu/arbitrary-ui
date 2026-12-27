// What is typed goes into the document as the reader pauses, for a host whose document is their draft (VS Code's own
// tab): the text holds what was typed and nothing else, one undo takes a field back, and the page drawn anew
// around an open field leaves it as it is.
import { beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { draftHost } from '../document/value-edits-testing';
import { finish, pass, pollClock, stopClock } from './clock-testing';

const CSV = 'sku,price,note\nA-1,10.50,red\nB-2,20.00,blue\n';
const MD = '# Party\n\nBring cake.\n\nLast words.\n';

const field = () =>
	document.querySelector<HTMLInputElement>(
		'td .rename input, td .rename textarea'
	);
const prose = () =>
	document.querySelector<HTMLElement>('.au-prose-field .cm-content');

async function openCell(column: string, row = 0) {
	const cell = () =>
		document.querySelectorAll<HTMLElement>(`td[data-key="${column}"]`)[row];
	await pollClock(cell).toBeTruthy();
	await page.elementLocator(cell()).click();
	await pollClock(field).toBeTruthy();
}

async function openProse(text: string) {
	const p = () =>
		[...document.querySelectorAll<HTMLElement>('.au-prose-editable')].find(
			(el) => el.textContent?.includes(text)
		);
	await pollClock(p).toBeTruthy();
	p()!.click();
	await pollClock(prose).toBeTruthy();
	await userEvent.keyboard('{Control>}{End}{/Control}');
}

// The clock stands still but for what a test lets pass: the pauses in typing are its own to say.
beforeEach(stopClock);

describe.each([0, 60])('a host that answers after %i ms', (late) => {
	it('has a cell in the text while it is typed, one undo step for all of it', async () => {
		const h = draftHost(CSV, 'a.csv', late);
		await openCell('note');
		await userEvent.keyboard('gre');
		await pollClock(() => h.text()).toBe(CSV.replace('red', 'gre'));
		await userEvent.keyboard('en');
		await pollClock(() => h.text()).toBe(CSV.replace('red', 'green'));
		expect(field()!.value).toBe('green');
		await userEvent.keyboard('{Enter}');
		await pollClock(
			() => document.querySelector('td[data-key="note"]')?.textContent
		).toContain('green');
		expect(h.undoes()).toEqual([CSV]);
	});

	it('leaves nothing in the text nor to undo once Esc takes it back', async () => {
		const h = draftHost(CSV, 'a.csv', late);
		await openCell('note');
		await userEvent.keyboard('gre');
		await pollClock(() => h.text()).not.toBe(CSV);
		await userEvent.keyboard('{Escape}');
		await pollClock(() => h.text()).toBe(CSV);
		await pollClock(field).toBeNull();
		await pass(400);
		expect(h.text()).toBe(CSV);
		expect(h.undoes()).toEqual([]);
	});

	it('goes back to what Ctrl+S saved on Esc, not to before it', async () => {
		const h = draftHost(CSV, 'a.csv', late);
		await openCell('note');
		await userEvent.keyboard('green');
		await finish(h.save());
		expect(h.saved()).toBe(CSV.replace('red', 'green'));
		expect(field()?.value).toBe('green');
		await userEvent.keyboard('er');
		await pollClock(() => h.text()).toBe(CSV.replace('red', 'greener'));
		await userEvent.keyboard('{Escape}');
		await pollClock(() => h.text()).toBe(CSV.replace('red', 'green'));
	});

	it.each([0, 30, 120, 310, 700])(
		'saves a paragraph %i ms after a letter, and what is typed on before the save is in',
		async (pause) => {
			const h = draftHost(MD, 'a.md', late);
			await openProse('Last words');
			await userEvent.keyboard('Z');
			await pass(pause);
			const saved = h.save();
			await userEvent.keyboard('YX');
			await finish(saved);
			expect(h.saved()).toContain('Last words.Z');
			await finish(h.save());
			expect(h.saved()).toBe(MD.replace('words.', 'words.ZYX'));
			expect(prose()!.textContent).toBe('Last words.ZYX');
			await userEvent.keyboard('W');
			await finish(h.save());
			expect(h.saved()).toBe(MD.replace('words.', 'words.ZYXW'));
		}
	);

	it('keeps an open paragraph as the page is drawn anew around it, the text changed above it too', async () => {
		const h = draftHost(MD, 'a.md', late);
		await openProse('Last words');
		await userEvent.keyboard('Z');
		await pollClock(() => h.text()).toContain('words.Z');
		// What is beside the file changed: the page gets the text again.
		h.show();
		await pass(100);
		expect(prose()!.textContent).toBe('Last words.Z');
		await userEvent.keyboard('Y');
		h.theirs(h.text().replace('# Party\n', '# Party\n\nNew above.\n'));
		await pass(400);
		expect(prose()!.textContent).toBe('Last words.ZY');
		await userEvent.keyboard('X{Escape}');
		await pollClock(() => h.text()).toBe(
			'# Party\n\nNew above.\n\nBring cake.\n\nLast words.ZYX\n'
		);
		await pollClock(prose).toBeNull();
	});

	it('keeps an open cell so, on its own row once one was added above', async () => {
		const h = draftHost(CSV, 'a.csv', late);
		await openCell('note', 1);
		await userEvent.keyboard('gre');
		await pollClock(() => h.text()).toContain('gre');
		h.theirs(h.text().replace('A-1', 'N-0,1,new\nA-1'));
		await pass(200);
		expect(field()!.value).toBe('gre');
		await userEvent.keyboard('en');
		await pollClock(() => h.text()).toContain('B-2,20.00,green');
		await userEvent.keyboard('{Enter}');
		await pollClock(field).toBeNull();
		expect(h.text()).toBe(
			'sku,price,note\nN-0,1,new\nA-1,10.50,red\nB-2,20.00,green\n'
		);
	});

	it('puts a new element down as it is typed, and takes it back once it is empty again', async () => {
		const h = draftHost(MD, 'a.md', late);
		const add = () =>
			[...document.querySelectorAll<HTMLElement>('.au-prose-insert button')].at(
				-1
			);
		await pollClock(add).toBeTruthy();
		add()!.click();
		await pollClock(prose).toBeTruthy();
		await userEvent.keyboard('New');
		await pollClock(() => h.text()).toBe(`${MD}\nNew\n`);
		await userEvent.keyboard('{Backspace}{Backspace}{Backspace}');
		await pollClock(() => h.text()).toBe(MD);
		expect(h.undoes()).toEqual([]);
		await userEvent.keyboard('Two');
		await finish(h.save());
		expect(h.saved()).toBe(`${MD}\nTwo\n`);
		await userEvent.keyboard(' more{Escape}');
		await pollClock(() => h.text()).toBe(`${MD}\nTwo more\n`);
	});
});

it('goes on with a text whose line ends the host wrote its own way', async () => {
	const h = draftHost('One.\r\nmore\n\nLast words.\n', 'a.md', 0);
	await openProse('Last words');
	await userEvent.keyboard('Z');
	await finish(h.save());
	h.theirs(h.text().replace(/\r?\n/g, '\r\n'));
	await pass(200);
	await userEvent.keyboard('Y{Escape}');
	await pollClock(() => h.text()).toBe('One.\r\nmore\r\n\r\nLast words.ZY\r\n');
});

it('keeps the last text the file could take where it refuses what is typed now', async () => {
	const h = draftHost(MD, 'a.md', 0);
	await openProse('Last words');
	await userEvent.keyboard('{Enter}{Enter}`');
	await pollClock(() => h.text()).toContain('`');
	const taken = h.text();
	await userEvent.keyboard('``');
	await pass(500);
	expect(h.text()).toContain(taken.trimEnd().slice(0, -1));
	expect(document.querySelector('.au-prose-field .problem')).toBeNull();
});
