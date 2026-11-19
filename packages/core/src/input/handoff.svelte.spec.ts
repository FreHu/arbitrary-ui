import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	OPEN,
	READY,
	fromExtension,
	isHandoff,
	receiveFromExtension
} from './handoff';

const start = location.href;
afterEach(() => {
	history.replaceState(null, '', start);
	vi.restoreAllMocks();
});

/** Sets up a page the extension opened: `?from=extension`, and an opener to answer. */
function openedByExtension() {
	history.replaceState(null, '', '?from=extension');
	const opener = { postMessage: vi.fn() };
	vi.spyOn(window, 'opener', 'get').mockReturnValue(opener);
	return opener;
}

const send = (data: unknown, origin: string) =>
	dispatchEvent(new MessageEvent('message', { data, origin }));

describe('a response handed over by the extension', () => {
	it('is asked for, then shown when an extension sends it', () => {
		const opener = openedByExtension();
		const onOpen = vi.fn();
		const stop = receiveFromExtension(onOpen);
		expect(opener.postMessage).toHaveBeenCalledWith({ type: READY }, '*');
		// The address forgets it, so a reload doesn't wait again.
		expect(location.search).toBe('');
		const h = {
			type: OPEN,
			text: '{"a":1}',
			source: 'https://shop.example/api'
		};
		send(h, 'chrome-extension://abcdefghijklmnop');
		expect(onOpen).toHaveBeenCalledWith(h);
		stop();
	});
	it('is taken from an extension only, and only in the right shape', () => {
		openedByExtension();
		const onOpen = vi.fn();
		const onUnreadable = vi.fn();
		const stop = receiveFromExtension(onOpen, onUnreadable);
		send(
			{
				type: OPEN,
				text: '{}',
				source: 'x'
			},
			'https://evil.example'
		);
		expect(onUnreadable).not.toHaveBeenCalled();
		// An extension that hands over another shape: said, not ignored.
		send(
			{
				type: OPEN,
				text: 42,
				source: 'x'
			},
			'chrome-extension://abc'
		);
		expect(onOpen).not.toHaveBeenCalled();
		expect(onUnreadable).toHaveBeenCalledOnce();
		stop();
		expect(fromExtension('chrome-extension://abc')).toBe(true);
		expect(
			isHandoff({
				type: OPEN,
				text: '',
				source: ''
			})
		).toBe(true);
	});
	it('keeps its format, which extensions built from older commits still send', () => {
		expect([READY, OPEN]).toEqual(['arbitrary-ui:ready', 'arbitrary-ui:open']);
		expect(
			isHandoff({
				type: 'arbitrary-ui:open',
				text: '{"a":1}',
				source: 'https://shop.example/api'
			})
		).toBe(true);
	});
	it('a page the extension didn’t open asks for nothing', () => {
		const onOpen = vi.fn();
		receiveFromExtension(onOpen)();
		send(
			{
				type: OPEN,
				text: '{}',
				source: 'x'
			},
			'chrome-extension://abc'
		);
		expect(onOpen).not.toHaveBeenCalled();
	});
});
