// Has the field that is open write its text before the next one opens: a tap sends the click that opens the
// next in the same moment the first loses the keyboard.
import type { ValueEditing } from './context';
import { inBackground } from './in-background';

/**
 * Runs `go` once what is typed in an open field is written, or on its way to the host: a text the file refuses
 * is refused at once, its field stays open saying why, and `go` doesn't run. A host that takes a while to
 * answer isn't waited for, as the reader types on. Runs at once where no field is open.
 */
export function whenFree(edit: ValueEditing | undefined, go: () => void) {
	if (!edit?.typing) {
		go();
		return;
	}
	const onItsWay = new Promise<boolean>((done) => setTimeout(() => done(true)));
	inBackground(
		Promise.race([edit.finish(), onItsWay]).then((free) => {
			if (free) go();
		})
	);
}
