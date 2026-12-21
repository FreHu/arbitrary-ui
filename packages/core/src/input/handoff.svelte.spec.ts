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
	document.querySelectorAll('iframe').forEach((f) => f.remove());
});

/**
 * Sets up a page the extension opened: `?from=extension`, and an opener to answer. The opener is a
 * real window, so a message can name it as its sender.
 */
function openedByExtension() {
	history.replaceState(null, '', '?from=extension');
	const frame = document.body.appendChild(document.createElement('iframe'));
	const opener = frame.contentWindow!;
	const postMessage = vi
		.spyOn(opener, 'postMessage')
		.mockImplementation(() => {});
	vi.spyOn(window, 'opener', 'get').mockReturnValue(opener);
	return { opener, postMessage };
}

const send = (data: unknown, origin: string, source: Window | null = null) =>
	dispatchEvent(new MessageEvent('message', { data, origin, source }));

const handoff = {
	type: OPEN,
	text: '{"a":1}',
	source: 'https://shop.example/api'
};

describe('a response handed over by the extension', () => {
	it('is asked for, then shown when the extension that opened the page sends it', () => {
		const { opener, postMessage } = openedByExtension();
		const onOpen = vi.fn();
		const stop = receiveFromExtension(onOpen);
		expect(postMessage).toHaveBeenCalledWith({ type: READY }, '*');
		// The address forgets it, so a reload doesn't wait again.
		expect(location.search).toBe('');
		send(handoff, 'chrome-extension://abcdefghijklmnop', opener);
		expect(onOpen).toHaveBeenCalledWith(handoff);
		stop();
	});
	it('is taken from an extension only, and only in the right shape', () => {
		const { opener } = openedByExtension();
		const onOpen = vi.fn();
		const onUnreadable = vi.fn();
		const stop = receiveFromExtension(onOpen, onUnreadable);
		send(handoff, 'https://evil.example', opener);
		expect(onUnreadable).not.toHaveBeenCalled();
		// The extension hands over another shape: said, not ignored.
		send(
			{
				type: OPEN,
				text: 42,
				source: 'x'
			},
			'chrome-extension://abc',
			opener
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
	it('waits for the extension that opened it, past what other extensions post first', () => {
		const { opener } = openedByExtension();
		const onOpen = vi.fn();
		const onUnreadable = vi.fn();
		const stop = receiveFromExtension(onOpen, onUnreadable);
		send({ hello: 'from another extension' }, 'chrome-extension://other');
		send(handoff, 'chrome-extension://other');
		expect(onOpen).not.toHaveBeenCalled();
		expect(onUnreadable).not.toHaveBeenCalled();
		send(handoff, 'chrome-extension://ours', opener);
		expect(onOpen).toHaveBeenCalledWith(handoff);
		stop();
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
	it('carries the name the text reads as, when the extension has one', () => {
		const named = { ...handoff, name: 'clippy.toml' };
		expect(isHandoff(named)).toBe(true);
		expect(isHandoff({ ...handoff, name: 42 })).toBe(false);
	});
	it('a page the extension didn’t open asks for nothing', () => {
		const onOpen = vi.fn();
		receiveFromExtension(onOpen)();
		send(handoff, 'chrome-extension://abc');
		expect(onOpen).not.toHaveBeenCalled();
	});
});
