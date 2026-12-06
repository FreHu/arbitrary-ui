import { describe, expect, it } from 'vitest';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
import { examples, loadExample } from '@arbitrary-ui/examples';
import { heading, show, text } from './table-testing';

describe('an example opened in Czech', () => {
	it("shows the examples' shared labels as its headings and values", async () => {
		const e = examples().find((x) => x.id === 'orders')!;
		const l = await loadExample(e);
		const { auiOptions } = documentOptions({
			aui: l.auiText,
			folders: l.folderAui,
			language: 'cs'
		});
		await show(parseResponse(l.text, e.file).value, auiOptions, {
			locale: 'cs-CZ',
			timeZone: 'UTC'
		});
		expect(heading('Číslo objednávky')).toBeTruthy();
		expect(heading('Zákazník')).toBeTruthy();
		// Its own aui file's Czech label, over the shared one.
		expect(heading('Počet položek')).toBeTruthy();
		expect(text()).toContain('zaplaceno');
	});
});
