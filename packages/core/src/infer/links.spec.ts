import { describe, expect, it } from 'vitest';
import { formatValue } from './values';

describe('websites without a scheme', () => {
	it('a domain under a website key links to it over https', () => {
		expect(formatValue('website', 'example.com')).toMatchObject({
			kind: 'url',
			text: 'example.com',
			href: 'https://example.com'
		});
		expect(formatValue('homepageUrl', 'www.example.co.uk/about').href).toBe(
			'https://www.example.co.uk/about'
		);
	});
	it('not under other keys, nor for text that is not a domain', () => {
		expect(formatValue('fileName', 'report.pdf').kind).not.toBe('url');
		expect(formatValue('website', 'coming soon').kind).not.toBe('url');
		expect(formatValue('website', 'v1.2').kind).not.toBe('url');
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
