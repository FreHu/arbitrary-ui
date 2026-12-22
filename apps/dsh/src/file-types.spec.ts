import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { install } from '@arbitrary-ui/core/plugins';
import { pickerTypes } from '@arbitrary-ui/core/infer/file-names';
import { shippedCore } from '@arbitrary-ui/shipped/core';
import { fileTypes } from '@arbitrary-ui/core/plugins';
import { describe, expect, it } from 'vitest';
import { embedsBeside } from './services';
import {
	ID,
	definitions,
	extensionGroups,
	isBinaryFile,
	isBinaryName,
	isPreviewablePath,
	viewerExtensions
} from './file-types';

install(...shippedCore);

describe('the file types the DSH plugin opens', () => {
	it('takes every built-in data extension from the file-name registry', () => {
		const g = extensionGroups();
		const all = [
			...g.text,
			...g.markdown,
			...g.sound,
			...g.picture,
			...g.binary,
			...g.media
		];
		const builtIn = Object.values(pickerTypes())
			.flat()
			.map((ext) => ext.replace(/^\./, '').toLowerCase());
		for (const ext of builtIn) expect(all).toContain(ext);
		expect(g.markdown).toEqual(expect.arrayContaining(['md', 'markdown']));
		expect(g.text).toEqual(expect.arrayContaining(['csv', 'json', 'yaml']));
	});

	it('takes plugin file types from the same registry', () => {
		const g = extensionGroups();
		for (const type of fileTypes())
			for (const ext of type.extensions)
				expect(
					[...g.text, ...g.sound, ...g.picture, ...g.binary, ...g.media],
					ext
				).toContain(ext.replace(/^\./, '').toLowerCase());
		expect(g.sound).toContain('mp3');
		expect(g.sound).toContain('webm');
		expect(g.picture).toContain('png');
		expect(g.binary).toEqual(expect.arrayContaining(['parquet', 'xlsx']));
		expect(g.media).toEqual(expect.arrayContaining(['pdf', 'mp4']));
		expect(g.text).toContain('lrc');
	});

	it('gives each extension to one renderer, with DSH defaulting Markdown, pictures and media', () => {
		const defs = definitions();
		expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
		const all = defs.flatMap((d) => d.extensions);
		expect(new Set(all).size).toBe(all.length);
		const byId = new Map(defs.map((d) => [d.id, d]));
		expect(byId.get(ID)?.priority).toBe('extension');
		expect(byId.get(`${ID}/markdown`)?.priority).toBe('builtin');
		expect(byId.get(`${ID}/sound`)?.priority).toBe('extension');
		expect(byId.get(`${ID}/picture`)?.priority).toBe('builtin');
		expect(byId.get(`${ID}/binary`)?.priority).toBe('extension');
		expect(byId.get(`${ID}/media`)?.priority).toBe('builtin');
		for (const d of defs) {
			if (!d.binaryExtensions) continue;
			expect(d.binaryExtensions).toEqual(d.extensions);
		}
	});

	it('reads binary families from the decoder registry', () => {
		for (const name of ['a.mp3', 'a.png', 'a.parquet', 'a.xlsx', 'a.pdf'])
			expect(isBinaryName(name), name).toBe(true);
		for (const name of ['a.csv', 'a.md', 'a.lrc'])
			expect(isBinaryName(name), name).toBe(false);
	});

	it('offers every registry format from Better Sidebar, except Markdown and media', () => {
		const viewer = viewerExtensions();
		expect(viewer).toEqual(
			expect.arrayContaining(['csv', 'mp3', 'png', 'parquet', 'xlsx'])
		);
		for (const ext of ['md', 'markdown', 'pdf', 'mp4', 'webm'])
			expect(viewer, ext).not.toContain(ext);
		for (const path of ['a.csv', 'a.md', 'a.mp3', 'a.parquet', 'a.pdf'])
			expect(isPreviewablePath(path), path).toBe(true);
		for (const path of ['a.txt', 'a.zip'])
			expect(isPreviewablePath(path), path).toBe(false);
	});

	it('offers markdown embeds only for formats that embed in place', () => {
		expect(
			embedsBeside([
				'data/sales.csv',
				'data/orders.parquet',
				'book.xlsx',
				'img/logo.png',
				'archive.zip'
			])
		).toEqual(['data/sales.csv', 'data/orders.parquet', 'book.xlsx']);
	});

	it('takes a file for what its bytes are, not its name', () => {
		const zip = new Uint8Array(
			readFileSync(
				join(
					import.meta.dirname,
					'../../../packages/spreadsheets/src/examples/tables/excel-workbook.xlsx'
				)
			)
		);
		expect(isBinaryFile('export.csv', zip)).toBe(true);
		expect(
			isBinaryFile('export.csv', new TextEncoder().encode('id,n\n1,2\n'))
		).toBe(false);
	});
});
