import { afterAll, describe, expect, it } from 'vitest';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { install, togetherIn, uninstall } from '@arbitrary-ui/core/plugins';
import { viewsOf } from '@arbitrary-ui/core/infer/views';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { imagesCore } from '../core';
import { detailRows, galleryOrder, imageColumn, imageNames } from './gallery';
import { t } from '../i18n/index';

install(imagesCore);
afterAll(() => uninstall('images'));

const DOT =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

describe('a folder of images', () => {
	it('offers the images right in a folder together, from two on', () => {
		const files = [
			'trip/IMG_10.jpg',
			'trip/IMG_2.JPG',
			'trip/notes.json',
			'trip/raw/IMG_3.png',
			'one/only.png',
			'a.webp',
			'b.heic'
		].map((path) => ({ path }));
		const paths = (dir: string) =>
			togetherIn(files, dir).flatMap((g) => g.files.map((f) => f.path));
		expect(paths('trip')).toEqual(['trip/IMG_10.jpg', 'trip/IMG_2.JPG']);
		expect(paths('one')).toEqual([]);
		expect(paths('')).toEqual(['a.webp', 'b.heic']);
		const [group] = togetherIn(files, 'trip');
		expect(group.type.together?.label('trip')).toBe(
			t('images.folder.showFolder', { name: 'trip' })
		);
	});

	it('opened together, they become a gallery in the order their names give', () => {
		const image = (name: string) => ({
			name,
			text: `{ "image": ${JSON.stringify(name)} }`
		});
		const c = combineFiles([
			image('IMG_10.jpg'),
			image('IMG_2.jpg'),
			image('IMG_1.png')
		]);
		expect(parseJson(c.text)).toEqual([
			{ image: 'IMG_1.png' },
			{ image: 'IMG_2.jpg' },
			{ image: 'IMG_10.jpg' }
		]);
		expect(JSON.parse(c.auiText!)).toEqual({ $: { view: 'gallery' } });
	});

	it('keeps its images by name, where the names hold words like old and new', () => {
		const c = combineFiles(
			['02 old house.jpg', '01 new house.jpg'].map((name) => ({
				name,
				text: `{ "image": ${JSON.stringify(name)} }`
			}))
		);
		expect(parseJson(c.text)).toEqual([
			{ image: '01 new house.jpg' },
			{ image: '02 old house.jpg' }
		]);
	});
});

describe('the gallery view', () => {
	it('shows rows that each hold an image in the folder or in the data, not on the web', () => {
		expect(imageColumn([{ image: 'a.jpg' }, { image: 'b/c.png' }])).toBe(
			'image'
		);
		expect(imageColumn([{ id: 1, photo: DOT }])).toBe('photo');
		expect(
			imageColumn([{ image: 'https://example.com/a.jpg' }])
		).toBeUndefined();
		expect(imageColumn([{ image: 'a.jpg' }, { name: 'x' }])).toBeUndefined();
		expect(imageColumn([])).toBeUndefined();
		const [view] = viewsOf([{ image: 'a.jpg' }], {
			key: undefined,
			parent: undefined,
			fieldOptions: { view: 'gallery' }
		});
		expect(view.kind === 'plugin' && view.view.name).toBe('gallery');
		expect(view.kind === 'plugin' && view.model).toBe('image');
	});

	it('names pictures of one name by their folders', () => {
		const paths = ['new/logo.png', 'old/logo.png', 'icon.png'];
		const rows = paths.map((image) => ({ image }));
		expect(imageNames(rows, 'image')).toEqual(paths);
		expect(detailRows(rows, 'image', {}).map((r) => r.cells.name)).toEqual(
			paths
		);
		// One file twice has nothing to tell it from itself.
		expect(imageNames([rows[0], rows[0]], 'image')).toEqual([
			'logo.png',
			'logo.png'
		]);
	});

	it('orders by name, numbers as numbers, or by when taken, the undated last', () => {
		const rows = [
			{ image: 'IMG_10.jpg', taken: '2024-05-02T08:00:00' },
			{ image: 'IMG_2.jpg' },
			{ image: 'IMG_1.jpg', taken: '2024-05-03T08:00:00+02:00' },
			{ image: 'IMG_3.jpg', taken: '2023-12-31T23:00:00' },
			{ image: 'IMG_0.jpg' },
			// A screenshot: no EXIF, only when its file last changed.
			{ image: 'shot.png', modified: '2024-05-02T22:00:00.000Z' }
		];
		const names = (order: 'name' | 'date') =>
			galleryOrder(rows, 'image', order).map((i) => rows[i].image);
		expect(names('name')).toEqual([
			'IMG_0.jpg',
			'IMG_1.jpg',
			'IMG_2.jpg',
			'IMG_3.jpg',
			'IMG_10.jpg',
			'shot.png'
		]);
		// The screenshot by when its file changed, among the dates taken.
		expect(names('date')).toEqual([
			'IMG_3.jpg',
			'IMG_10.jpg',
			'shot.png',
			'IMG_1.jpg',
			'IMG_0.jpg',
			'IMG_2.jpg'
		]);
	});

	it("tables each image's name, date, camera, size, dimensions and location as text", () => {
		const rows = detailRows(
			[
				{
					image: 'trip/cat.jpg',
					taken: '2024-05-01T14:22:10+02:00',
					camera: 'Fujifilm X-T4',
					fileSize: 2048,
					width: 4000,
					height: 3000,
					location: { latitude: 50 + 5 / 60, longitude: 14 + 25 / 60 }
				},
				{ image: 'dog.png' }
			],
			'image',
			{ locale: 'en-US' }
		);
		expect(rows).toEqual([
			{
				key: 0,
				cells: {
					name: 'cat.jpg',
					taken: '2024-05-01T14:22:10+02:00',
					camera: 'Fujifilm X-T4',
					fileSize: 2048,
					dimensions: '4,000 × 3,000',
					location: '50.08333, 14.41667'
				}
			},
			{ key: 1, cells: { name: 'dog.png' } }
		]);
	});
});
