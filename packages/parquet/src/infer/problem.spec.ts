import { readFiles } from '@arbitrary-ui/core/input/decode';
import { install } from '@arbitrary-ui/core/plugins';
import { UnreadableFile } from '@arbitrary-ui/core/input/unreadable';
import { describe, expect, it } from 'vitest';
import { citiesFile as file } from './parquet-testing';
import { parquetCore } from '../core';
import { t } from '../i18n/index';
import { problemOf } from './problem';

describe('why a Parquet file can’t be read', () => {
	const why = (error: unknown, bytes = file()) => problemOf(error, bytes).why;

	it('says a file cut short, or not Parquet at all, by its last bytes', () => {
		expect(why(new Error('x'), file().slice(0, -10))).toBe(
			t('parquet.notParquet')
		);
		expect(
			why(new Error('x'), new TextEncoder().encode('id,city\n1,Brno'))
		).toBe(t('parquet.notParquet'));
	});

	it('says a file is encrypted when it ends as encrypted files do, PARE', () => {
		const encrypted = file();
		encrypted.set([0x50, 0x41, 0x52, 0x45], encrypted.length - 4);
		expect(
			why(new Error('parquet file invalid (footer != PAR1)'), encrypted)
		).toBe(t('parquet.encrypted'));
	});

	it('names a compression or an encoding this reader lacks, by its name in the file', () => {
		expect(why(new Error('parquet unsupported compression codec: LZO'))).toBe(
			t('parquet.unsupportedCodec', { codec: 'LZO' })
		);
		expect(why(new Error('parquet unsupported encoding: BIT_PACKED'))).toBe(
			t('parquet.unsupportedEncoding', { encoding: 'BIT_PACKED' })
		);
		expect(why(new Error('parquet unsupported page type: INDEX_PAGE'))).toBe(
			t('parquet.unsupported')
		);
	});

	it('says a file is too big where the page runs out of room', () => {
		expect(
			why(
				new RangeError(
					'Cannot create a string longer than 0x1fffffe8 characters'
				)
			)
		).toBe(t('parquet.tooBig'));
	});

	it('calls everything else damaged, the library’s message kept as detail', () => {
		const p = problemOf(
			new RangeError('Invalid typed array length: 28'),
			file()
		);
		expect(p).toBeInstanceOf(UnreadableFile);
		expect(p.why).toBe(t('parquet.damaged'));
		expect(p.detail).toBe('Invalid typed array length: 28');
	});

	it('reaches the reader as a document of the file: the plain reason, and the detail behind it', async () => {
		install(parquetCore);
		const damaged = file();
		// The column's data, between the 4 magic bytes and the footer, overwritten.
		damaged.fill(0xff, 4, 60);
		const { read, unreadable } = await readFiles([
			new File([damaged], 'cities.parquet')
		]);
		expect(unreadable).toEqual([]);
		expect(read[0].error).toBe(t('parquet.damaged'));
		expect(read[0].value).toEqual({
			file: 'cities.parquet',
			fileSize: damaged.length,
			format: 'PARQUET',
			error: t('parquet.damaged'),
			detail: expect.any(String)
		});
	});
});
