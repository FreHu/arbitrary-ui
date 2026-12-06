import { describe, expect, it } from 'vitest';
import { auiOptionsCsv } from './aui-schema';
import { readAui } from '@arbitrary-ui/core/infer/aui';
import written from '../../../docs/aui-options.csv?raw';
import shownWith from '../../../docs/aui-options.aui.json?raw';

describe('docs/aui-options.csv', () => {
	it('lists every option as their definitions and words say now (npm run aui-options rewrites it)', () => {
		expect(written.replaceAll('\r\n', '\n')).toBe(auiOptionsCsv());
	});
	it('shows by an aui file the preview takes whole', () => {
		expect(readAui(shownWith).errors).toEqual([]);
	});
});
