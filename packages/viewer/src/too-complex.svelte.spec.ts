// A file its parser gives up on shows as its text, with a strip in the reader's words, not the parser's.
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import './render/layout.css';
import { tooltipOf } from './render/table-testing';
import { aliasBomb } from '@arbitrary-ui/core/infer/testing';
import Viewer from './Viewer.svelte';

const show = (text: string, name: string) =>
	render(Viewer, {
		doc: {
			text,
			name,
			hints: {},
			format: { locale: 'en-US', timeZone: 'UTC' },
			theme: '',
			css: '',
			language: 'en'
		},
		host: {}
	});
const strip = () => document.querySelector('.au-too-complex')?.textContent;

it('shows a YAML alias bomb as its text, saying it is too complex and harmless here', async () => {
	await show(aliasBomb, 'bomb.yaml');
	await expect.poll(strip).toMatch(/too complex to show as data/);
	expect(document.querySelector('.parse-error')).toBeNull();
	expect(document.body.textContent).not.toMatch(/Excessive alias count/);
	expect(document.body.textContent).toContain('*a,*a');
	const tip = tooltipOf(
		'Shown as text: this file is too complex to show as data.'
	);
	expect(tip).toMatch(/repeat other parts/);
	expect(tip).toMatch(/Nothing in it runs here/);
});

it('shows XML nested deeper than its parser follows as its text, saying so', async () => {
	await show(`${'<a>'.repeat(50_000)}x${'</a>'.repeat(50_000)}`, 'deep.xml');
	await expect.poll(strip).toMatch(/too complex/);
	expect(
		tooltipOf('Shown as text: this file is too complex to show as data.')
	).toMatch(/more levels inside one another/);
	expect(document.body.textContent).not.toMatch(/call stack/i);
});
