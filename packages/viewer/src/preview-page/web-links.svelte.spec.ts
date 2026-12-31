import { describe, expect, it } from 'vitest';
import { opensWebLinks } from './web-links';

/** Clicks a link written as `href` inside a shadow root; returns what was asked to open. */
function clicked(href: string) {
	const opened: string[] = [];
	const host = document.body.appendChild(document.createElement('div'));
	const link = host
		.attachShadow({ mode: 'open' })
		.appendChild(document.createElement('a'));
	link.setAttribute('href', href);
	link.textContent = 'link';
	// After the helper's capture: stops the page from following what it left alone.
	const stay = (e: Event) => e.preventDefault();
	const stop = opensWebLinks((url) => opened.push(url));
	addEventListener('click', stay);
	link.click();
	stop();
	removeEventListener('click', stay);
	host.remove();
	return opened;
}

describe('web links in a frame', () => {
	it('opens web and mail addresses', () => {
		expect(clicked('https://example.com/a')).toEqual(['https://example.com/a']);
		expect(clicked('mailto:a@example.com')).toEqual(['mailto:a@example.com']);
		expect(clicked('//example.com/a')).toEqual(['https://example.com/a']);
	});

	it('leaves a path alone, though the page’s own address is a web one', () => {
		expect(location.protocol).toBe('http:');
		expect(clicked('other.json')).toEqual([]);
		expect(clicked('/data/other.json')).toEqual([]);
		expect(clicked('#heading')).toEqual([]);
	});
});
