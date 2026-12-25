// What a change asked of a value does, wherever the value shows: refused with words, flipped, or a field.
import { describe, expect, it, vi } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { RenderSettings, ValueEditing } from './context';
import { settingsApart } from './table/table-state.svelte';
import { changeOf, takesField, type ShownValue } from './value-field';

/** Gives the settings of a host that writes a text holding `written` at every path but `gone`. */
function settings(written: string, masked = false) {
	const write = vi.fn(() => Promise.resolve(undefined));
	const edit = {
		on: true,
		written: (path: Path) => (path[0] === 'gone' ? undefined : written),
		refused: (path: Path) => (path[0] === 'gone' ? 'Not there.' : undefined),
		write,
		columnSample: () => undefined,
		turnsToText: () => false,
		now: (path: Path) => path,
		started: () => edit as unknown as ValueEditing
	};
	const s: RenderSettings = {
		...settingsApart({
			auiOptions: {},
			format: { locale: 'en-US', timeZone: 'UTC' },
			ids: new Map()
		}),
		edit: edit as unknown as ValueEditing,
		maskedAt: () => masked
	};
	return { s, write };
}

const shown = (value: unknown, more: Partial<ShownValue> = {}): ShownValue => ({
	path: ['x'],
	value,
	key: 'x',
	label: 'X',
	...more
});
const among = () => ({ among: true });

describe('a change of a value', () => {
	it.each([
		['its view knows why', shown(1, { why: 'By a formula.' }), 'By a formula.'],
		['it holds several values', shown([1]), t('table.editSeveral')],
		['the text holds it nowhere', shown(1, { path: ['gone'] }), 'Not there.']
	])('is refused with words where %s', (_, v, words) => {
		const { s } = settings('1');
		expect(changeOf(s, v)).toEqual({ refused: words });
		expect(takesField(s, v)).toBe(false);
	});

	it('is refused under a mask, without what it hides', () => {
		const { s } = settings('hush', true);
		expect(changeOf(s, shown('hush'))).toEqual({
			refused: t('value.editMasked')
		});
	});

	it('flips a yes or no in the text’s spelling, only once asked to, and Tab passes it', async () => {
		const { s, write } = settings('TRUE');
		const change = changeOf(s, shown(true));
		if (!('flip' in change)) throw new Error('no flip');
		expect(write).not.toHaveBeenCalled();
		await change.flip();
		expect(write).toHaveBeenCalledWith(['x'], 'FALSE');
		expect(takesField(s, shown(true))).toBe(false);
	});

	it('opens a field in the reader’s spelling, written back in the text’s', async () => {
		const { s, write } = settings('2026-07-12T08:00:00Z');
		const v = shown('2026-07-12T08:00:00Z', { key: 'placed' });
		const change = changeOf(s, v);
		if (!('field' in change)) throw new Error('no field');
		const edit = change.field('x', among);
		expect(edit).toMatchObject({
			value: '7/12/2026',
			among: true,
			asWritten: { value: '2026-07-12T08:00:00Z' }
		});
		await edit.save('7/14/2026');
		expect(write).toHaveBeenCalledWith(['x'], '2026-07-14T08:00:00Z');
	});

	it('asks where the field goes, as a text only for one', () => {
		const asked = (value: unknown, written: string) => {
			const place = vi.fn(among);
			const change = changeOf(settings(written).s, shown(value));
			if ('field' in change) change.field('x', place);
			return place.mock.calls;
		};
		expect(asked('word', 'word')).toEqual([[true]]);
		expect(asked(5, '5')).toEqual([[false]]);
		expect(asked(null, 'null')).toEqual([[false]]);
	});
});
