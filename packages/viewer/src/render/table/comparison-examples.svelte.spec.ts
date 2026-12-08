// The comparison examples that show notes, expected changes and a config whose keys moved: each opened as
// the app opens files together, held to what it is there to show. The API responses without rules are
// compare-field-items.svelte.spec.ts's "fields that always differ".
import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import payOctober from '@arbitrary-ui/examples/comparisons/expected-changes/pay.2026-10.csv?raw';
import payNovember from '@arbitrary-ui/examples/comparisons/expected-changes/pay.2026-11.csv?raw';
import payrollRules from '@arbitrary-ui/examples/comparisons/expected-changes/payroll.aui.json?raw';
import configBefore from '@arbitrary-ui/examples/comparisons/order-does-not-count/pipeline.before.yaml?raw';
import configAfter from '@arbitrary-ui/examples/comparisons/order-does-not-count/pipeline.after.yaml?raw';
import { auiOf, show, text } from '../table-testing';

/** Opens files together, as the app does, and shows them. */
function opened(files: { name: string; text: string }[]) {
	const c = combineFiles(files);
	return show(parseResponse(c.text).value, auiOf(c.auiText ?? '{}'));
}

describe('the payroll runs', () => {
	it('count the raise as expected, name the one not paid, and mark the leaver and the new hire with notes', async () => {
		await opened([
			{ name: 'pay.2026-10.csv', text: payOctober },
			{ name: 'pay.2026-11.csv', text: payNovember },
			{ name: 'payroll.aui.json', text: payrollRules }
		]);
		await expect
			.poll(() => text())
			.toContain(
				[
					t('diff.count.added', { count: 1, n: '1' }),
					t('diff.count.removed', { count: 1, n: '1' }),
					t('diff.count.changed', { count: 1, n: '1' }),
					t('diff.count.expected', { count: 1, n: '1' })
				].join(' · ')
			);
		expect(
			document.querySelector('.au-expected-missed')?.textContent
		).toContain('E20');
		expect(document.querySelectorAll('.au-note-mark')).toHaveLength(2);
	});
});

describe('the pipeline config with its keys reordered', () => {
	it('shows one difference: the connection string, not the lines that moved', async () => {
		await opened([
			{ name: 'pipeline.before.yaml', text: configBefore },
			{ name: 'pipeline.after.yaml', text: configAfter }
		]);
		await expect
			.poll(() => text())
			.toContain(t('table.differencesOnly', { n: '1' }));
		expect(text()).toContain('warehouse-v2');
	});
});
