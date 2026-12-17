import { describe, expect, it } from 'vitest';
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

describe('a link option', () => {
	const apps = { link: "'https://store.example.com/app/' + appId" };
	const at = (key: string, item: Record<string, unknown>, link: string) =>
		formatValue(key, item[key], item, {}, { link });

	it('links a value without changing how it reads', () => {
		const f = formatValue('appId', 730, { appId: 730 }, {}, apps);
		expect(f).toMatchObject({
			kind: 'plain',
			text: '730',
			href: 'https://store.example.com/app/730'
		});
		expect(f.title).toContain('store.example.com');
	});
	it('reads the other fields of the item', () => {
		const item = { file: 'src/lib/a.js', line: 93 };
		expect(at('file', item, "'/ui/' + file + '#L' + line")).toMatchObject({
			text: 'src/lib/a.js',
			href: '/ui/src/lib/a.js#L93',
			title: 'Open ui/src/lib/a.js#L93'
		});
	});
	it('reads a value in a list or alone under its own key', () => {
		expect(formatValue('appId', 730, [730], {}, apps).href).toBe(
			'https://store.example.com/app/730'
		);
	});
	it('encodes each value for where it lands: path, query, fragment', () => {
		const item = { repo: 'owner/my repo', q: 'Tom & Jerry #1', h: 'a b' };
		expect(
			at('repo', item, "'https://example.com/' + repo + '?q=' + q + '#' + h")
				.href
		).toBe(
			'https://example.com/owner/my%20repo?q=Tom%20%26%20Jerry%20%231#a%20b'
		);
		expect(at('id', { id: 'a?b#c' }, "'https://example.com/' + id").href).toBe(
			'https://example.com/a%3Fb%23c'
		);
	});
	it('keeps an address the data holds whole, when it starts the link', () => {
		const item = { url: 'https://example.com/a?b=1', page: 'x y' };
		expect(at('url', item, "url + '&p=' + page").href).toBe(
			'https://example.com/a?b=1&p=x%20y'
		);
	});
	it('adds numbers inside a part, and joins them to text without string()', () => {
		expect(
			at('a', { a: 1, b: 2 }, "'https://example.com/' + (a + b)").href
		).toBe('https://example.com/3');
	});
	it('none where a value it needs is empty, or the formula gives null', () => {
		for (const id of ['', null, undefined])
			expect(
				at('id', { id }, "'https://example.com/' + id").href
			).toBeUndefined();
		const files = 'binary ? null : path';
		expect(
			at('path', { path: 'a.zip', binary: true }, files).href
		).toBeUndefined();
		expect(at('path', { path: 'a.json' }, files).href).toBe('a.json');
	});
	it('none for a formula with a mistake, or a scheme other than http(s)', () => {
		expect(at('id', { id: 1 }, "'https://x/' +").href).toBeUndefined();
		expect(at('id', { id: 1 }, 'nope(id)').href).toBeUndefined();
		expect(at('id', { id: 1 }, "'javascript:alert(' + id + ')'").href).toBe(
			undefined
		);
		expect(
			at('url', { url: 'javascript:alert(1)' }, 'url').href
		).toBeUndefined();
		expect(at('id', { id: 1 }, "'//evil.example/' + id").href).toBeUndefined();
	});
	it('links a path beside the data or from the root, its slashes kept as folders', () => {
		expect(
			at('path', { path: 'exports/my orders#1.json' }, 'path')
		).toMatchObject({
			href: 'exports/my%20orders%231.json',
			title: 'Open exports/my orders#1.json'
		});
		expect(at('id', { id: 'setup' }, "'docs/' + id + '.md'").href).toBe(
			'docs/setup.md'
		);
		expect(at('path', { path: 'a.json' }, "'/' + path").href).toBe('/a.json');
	});
	it('wins over a link the value already had', () => {
		expect(
			at(
				'website',
				{ website: 'example.com' },
				"'https://archive.example/save/' + website"
			).href
		).toBe('https://archive.example/save/example.com');
	});
	it("leaves an image's own address alone", () => {
		const png =
			'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
		const f = formatValue('logo', png, { logo: png }, {}, { link: 'logo' });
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
