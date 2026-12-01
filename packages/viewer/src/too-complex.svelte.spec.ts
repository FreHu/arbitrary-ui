// A file its parser gives up on shows as its text, with a strip in the reader's words, not the parser's.
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import './render/layout.css';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { tooltipOf } from './render/table-testing';
import { aliasBomb } from '@arbitrary-ui/core/infer/infer-testing';
import Viewer from './Viewer.svelte';

const show = (text: string, name: string) =>
	render(Viewer, {
		doc: {
			text,
			name,
			auiOptions: {},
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
	await expect.poll(strip).toBe(t('document.tooComplex'));
	expect(document.querySelector('.parse-error')).toBeNull();
	expect(document.body.textContent).not.toMatch(/Excessive alias count/);
	expect(document.body.textContent).toContain('*a,*a');
	const tip = tooltipOf(t('document.tooComplex'));
	expect(tip).toBe(t('document.tooComplexRepeats'));
});

it('shows XML nested deeper than its parser follows as its text, saying so', async () => {
	await show(`${'<a>'.repeat(50_000)}x${'</a>'.repeat(50_000)}`, 'deep.xml');
	await expect.poll(strip).toBe(t('document.tooComplex'));
	expect(tooltipOf(t('document.tooComplex'))).toBe(
		t('document.tooComplexNests')
	);
	expect(document.body.textContent).not.toMatch(/call stack/i);
});
