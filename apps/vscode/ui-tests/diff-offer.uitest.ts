// Covers: the offer on a text diff
// VS Code shows a diff of two CSV files as text; the first one asks whether such changes should open
// in Arbitrary UI from now on, and Always opens this one as a comparison. A CSV file's text starts the
// extension, so the question comes in a window that hasn't used Arbitrary UI yet.
import { describe, test } from 'node:test';
import { explorerMenu, preview, previewShows, withVSCode } from './harness.ts';

describe('Changes to a CSV file', () => {
	test('the first text diff of a CSV file offers Arbitrary UI; Always opens it as a comparison', () =>
		withVSCode(
			'diff-offer',
			{
				// Both questions end alike; the test answers them itself.
				askDefault: true,
				files: {
					'old.csv': 'sku,price\nA-1,10\nB-2,20\n',
					'new.csv': 'sku,price\nA-1,12\nB-2,20\nC-3,30\n'
				}
			},
			async ({ page, step }) => {
				await step(
					'old.csv → Select for Compare, new.csv → Compare with Selected'
				);
				await explorerMenu(page, 'old.csv', 'Select for Compare');
				await explorerMenu(page, 'new.csv', 'Compare with Selected');
				await page.locator('.monaco-diff-editor').first().waitFor();

				await step('the question about diffs, answered Always');
				await page
					.locator('.notification-toast', {
						hasText: 'show the changes to every .csv file with Arbitrary UI'
					})
					.getByRole('button', { name: 'Always' })
					.click();

				await step('the same diff again, as one comparison');
				await previewShows(preview(page), '1 added');
				await previewShows(preview(page), '1 changed');
			}
		));
});
