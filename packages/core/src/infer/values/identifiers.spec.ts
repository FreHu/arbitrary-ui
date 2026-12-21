import { describe, expect, it } from 'vitest';
import {
	groupedId,
	middleTail,
	shortHash,
	shortIntegrity
} from './identifiers';
import { formatValue } from '../values';

describe('long identifiers in groups', () => {
	it('an IBAN in fours, uppercased, when its check digits hold', () => {
		expect(groupedId(['iban'], 'cz6508000000192000145399')).toBe(
			'CZ65 0800 0000 1920 0014 5399'
		);
		expect(groupedId(['iban'], 'GB82 WEST 1234 5698 7654 32')).toBe(
			'GB82 WEST 1234 5698 7654 32'
		);
		expect(groupedId(['iban'], 'CZ6608000000192000145399')).toBeUndefined();
	});
	it('a card number in fours, American Express 4-6-5, when Luhn holds', () => {
		expect(groupedId(['card', 'number'], '4111111111111111')).toBe(
			'4111 1111 1111 1111'
		);
		expect(groupedId(['card'], '378282246310005')).toBe('3782 822463 10005');
		expect(groupedId(['card'], '4111111111111112')).toBeUndefined();
	});
	it('a whole number under a record’s bare name as written: order 40213, not 40,213', () => {
		for (const key of ['Order', 'invoice', 'Ticket', 'customer'])
			expect(formatValue(key, 40213), key).toMatchObject({
				kind: 'plain',
				text: '40213'
			});
		// What else the word names is an amount or a position: grouped as numbers are.
		expect(formatValue('orderTotal', 40213).text).toBe('40,213');
		expect(formatValue('sortOrder', 40213).text).toBe('40,213');
		expect(formatValue('order', 402.5).text).toBe('402.5');
	});
	it('only under a key that says so', () => {
		expect(groupedId(['order', 'number'], '4111111111111111')).toBeUndefined();
	});
	it('a commit SHA to 7, other digests to 12 with their algorithm', () => {
		const sha = 'b047654e3f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c';
		expect(shortHash(['commit', 'sha'], sha)).toBe('b047654');
		expect(
			shortHash(
				['digest'],
				'sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08'
			)
		).toBe('sha256:9f86d081884c');
		expect(shortHash(['md5'], 'd41d8cd98f00b204e9800998ecf8427e')).toBe(
			'd41d8cd98f00'
		);
		expect(shortHash(['id'], sha)).toBeUndefined();
		expect(shortHash(['hash'], 'not-a-hash')).toBeUndefined();
	});
	it('the cell shows the groups; the tooltip, the value as written', () => {
		expect(formatValue('cardNumber', '4111111111111111')).toMatchObject({
			kind: 'plain',
			text: '4111 1111 1111 1111',
			title: '4111111111111111'
		});
	});
});

describe('subresource integrity', () => {
	it('shows the algorithm and the first characters, on any key', () => {
		const sri =
			'sha512-MGQsmw10ZyI+EJo45CdSER4zEb+p31LpDAFp2Z3gkSd1yqVZGi0Ebx++YTEMonJy4oChEMLsxZ64j8FH6sSqtQ==';
		expect(shortIntegrity(sri)).toBe('sha512 · MGQsmw10ZyI+');
		expect(formatValue('integrity', sri)).toMatchObject({
			text: 'sha512 · MGQsmw10ZyI+',
			title: sri
		});
		expect(shortIntegrity('sha512-short')).toBe(undefined);
	});
});

describe('values cut in the middle to fit', () => {
	it('keeps a path’s file name and an ID’s last characters', () => {
		expect(middleTail('/srv/exports/2026/orders-november.csv')).toBe(20);
		expect(middleTail('C:\\Users\\jana\\Documents\\report.xlsx')).toBe(12);
		// A dataset's file name stays whole; one longer still keeps its last 40 characters.
		expect(
			middleTail(
				'/home/albert/.cache/huggingface/test/angular_leaf_spot/angular_leaf_spot_test.10.jpg'
			)
		).toBe(30);
		expect(
			middleTail(
				'/a/a-very-long-file-name-that-goes-on-and-on-and-on-and-on-and-on.json'
			)
		).toBe(40);
		expect(middleTail('3f2a8c4e-91b7-4d2e-a6f0-5c1d9e41ab07')).toBe(6);
		expect(middleTail('01HZX3J9K7Q2M4N5P6R8S0T1V2')).toBe(6);
	});
	it('leaves words, sentences and short values to be cut at the end', () => {
		expect(middleTail('Donaudampfschifffahrtsgesellschaft')).toBe(undefined);
		expect(middleTail('Leave the parcel at the door 12')).toBe(undefined);
		expect(middleTail('ORD-2026-0042')).toBe(undefined);
	});
});

describe('version tags (ETags)', () => {
	const weak = 'W/"\'VINET\',5,3"';
	const strong = '"d41d8cd98f00b204e9800998ecf8427e"';

	it('show as written under every name APIs give them, saying whether weak', () => {
		for (const key of [
			'etag',
			'ETag',
			'eTag',
			'Etag',
			'e_tag',
			'_etag',
			'@odata.etag'
		])
			expect(formatValue(key, strong)).toEqual({
				kind: 'plain',
				text: strong,
				title: expect.stringMatching(/^ETag/)
			});
		expect(formatValue('etag', weak)).toMatchObject({
			kind: 'plain',
			text: weak,
			title: expect.stringMatching(/^Weak ETag/)
		});
	});
	it('a weak one under any key, as written in a HAR header', () => {
		expect(formatValue('value', 'W/"abc123"').title).toMatch(/^Weak ETag/);
		expect(formatValue('value', strong).kind).not.toBe('plain');
	});
	it('a number is a version, not a quantity; unquoted hex is not cut like a hash', () => {
		expect(formatValue('etag', 17)).toMatchObject({
			kind: 'plain',
			text: '17'
		});
		const md5 = 'd41d8cd98f00b204e9800998ecf8427e';
		expect(formatValue('ETag', md5).text).toBe(md5);
	});
	it('other tags stay what they were: a git or Docker tag is a chip, a hash still shortens', () => {
		expect(formatValue('tag', 'v1.2.0').kind).toBe('chip');
		expect(formatValue('imageTag', 'latest').kind).toBe('chip');
		expect(formatValue('hashtag', '#data').kind).not.toBe('plain');
		expect(
			formatValue('commit', '33a64df551425fcc55e4d42a148795d9f25f89d4').text
		).toBe('33a64df');
	});
});
