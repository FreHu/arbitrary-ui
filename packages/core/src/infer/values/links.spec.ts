import { describe, expect, it } from 'vitest';
import { columnKey } from '../shape';
import { formatValue } from '../values';

describe('websites without a scheme', () => {
	it('a domain under a website key links to it over https', () => {
		expect(formatValue('website', 'example.com')).toMatchObject({
			kind: 'link',
			text: 'example.com',
			href: 'https://example.com'
		});
		expect(formatValue('homepageUrl', 'www.example.co.uk/about').href).toBe(
			'https://www.example.co.uk/about'
		);
	});
	it('not under other keys, nor for text that is not a domain', () => {
		expect(formatValue('fileName', 'report.pdf').kind).not.toBe('link');
		expect(formatValue('website', 'coming soon').kind).not.toBe('link');
		expect(formatValue('website', 'v1.2').kind).not.toBe('link');
	});
});

describe('a web address with a user name before @', () => {
	it('shows the site it goes to, the address as written in its tooltip', () => {
		const url = 'https://bank.example.com@evil.example/login';
		expect(formatValue('profile', url)).toMatchObject({
			kind: 'link',
			text: 'evil.example/login',
			title: url
		});
		expect(
			formatValue('profile', 'https://bank.example.com:pw@evil.example').text
		).toBe('evil.example');
	});
});

describe('phone numbers', () => {
	it('dial the digits, keeping a leading +', () => {
		expect(formatValue('phone', '+420 777 123 456')).toMatchObject({
			kind: 'plain',
			text: '+420 777 123 456',
			href: 'tel:+420777123456'
		});
		expect(formatValue('mobilePhone', '(555) 010-9999').href).toBe(
			'tel:5550109999'
		);
	});
	it('not without a phone key, nor when it is not a number', () => {
		expect(formatValue('code', '+420 777 123 456').href).toBeUndefined();
		expect(formatValue('phone', 'ask at the desk').href).toBeUndefined();
		expect(formatValue('phone', '123').href).toBeUndefined();
	});
});

describe('a link template option', () => {
	const apps = { linkTemplate: 'https://store.example.com/app/{value}' };

	it('links a simple value without changing how it reads', () => {
		const f = formatValue('appId', 730, undefined, {}, apps);
		expect(f).toMatchObject({
			kind: 'plain',
			text: '730',
			href: 'https://store.example.com/app/730'
		});
		expect(f.title).toContain('store.example.com');
		expect(formatValue('app', 730, undefined, {}, apps)).toMatchObject({
			kind: 'number',
			text: '730',
			href: 'https://store.example.com/app/730'
		});
	});
	it('encodes the value, so it stays one path segment', () => {
		expect(formatValue('id', 'a/b?c#d', undefined, {}, apps).href).toBe(
			'https://store.example.com/app/a%2Fb%3Fc%23d'
		);
	});
	it('wins over a link the value already had', () => {
		expect(
			formatValue(
				'website',
				'example.com',
				undefined,
				{},
				{
					linkTemplate: 'https://archive.example/save/{value}'
				}
			).href
		).toBe('https://archive.example/save/example.com');
	});
	it('names a path link by what the value reads as, linking the value itself', () => {
		const f = formatValue(
			'path',
			'a1',
			undefined,
			{},
			{
				linkTemplate: '{value}',
				values: { a1: 'docs' }
			}
		);
		expect(f).toMatchObject({ text: 'docs', href: 'a1' });
		expect(f.title).toContain('docs');
		expect(f.title).not.toContain('a1');
	});
	it('none for an empty value, a structure, a non-http template or one without the token', () => {
		expect(formatValue('x', '', undefined, {}, apps).href).toBeUndefined();
		expect(formatValue('x', null, undefined, {}, apps).href).toBeUndefined();
		expect(
			formatValue('x', { id: 1 }, undefined, {}, apps).href
		).toBeUndefined();
		expect(
			formatValue(
				'x',
				1,
				undefined,
				{},
				{
					linkTemplate: 'javascript:alert({value})'
				}
			).href
		).toBeUndefined();
		expect(
			formatValue(
				'x',
				1,
				undefined,
				{},
				{
					linkTemplate: 'https://example.com/fixed'
				}
			).href
		).toBeUndefined();
		expect(
			formatValue(
				'x',
				'https',
				undefined,
				{},
				{
					linkTemplate: '{value}://example.com'
				}
			).href
		).toBeUndefined();
	});
	it('links to a path beside the data, its slashes kept as folders', () => {
		const files = { linkTemplate: '{value}' };
		expect(
			formatValue('path', 'exports/my orders.json', undefined, {}, files)
		).toMatchObject({
			href: 'exports/my%20orders.json',
			title: 'Open exports/my orders.json'
		});
		expect(
			formatValue(
				'id',
				'setup',
				undefined,
				{},
				{ linkTemplate: 'docs/{value}.md' }
			).href
		).toBe('docs/setup.md');
	});
	it('no path link out of the folder, from the root, or to a scheme', () => {
		const files = { linkTemplate: '{value}' };
		for (const v of ['../secret.json', 'a/../../b', '/etc/passwd'])
			expect(formatValue('path', v, undefined, {}, files).href).toBeUndefined();
		expect(
			formatValue('path', 'javascript:alert(1)', undefined, {}, files).href
		).toBe('javascript%3Aalert(1)');
		for (const linkTemplate of ['/{value}', '../{value}', '//{value}'])
			expect(
				formatValue('path', 'a.json', undefined, {}, { linkTemplate }).href
			).toBeUndefined();
	});
	it('none in a row its linkUnless column marks', () => {
		const fieldOptions = {
			linkTemplate: '{value}',
			linkUnless: columnKey('binary')
		};
		expect(
			formatValue(
				'path',
				'a.zip',
				{ path: 'a.zip', binary: true },
				{},
				fieldOptions
			).href
		).toBeUndefined();
		expect(
			formatValue('path', 'a.json', { path: 'a.json' }, {}, fieldOptions).href
		).toBe('a.json');
	});
	it("leaves an image's own address alone", () => {
		const png =
			'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
		const f = formatValue('logo', png, undefined, {}, apps);
		expect(f.kind).toBe('image');
		expect(f.href).toBe(png);
	});
});

describe('coordinates', () => {
	const place = {
		name: 'Prague',
		lat: 50.0755,
		lng: 14.4378
	};
	it('a latitude beside a longitude links to the point on a map', () => {
		const f = formatValue('lat', place.lat, place);
		expect(f).toMatchObject({ kind: 'plain', text: '50.0755' });
		expect(f.href).toBe(
			'https://www.openstreetmap.org/?mlat=50.0755&mlon=14.4378#map=15/50.0755/14.4378'
		);
		expect(formatValue('lng', place.lng, place).href).toBe(f.href);
	});
	it('pairs by prefix, as text too', () => {
		const trip = {
			startLatitude: '50.0755',
			startLongitude: '14.4378',
			endLat: 49.19,
			endLon: 16.61
		};
		expect(
			formatValue('startLatitude', trip.startLatitude, trip).href
		).toContain('mlat=50.0755&mlon=14.4378');
		expect(formatValue('endLon', trip.endLon, trip).href).toContain(
			'mlat=49.19&mlon=16.61'
		);
	});
	it('no partner, or out of range: no link', () => {
		expect(formatValue('lat', 50, { lat: 50 }).href).toBeUndefined();
		expect(formatValue('lat', 120, { lat: 120, lng: 14 }).href).toBeUndefined();
	});
	it('a partner that is no number: no link', () => {
		expect(
			formatValue('lng', 14.4378, { lat: 'abc', lng: 14.4378 }).href
		).toBeUndefined();
		expect(
			formatValue('lng', 14.4378, { lat: NaN, lng: 14.4378 }).href
		).toBeUndefined();
		for (const lat of ['0x1F', ' 50.0755 ', 'Infinity'])
			expect(
				formatValue('lng', 14.4378, { lat, lng: 14.4378 }).href
			).toBeUndefined();
	});
	it("a coordinate in Google Takeout's E7 units is read at its scale", () => {
		const record = { latitudeE7: 501234567, longitudeE7: 144378000 };
		const f = formatValue('latitudeE7', record.latitudeE7, record);
		expect(f).toMatchObject({ kind: 'plain', text: '50.1234567' });
		expect(f.href).toBe(
			'https://www.openstreetmap.org/?mlat=50.1234567&mlon=14.4378#map=15/50.1234567/14.4378'
		);
		expect(formatValue('longitudeE7', record.longitudeE7, record).href).toBe(
			f.href
		);
	});
});
