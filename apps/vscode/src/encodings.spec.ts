import { expect, it } from 'vitest';
import { holdsIn } from './encodings';

it('knows what an encoding holds, by VS Code’s name for it', () => {
	const held = (name: string, chars: string) =>
		[...chars].filter((c) => holdsIn(name)!(c)).join('');
	expect(held('windows1252', 'aé€ř')).toBe('aé€');
	expect(held('windows1250', 'ař€я')).toBe('ař€');
	expect(held('iso88592', 'ř€')).toBe('ř');
	expect(held('koi8r', 'яř')).toBe('я');
	expect(held('cp866', 'яř')).toBe('я');
	expect(held('shiftjis', '日ř')).toBe('日');
	// Latin-1 has no €, though browsers read it as windows-1252.
	expect(held('iso88591', 'é€')).toBe('é');
});

it('has nothing to say of Unicode, nor of an encoding there is no table of', () => {
	for (const name of ['utf8', 'utf8bom', 'utf16le', 'cp852', undefined])
		expect(holdsIn(name), name).toBeUndefined();
});
