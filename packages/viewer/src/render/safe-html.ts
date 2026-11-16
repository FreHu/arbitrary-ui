// The HTML a markdown text may hold, as GitHub lets a README hold it: the tags for text and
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

/** Classes the markdown's own HTML carries; a class of the text's could restyle the page. */
const OWN_CLASSES = new Set([
	'au-callout',
	'au-callout-title',
	'data-footnote-backref',
	'footnotes',
	'sr-only'
]);

/** An address on another site: `https://…`, `http://…`, `//…`. */
const ON_WEB = /^(?:https?:)?\/\//i;

/** The ids the call under way keeps: its own prefix's, so the text can't take the page's. */
let ownIds = '';
let purifier: ReturnType<typeof DOMPurify> | undefined;

/** Made on first use: without a window (Node, a build step) DOMPurify can't be. */
function purify() {
	if (purifier) return purifier;
	purifier = DOMPurify(window);
	purifier.addHook('uponSanitizeAttribute', (_node, data) => {
		if (data.attrName === 'class') {
			// `language-sql` names a code block's language, for its colours.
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
 * `html` with only what is safe in the page. An image on the web stays a link to it unless the
 * reader chose to load them (`webImages`): an <img> loads the moment it's on the page, telling its
 * site who opened the file. The only inputs are task lists' checkboxes, which can't be changed.
 */
export function safeHtml(
	html: string,
	{ idPrefix, webImages }: { idPrefix: string; webImages: boolean }
): string {
	ownIds = idPrefix;
	const fragment = purify().sanitize(html, {
		ALLOWED_TAGS: TAGS,
		ALLOWED_ATTR: ATTRS,
		ALLOW_DATA_ATTR: false,
		RETURN_DOM_FRAGMENT: true
	});
	for (const input of fragment.querySelectorAll('input'))
		if (input.type === 'checkbox') input.disabled = true;
		else input.remove();
	for (const img of fragment.querySelectorAll('img')) webImage(img, webImages);
	for (const source of fragment.querySelectorAll('source'))
		if (!webImages && ON_WEB.test(source.srcset)) source.remove();
	const box = document.createElement('div');
	box.append(fragment);
	return box.innerHTML;
}

function webImage(img: HTMLImageElement, webImages: boolean) {
	const src = img.getAttribute('src') ?? '';
	if (webImages) {
		img.referrerPolicy = 'no-referrer';
		img.loading = 'lazy';
		return;
	}
	if (ON_WEB.test(img.getAttribute('srcset') ?? ''))
		img.removeAttribute('srcset');
	if (!ON_WEB.test(src)) return;
	const a = document.createElement('a');
	a.href = src;
	a.className = 'au-image-link';
	a.textContent = img.alt || src;
	img.replaceWith(a);
}
