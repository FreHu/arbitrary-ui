// Runs before each rendering spec file: twinkleplop's grammars load on first use, and code rendered
// before they arrive renders again once they do. Loaded first, a spec sees code colored once, as a
// reader does after the first code on a page. And `page.viewport` waits for the frame's resize event.
import { loadSyntax } from '@arbitrary-ui/core/infer/values/syntax';
import { page } from 'vitest/browser';

await loadSyntax();

const resizeTo = page.viewport.bind(page);
/**
 * Resizes the test's frame and waits for its resize event. Playwright's call returns once the frame
 * has its new size, but the event lands a frame or two later and closes a menu opened meanwhile
 * (floating.ts): a spec that was the first in its file to change the size failed, the others passed.
 */
page.viewport = async (width: number, height: number) => {
	if (innerWidth === width && innerHeight === height)
		return resizeTo(width, height);
	const resized = new Promise<void>((done, fail) => {
		const timer = setTimeout(
			() =>
				fail(new Error(`no resize event after viewport(${width}, ${height})`)),
			2000
		);
		addEventListener(
			'resize',
			() => {
				clearTimeout(timer);
				done();
			},
			{ once: true }
		);
	});
	await resizeTo(width, height);
	await resized;
};
