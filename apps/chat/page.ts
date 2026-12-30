// Puts the built page into one HTML text: its script and stylesheet gzipped, as a chat app caps a page's size
// (Orca at 3 MiB). Node runs it as it is, at the command's build.
import { gzipSync } from 'node:zlib';

const packed = (text: string) =>
	gzipSync(text, { level: 9 }).toString('base64');

export const chatPage = (js: string, css: string) => `<!doctype html>
<html><head><meta charset="utf-8"><title>Arbitrary UI</title></head><body><div id="app"></div>
<script type="text/plain" id="css">${packed(css)}</script>
<script type="text/plain" id="js">${packed(js)}</script>
<script>(async () => {
const text = (id) => new Response(new Blob([Uint8Array.from(atob(document.getElementById(id).textContent), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
const [css, js] = await Promise.all([text('css'), text('js')]);
const add = (tag, code, to) => to.append(Object.assign(document.createElement(tag), { textContent: code }));
add('style', css, document.head);
add('script', js, document.body);
})()</script></body></html>
`;
