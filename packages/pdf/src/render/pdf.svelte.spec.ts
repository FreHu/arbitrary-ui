// Headless Chromium has no PDF viewer, so these check the frame's address, type and bytes, not the
// pages drawn: research's PDF probe checks those in Chrome.
import { describe, expect, it, vi } from 'vitest';
import {
	showWithFiles as show,
	withPlugin
} from '@arbitrary-ui/viewer/render/table-testing';
import { pdf } from '../viewer';
import { pdfDocument } from '../infer/pdf';
import { t } from '../i18n/index';
import * as here from './frames-here';
import { t as appT } from '@arbitrary-ui/core/i18n/language.svelte';

withPlugin(pdf);

vi.mock('./frames-here', { spy: true });

const PDF = '%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n';
const bytes = new TextEncoder().encode(PDF);
/** Holds the PDF as a carried file comes back: a blob with no type. */
const untyped = () => new Blob([bytes]);
const doc = () =>
	pdfDocument('docs/manual.pdf', bytes, {
		tail: new Uint8Array(),
		size: 2_400_000
	});

const frame = () => document.querySelector<HTMLIFrameElement>('.au-pdf iframe');
const link = () => document.querySelector<HTMLAnchorElement>('.au-pdf a');

describe('an opened PDF', () => {
	it('shows in a blob: frame typed as a PDF, with a link to it in a new tab', async () => {
		vi.mocked(here.framesPdf).mockReturnValue(true);
		await show(doc(), { 'docs/manual.pdf': untyped() });
		await expect.poll(frame).toBeTruthy();
		const src = frame()!.src;
		expect(src).toMatch(/^blob:/);
		expect(frame()!.title).toBe('manual.pdf');
		expect(frame()!.hasAttribute('sandbox')).toBe(false);
		const got = await (await fetch(src)).blob();
		expect(got.type).toBe('application/pdf');
		expect(await got.text()).toBe(PDF);
		expect(link()!.href).toBe(src);
		expect(link()!.target).toBe('_blank');
		expect(link()!.textContent.trim()).toBe(t('pdf.openInNewTab'));
	});

	it('shows the link with its name and size where the page can’t frame it', async () => {
		vi.mocked(here.framesPdf).mockReturnValue(false);
		await show(doc(), { 'docs/manual.pdf': untyped() });
		await expect.poll(link).toBeTruthy();
		expect(frame()).toBeNull();
		expect(document.querySelector('.au-pdf')!.textContent).toContain(
			'manual.pdf · 2.4 MB'
		);
		expect(document.querySelector('.au-pdf')!.textContent).toContain(
			t('pdf.cantShowHere')
		);
	});

	it('falls back to the link when the page’s policy refuses the frame', async () => {
		vi.mocked(here.framesPdf).mockReturnValue(true);
		await show(doc(), { 'docs/manual.pdf': untyped() });
		await expect.poll(frame).toBeTruthy();
		document.dispatchEvent(
			new SecurityPolicyViolationEvent('securitypolicyviolation', {
				effectiveDirective: 'frame-src',
				blockedURI: 'blob',
				violatedDirective: 'frame-src',
				originalPolicy: "default-src 'self'",
				disposition: 'enforce',
				statusCode: 200
			})
		);
		await expect.poll(frame).toBeNull();
		expect(link()).toBeTruthy();
	});

	it('says so when the file isn’t in the opened folder', async () => {
		await show(doc(), {});
		await expect
			.poll(() => document.querySelector('.au-pdf .note')?.textContent)
			.toBe(appT('value.localMissing', { path: 'docs/manual.pdf' }));
	});

	it('leaves a path to a PDF elsewhere in data as text', async () => {
		vi.mocked(here.framesPdf).mockReturnValue(true);
		await show(
			{ invoice: 'inv/1.pdf', pdf: 'x.pdf' },
			{ 'inv/1.pdf': untyped(), 'x.pdf': untyped() }
		);
		await expect.poll(() => document.body.textContent).toContain('inv/1.pdf');
		expect(document.querySelector('.au-pdf')).toBeNull();
	});
});
