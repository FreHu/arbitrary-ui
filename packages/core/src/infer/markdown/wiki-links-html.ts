// Turns the links note apps write between notes (wiki-links.ts) into what markdown would write for
// them: `[[Shelf plan#Zone C|the plan]]` is a link to `Shelf plan.md#zone-c`, `![[floor.png|300]]` a
// picture 300 px wide. The viewer's links and pictures by a path then take them from there. A
// note's name is a path from the note's folder: note apps also find a name anywhere in the vault,
// which nothing here can look through.
import type { CompileContext, HtmlExtension } from 'micromark-util-types';
import { escapeHtml } from '../values/escape-html';
import { readerKindOf } from '../file-names';
import { headingAnchor } from './heading-anchors';

/** Matches the files a note app shows in place by their name: pictures, sound, video, PDF. */
const MEDIA_FILE =
	/\.(?:png|jpe?g|gif|webp|avif|svg|bmp|ico|mp3|wav|ogg|m4a|flac|webm|mp4|mov|pdf)$/i;
/** Matches a picture's name. */
const PICTURE_FILE = /\.(?:png|jpe?g|gif|webp|avif|svg|bmp|ico)$/i;

/** Holds what a link between notes names: a file (none for this note), and a heading in it. */
export interface WikiTarget {
	/** Holds the file's path as written, `.md` added to a note's name: `Shelf plan.md`. */
	file?: string;
	/** Holds the heading as written: `Zone C`. */
	heading?: string;
}

/**
 * Reads a link's target: `Shelf plan#Zone C` is the note `Shelf plan.md` at its heading "Zone C", `#Zone C`
 * a heading in this note. A block (`#^id`) is the note alone; a name without an extension the viewer
 * reads, or a media file's, is a note's.
 */
export function wikiTarget(target: string): WikiTarget {
	const hash = target.indexOf('#');
	const name = (hash < 0 ? target : target.slice(0, hash)).trim();
	const fragment = hash < 0 ? undefined : target.slice(hash + 1).trim();
	const heading = fragment && !fragment.startsWith('^') ? fragment : undefined;
	if (!name) return { heading };
	const file =
		readerKindOf(name) || MEDIA_FILE.test(name) ? name : `${name}.md`;
	return { file, heading };
}

/** Writes a target's address, each part of its path encoded, its heading as the heading's anchor. */
export function wikiHref({ file, heading }: WikiTarget): string {
	const path = file?.split('/').map(encodeURIComponent).join('/') ?? '';
	return heading ? `${path}#${headingAnchor(heading)}` : path;
}

/** Writes what a link shows without a text of its own: the name as written, its heading after `›`. */
export function wikiShown(target: string): string {
	const [name, ...rest] = target.split('#');
	const heading = rest.join('#').trim();
	const shown = heading.startsWith('^') ? '' : heading;
	if (!name.trim()) return shown;
	return shown ? `${name.trim()} › ${shown}` : name.trim();
}

/** Reads a picture's size after `|`: `300` (its width) or `300x200`; undefined for any other text. */
export function wikiSize(
	alias: string | undefined
): { width: number; height?: number } | undefined {
	const m = alias && /^\s*(\d+)(?:\s*x\s*(\d+))?\s*$/.exec(alias);
	if (!m) return undefined;
	return { width: Number(m[1]), height: m[2] ? Number(m[2]) : undefined };
}

/** Tells whether a target is a picture, which `![[…]]` shows as itself. */
export const isWikiPicture = (t: WikiTarget) =>
	!!t.file && PICTURE_FILE.test(t.file);

/** Turns links between notes into links, and `![[picture]]` into the picture; other files shown in place stay links. */
const CONTENTS = /^\s*(?:_toc_|_tosp_|toc)\s*$/i;

/**
 * Tells whether a `[[…]]` holds a table of contents other tools write (Azure DevOps' `[[_TOC_]]` and
 * `[[_TOSP_]]`, VitePress' `[[toc]]`), which names no note. It reads as one piece, so its underscores
 * don't make the word italic, and shows as written.
 */
export const isContentsMarker = (target: string) => CONTENTS.test(target);

export function wikiLinksHtml(): HtmlExtension {
	let target = '';
	let alias: string | undefined;
	function start(this: CompileContext): undefined {
		target = '';
		alias = undefined;
	}
	function link(this: CompileContext): undefined {
		if (isContentsMarker(target)) {
			this.raw(escapeHtml(`[[${target}]]`));
			return;
		}
		const href = escapeHtml(wikiHref(wikiTarget(target)));
		const text = escapeHtml(alias?.trim() || wikiShown(target));
		this.tag(`<a href="${href}">${text}</a>`);
	}
	return {
		enter: { wikiLink: start, wikiEmbed: start },
		exit: {
			wikiLinkTarget(token) {
				target = this.sliceSerialize(token);
			},
			wikiLinkAlias(token) {
				alias = this.sliceSerialize(token);
			},
			wikiLink: link,
			wikiEmbed() {
				const at = wikiTarget(target);
				if (!isWikiPicture(at)) return link.call(this);
				const size = wikiSize(alias);
				const alt = escapeHtml(
					size ? wikiShown(target) : alias?.trim() || wikiShown(target)
				);
				const dims = size
					? ` width="${size.width}"${size.height ? ` height="${size.height}"` : ''}`
					: '';
				this.tag(
					`<img src="${escapeHtml(wikiHref(at))}" alt="${alt}"${dims} />`
				);
			}
		}
	};
}
