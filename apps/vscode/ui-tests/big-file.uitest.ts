// A CSV file past VS Code's 50 MB limit, which hides a text document that big from extensions: the
// preview reads the file's bytes itself, so it still opens.
import { describe, test } from 'node:test';
import {
	openWithArbitraryUi,
	preview,
	previewShows,
	session
} from './harness.ts';

/** Writes orders with a quoted comma in every row until the text is past `mb` megabytes. */
function orders(mb: number) {
	const lines = ['order_id,customer,city,amount,note'];
	let size = 0;
	for (let i = 1; size < mb * 1024 * 1024; i++) {
		const line = `${i},Customer ${i % 9973},${['Praha', 'Brno', 'Wien'][i % 3]},${(i % 10000) / 100},"note, with comma ${i}"`;
		size += line.length + 1;
		lines.push(line);
	}
	return `${lines.join('\n')}\n`;
}

describe('A file past VS Code’s 50 MB limit', () => {
	const vs = session('big-file', { files: { 'orders-60mb.csv': orders(60) } });

	test('a 60 MB CSV opens with Arbitrary UI', () =>
		vs.run('big-csv', async ({ page, step }) => {
			await step('open orders-60mb.csv with Arbitrary UI');
			await openWithArbitraryUi(page, 'orders-60mb.csv');
			const view = preview(page);
			await previewShows(view, 'note, with comma 1');
		}));
});
