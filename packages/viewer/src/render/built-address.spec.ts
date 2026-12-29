import { describe, expect, it } from 'vitest';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { isBuilt } from './built-address';

const formulas = { $: { compute: { pic: "'https://a.test/?d=' + token" } } };
const from = (root: unknown, auiOptions: AuiOptions = formulas) => ({
	auiOptions,
	root
});

describe('isBuilt', () => {
	const photo = 'https://cdn.test/ada.png';
	const data = [
		{ token: 'S1', photo, note: `See <img src="${photo}?big">, or not` },
		{ token: 'S2', inner: { list: ['https://cdn.test/in/a/list.png'] } }
	];

	it('finds an address the data doesn’t hold', () => {
		expect(isBuilt(from(data), 'https://a.test/?d=S1')).toBe(true);
		expect(isBuilt(from(data), 'https&#58;&#47;&#47;a.test&#47;')).toBe(true);
	});

	it.each([
		['a value', photo],
		['a value deep in it', 'https://cdn.test/in/a/list.png'],
		['an address in a text', `${photo}?big`]
	])('takes %s as written', (_, address) =>
		expect(isBuilt(from(data), address)).toBe(false)
	);

	it('takes every address as written where no option holds a formula', () => {
		const labels = { photo: { label: 'Photo' } };
		expect(isBuilt(from(data, labels), 'https://a.test/')).toBe(false);
	});

	it('looks in an embedded file’s own values, not in the document around it', () => {
		const s = { ...from({ blocks: [] }), embeddedData: data };
		expect(isBuilt(s, photo)).toBe(false);
		expect(isBuilt(s, 'https://a.test/?d=S1')).toBe(true);
	});

	it('reads data that refers to itself, and keys', () => {
		const loop: Record<string, unknown> = { [photo]: 1 };
		loop.self = loop;
		expect(isBuilt(from(loop), photo)).toBe(false);
	});
});
