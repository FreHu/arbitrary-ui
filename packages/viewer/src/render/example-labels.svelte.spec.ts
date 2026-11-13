import { describe, expect, it } from 'vitest';
import {
	labelsFor,
	parseHints,
	withLabels
} from '@arbitrary-ui/core/infer/hints';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { examples, loadExample } from '@arbitrary-ui/examples';
import { heading, show, text } from './table-testing';

describe('an example opened in Czech', () => {
	it("shows the examples' shared labels as its headings and values", async () => {
		const e = examples().find((x) => x.id === '01-orders')!;
		const l = await loadExample(e);
		const labels = labelsFor(
			{
				byLanguage: l.labels,
				own: l.ownLabels,
				folders: l.folderLabels
			},
			'cs'
		);
		await show(
			parseResponse(l.text, e.file).value,
			withLabels(parseHints(l.hints || '{}').hints, labels),
			{ locale: 'cs-CZ', timeZone: 'UTC' }
		);
		expect(heading('Číslo objednávky')).toBeTruthy();
		expect(heading('Zákazník')).toBeTruthy();
		// Its own Czech labels file, over the shared one.
		expect(heading('Počet položek')).toBeTruthy();
		expect(text()).toContain('zaplaceno');
	});
});
