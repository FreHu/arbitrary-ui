import { describe, expect, it } from 'vitest';
import { heldModifier, type Press } from './shortcuts';

const press = (held: Partial<Press> = {}): Press => ({
	altKey: false,
	ctrlKey: false,
	metaKey: false,
	shiftKey: false,
	...held
});

describe('heldModifier', () => {
	it('names the one modifier held, Ctrl and ⌘ alike', () => {
		expect(heldModifier(press())).toBe('none');
		expect(heldModifier(press({ altKey: true }))).toBe('alt');
		expect(heldModifier(press({ ctrlKey: true }))).toBe('mod');
		expect(heldModifier(press({ metaKey: true }))).toBe('mod');
	});
	it('takes Shift or two at once as no shortcut', () => {
		expect(heldModifier(press({ shiftKey: true }))).toBeUndefined();
		expect(heldModifier(press({ ctrlKey: true, shiftKey: true }))).toBe(
			undefined
		);
		expect(heldModifier(press({ ctrlKey: true, altKey: true }))).toBe(
			undefined
		);
	});
});
