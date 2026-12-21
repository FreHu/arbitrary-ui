import { describe, expect, it, vi } from 'vitest';
import { openFloating } from './floating';

/** Builds a popup and its anchor, both inside a shadow root, as the `<arbitrary-ui>` tag has them. */
function inShadow() {
	const host = document.createElement('div');
	document.body.append(host);
	const root = host.attachShadow({ mode: 'open' });
	const anchor = document.createElement('button');
	const menu = document.createElement('div');
	menu.innerHTML = '<button type="button">Group</button>';
	root.append(anchor, menu);
	return {
		host,
		root,
		anchor,
		menu
	};
}

const pointerdown = (target: EventTarget) =>
	target.dispatchEvent(
		new PointerEvent('pointerdown', {
			bubbles: true,
			composed: true
		})
	);

describe('a popup in a shadow root', () => {
	it('stays open when a pointer goes down inside it', () => {
		const { anchor, menu } = inShadow();
		const onclose = vi.fn();
		const action = openFloating(menu, {
			x: 10,
			y: 10,
			onclose,
			anchor
		});

		pointerdown(menu.querySelector('button')!);
		expect(onclose).not.toHaveBeenCalled();

		pointerdown(document.body);
		expect(onclose).toHaveBeenCalledOnce();

		action.destroy();
	});
});
