// Runs before each rendering spec file: twinkleplop's grammars load on first use, and code rendered
// before they arrive renders again once they do. Loaded first, a spec sees code colored once, as a
// reader does after the first code on a page. Each file starts with nothing kept in the browser, and
// `page.viewport` waits for the frame's resize event.
import { loadSyntax } from '@arbitrary-ui/core/infer/values/syntax';
import { page } from 'vitest/browser';

await loadSyntax();

/**
 * Empties what the browser keeps for the page. Files that run side by side have a browser context each, but
 * those that run one after another on the same page share its storage: without this, a file's first test
 * finds what the file before it left.
 */
async function forgetEverything() {
	localStorage.clear();
	sessionStorage.clear();
	for (const { name } of await indexedDB.databases())
		await new Promise<void>((done, fail) => {
			const r = indexedDB.deleteDatabase(name!);
			r.onsuccess = () => done();
			r.onerror = () => fail(r.error ?? new Error(`Couldn't delete ${name}`));
			r.onblocked = () =>
				fail(new Error(`${name} is still open in the file before`));
		});
	const files = await navigator.storage.getDirectory();
	for await (const name of files.keys())
		await files.removeEntry(name, { recursive: true });
}
await forgetEverything();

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
