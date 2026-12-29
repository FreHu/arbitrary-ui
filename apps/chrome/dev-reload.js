// Picks up `npm run dev:extension` rebuilds. Chrome reads an unpacked extension's files from
// disk, so the stamp the build writes is visible here as soon as it lands. A change to the
// content scripts or manifest reloads the whole extension (which closes the side panel); a
// change to the panel alone reloads just the panel page.
// Without a stamp (a normal build) it stops after the first check.
(() => {
	const url = chrome.runtime.getURL('dev-build.txt');
	const read = () =>
		fetch(url, { cache: 'no-store' })
			.then((r) => (r.ok ? r.json() : undefined))
			.catch(() => undefined);
	const isPage = typeof document !== 'undefined';

	read().then((first) => {
		if (!first) return;
		const timer = setInterval(async () => {
			const now = await read();
			if (!now || now.built === first.built) return;
			if (now.scripts !== first.scripts) {
				clearInterval(timer);
				chrome.runtime.reload();
			} else if (isPage) {
				clearInterval(timer);
				location.reload();
			}
		}, 1500);
	});
})();
