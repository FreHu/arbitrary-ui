// Defines the HTML a markdown text may hold, as GitHub lets a README hold it: the tags for text and
// layout (`<details>`, `<kbd>`, `<sub>`, `<picture>`, `<img width>`, `align`), and nothing that
// runs, styles the page or reaches the network unasked. DOMPurify removes the rest.
import DOMPurify from 'dompurify';

const TAGS = [
	'a',
	'abbr',
	'b',
	'blockquote',
	'br',
	'caption',
	'cite',
	'code',
	'dd',
	'del',
	'details',
	'div',
	'dl',
	'dt',
	'em',
	'figcaption',
	'figure',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'hr',
	'i',
	'img',
	'input',
	'ins',
	'kbd',
	'li',
	'mark',
	'ol',
	'p',
	'picture',
	'pre',
	'q',
	's',
	'samp',
	'section',
	'small',
	'source',
	'span',
	'strong',
	'sub',
	'summary',
	'sup',
	'table',
	'tbody',
	'td',
	'tfoot',
	'th',
	'thead',
	'tr',
	'u',
	'ul',
	'var'
];

const ATTRS = [
	'align',
	'alt',
	'checked',
	'class',
	'colspan',
	'datetime',
	'dir',
	'disabled',
	'height',
	'href',
	'id',
	'lang',
	'media',
	'open',
	'reversed',
	'rowspan',
	'span',
	'src',
	'srcset',
	'start',
	'title',
	'type',
	'width',
	// The markdown's own: footnotes and callouts.
	'data-callout',
	'data-footnote-backref',
	'data-footnote-ref',
	'data-footnotes'
];

/** Lists the classes the markdown's own HTML carries; a class of the text's could restyle the page. */
const OWN_CLASSES = new Set([
	'au-callout',
	'au-callout-title',
	'data-footnote-backref',
	'footnotes',
	'sr-only'
]);

/** Matches an address on another site: `https://…`, `http://…`, `//…`. */
const ON_WEB = /^(?:https?:)?\/\//i;

/** Holds the ids the call under way keeps: its own prefix's, so the text can't take the page's. */
let ownIds = '';
let purifier: ReturnType<typeof DOMPurify> | undefined;

/** Builds DOMPurify on first use: without a window (Node, a build step) it can't be built. */
function purify() {
	if (purifier) return purifier;
	purifier = DOMPurify(window);
	purifier.addHook('uponSanitizeAttribute', (_node, data) => {
		if (data.attrName === 'class') {
			// `language-sql` names a code block's language, for its colors.
			const kept = data.attrValue
				.split(/\s+/)
				.filter((c) => OWN_CLASSES.has(c) || /^language-[\w+#.-]+$/.test(c));
			if (kept.length) data.attrValue = kept.join(' ');
			else data.keepAttr = false;
		} else if (data.attrName === 'id' && !data.attrValue.startsWith(ownIds))
			data.keepAttr = false;
		// An image inside the data, as `src` keeps it: DOMPurify takes `data:` in `src` only.
		else if (
			data.attrName === 'srcset'
			&& /^\s*data:image\/[\w+.-]+[;,]/i.test(data.attrValue)
		)
			data.forceKeepAttr = true;
	});
	return purifier;
}

/**
 * Returns `html` with only what is safe in the page. Its images load nothing from the page's own
 * address. One on the web stays its alt text (a link to it, or text inside the link around it)
 * unless the reader lets its site load (`webImages`): an <img> loads the moment it's on the
 * page, telling its site who opened the file. One by a path in the data's folder (`assets/logo.png`) keeps the path in `data-au-local` (`data-au-local-srcset`
 * on a <source>) and no address, inside a `.au-local-image` box, for the viewer to read through
 * the host (folderImages). The only inputs are task lists' checkboxes, which can't be changed.
 */
export function safeHtml(
	html: string,
	{
		idPrefix,
		webImages
	}: { idPrefix: string; webImages: (src: string) => boolean }
): string {
	ownIds = idPrefix;
	// In DOMPurify's own document, which loads nothing: an image in the page's starts loading
	// as soon as it has an address, on the page or not.
	const fragment = purify().sanitize(html, {
		ALLOWED_TAGS: TAGS,
		ALLOWED_ATTR: ATTRS,
		ALLOW_DATA_ATTR: false,
		RETURN_DOM_FRAGMENT: true
	});
	// Comes back null only for XHTML that doesn't parse, and this parses HTML: shows nothing then.
	if (!fragment) return '';
	for (const input of fragment.querySelectorAll('input'))
		if (input.type === 'checkbox') input.disabled = true;
		else input.remove();
	for (const source of fragment.querySelectorAll('source'))
		sourceAddress(source, webImages);
	const images = [...fragment.querySelectorAll('img')];
	// Told before an image not loaded turns into its text: the rest of the row stays one.
	for (const img of images)
		if (sharesLine(img)) img.classList.add('au-image-in-line');
	for (const img of images) imageAddress(img, webImages);
	const box = fragment.ownerDocument.createElement('div');
	box.append(fragment);
	return box.innerHTML;
}

/** Matches what an image may sit in within its line: a badge's link, a <picture>. */
const AROUND_IMAGE =
	'a, picture, span, b, strong, i, em, sub, sup, small, font';

/** Matches what starts a line of its own beside an image. */
const OWN_LINE =
	'p, div, h1, h2, h3, h4, h5, h6, ul, ol, dl, table, pre, blockquote, details, figure, section, hr';

/** Tells whether an image has words or other images beside it in its paragraph: badges, an icon in a sentence. */
function sharesLine(img: Element): boolean {
	for (let at = img; ; at = at.parentElement!) {
		for (const next of ['previousSibling', 'nextSibling'] as const)
			for (let beside = at[next]; beside; beside = beside[next]) {
				const el = beside.nodeType === 1 ? (beside as Element) : undefined;
				if (el?.matches(OWN_LINE)) break;
				if (beside.textContent?.trim() || el?.matches('img, :has(img)'))
					return true;
			}
		if (!at.parentElement?.matches(AROUND_IMAGE)) return false;
	}
}

/** Matches the blocks that take the direction of their text: each part of a document a reader reads on its own. */
const DIRECTED =
	'p, h1, h2, h3, h4, h5, h6, ul, ol, dl, blockquote, td, th, .au-callout';

/**
 * Gives each outermost block `dir="auto"`, so Arabic or Hebrew runs right to left with its list
 * markers, quote bars and callout stripes on the right (their logical properties): the page stays
 * left to right. Only the outermost: `dir="auto"` reads past text inside anything with a `dir` of
 * its own, so a list whose items had one would find no text and stay left to right. A callout runs
 * as its body does, its title too: a title in the reader's language ("Warning") doesn't decide it.
 * Code stays left to right, inside a right-to-left quote too. A `dir` the text gave itself stays.
 *
 * Run on the page, once the HTML is in `root`: the callouts are made after sanitizing, by finding
 * `<blockquote>` as written, which a `dir` in it would hide.
 */
export function directionByText(root: ParentNode) {
	for (const pre of root.querySelectorAll('pre:not([dir])'))
		pre.setAttribute('dir', 'ltr');
	for (const el of root.querySelectorAll(DIRECTED)) {
		if (el.closest('[dir]')) continue;
		if (el.classList.contains('au-callout')) calloutDirection(el);
		else el.setAttribute('dir', 'auto');
	}
}

/**
 * Sets a callout's direction from its body: its title set aside (`dir="auto"` reads past a child
 * with a `dir`), the direction found fixed on the callout, and the title then running with it.
 */
function calloutDirection(callout: Element) {
	const title = callout.querySelector(':scope > .au-callout-title');
	title?.setAttribute('dir', 'auto');
	callout.setAttribute('dir', 'auto');
	callout.setAttribute('dir', callout.matches(':dir(rtl)') ? 'rtl' : 'ltr');
	title?.removeAttribute('dir');
}

/** Marks an image from the web the reader hasn't let load, with its address; webImageAddresses finds it. */
const WEB_MARK = 'data-au-web';

const ENTITIES: Record<string, string> = {
	'&amp;': '&',
	'&quot;': '"',
	'&#39;': "'",
	'&lt;': '<',
	'&gt;': '>'
};

/**
 * Lists the addresses of the images from the web `html` (safeHtml's) holds and doesn't show, one per
 * image. Only a tag starts with `<` in HTML, so no text can count.
 */
export const webImageAddresses = (html: string) =>
	[...html.matchAll(/<(?:a|span) data-au-web="([^"]*)"/g)].map((m) =>
		m[1].replace(/&(?:amp|quot|#39|lt|gt);/g, (e) => ENTITIES[e])
	);

/** Reads an image's address as the page loads it: `//cdn.example.com/a.png` over https. */
export const webAddress = (src: string) =>
	src.startsWith('//') ? `https:${src}` : src;

type Address = 'inside' | 'web' | 'folder' | 'none';

/** Holds the addresses an image's `srcset` may hold to be read from the folder: the data's own and the folder's. */
const INSIDE_OR_FOLDER: ReadonlySet<Address> = new Set(['inside', 'folder']);

/** Tells where an image's address leads: into the data itself, the web, the data's folder, or nowhere it may. */
function addressOf(url: string): Address {
	const u = url.trim();
	if (!u) return 'none';
	if (/^data:/i.test(u)) return 'inside';
	if (ON_WEB.test(u)) return 'web';
	return /^[a-z][a-z0-9+.-]*:/i.test(u) ? 'none' : 'folder';
}

/** Lists the candidates in a `srcset` (`a.png 1x, b.png 2x`): each address and what follows it. */
export const srcsetCandidates = (srcset: string) =>
	srcset.split(/,\s+/).flatMap((c) => {
		const [url = '', ...descriptors] = c.trim().split(/\s+/);
		return url ? [{ url, descriptors }] : [];
	});

const srcsetUrls = (srcset: string) =>
	srcsetCandidates(srcset).map((c) => c.url);

function sourceAddress(
	source: HTMLSourceElement,
	webImages: (src: string) => boolean
) {
	const srcset = source.getAttribute('srcset') ?? '';
	const urls = srcsetUrls(srcset);
	if (urls.some((u) => addressOf(u) === 'web' && !webImages(u)))
		source.remove();
	else if (urls.some((u) => addressOf(u) === 'folder')) {
		source.setAttribute('data-au-local-srcset', srcset);
		source.removeAttribute('srcset');
	}
}

function imageAddress(
	img: HTMLImageElement,
	webImages: (src: string) => boolean
) {
	const src = img.getAttribute('src') ?? '';
	const srcset = img.getAttribute('srcset') ?? '';
	const at = addressOf(src);
	const kinds = new Set(srcsetUrls(srcset).map(addressOf));
	// Read from the folder as `src` is (Markdown.svelte), where every candidate is the folder's or the data's.
	if (
		at === 'folder'
		&& kinds.has('folder')
		&& [...kinds].every((k) => INSIDE_OR_FOLDER.has(k))
	)
		img.setAttribute('data-au-local-srcset', srcset);
	if ([...kinds].some((k) => k !== 'inside')) img.removeAttribute('srcset');
	if (at === 'none') img.removeAttribute('src');
	else if (at === 'folder') {
		img.setAttribute('data-au-local', src);
		img.removeAttribute('src');
		// A box to show what's there in its place, without touching the page's own nodes.
		const shown =
			img.parentElement?.tagName === 'PICTURE' ? img.parentElement : img;
		const box = img.ownerDocument.createElement('span');
		box.className = 'au-local-image';
		shown.replaceWith(box);
		box.append(shown);
	} else if (at === 'web' && webImages(src)) {
		img.referrerPolicy = 'no-referrer';
		img.loading = 'lazy';
	} else if (at === 'web') webImageText(img, src);
}

/**
 * Turns an image from the web, not loaded, into its alt text: a link to it, or plain text inside a link
 * of the text's own (a badge linking to its project), which a click then follows.
 */
function webImageText(img: HTMLImageElement, src: string) {
	const inLink = !!img.closest('a[href]');
	const el = img.ownerDocument.createElement(inLink ? 'span' : 'a');
	el.setAttribute(WEB_MARK, webAddress(src));
	if (!inLink) el.setAttribute('href', src);
	el.className = 'au-image-link';
	el.textContent = img.alt || src;
	const shown =
		img.parentElement?.tagName === 'PICTURE' ? img.parentElement : img;
	shown.replaceWith(el);
}
