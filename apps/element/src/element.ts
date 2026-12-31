// Defines <arbitrary-ui>: the viewer as a tag for someone else's page (docs/embedding.md). A host like the
// others, around mountViewer, in a shadow root: the page's styles don't reach the viewer, and the
// viewer's reset and theme don't reach the page.
import { languageReady, loadLanguage } from '@arbitrary-ui/core/i18n/index';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import {
	mergeAui,
	readAui,
	type AuiFile,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { isOneOf } from '@arbitrary-ui/core/infer/guards';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { folderPath, urlPath } from '@arbitrary-ui/core/input/folder-path';
import type { InputFile } from '@arbitrary-ui/core/input/combine';
import {
	openTogether,
	type Together
} from '@arbitrary-ui/core/input/open-together';
import {
	auiFilesUsed,
	documentOptions,
	ownKeys,
	type UnusedMask,
	unusedSchemaNotes
} from '@arbitrary-ui/core/input/sidecar-options';
import { inFile, type ShowInSourceDetail } from './show-in-source';
import type { BrandWarning } from '@arbitrary-ui/viewer/brand-license';
import { mountViewer } from '@arbitrary-ui/viewer/mount.svelte.ts';
import {
	type LocalFile,
	type WebMedia
} from '@arbitrary-ui/viewer/render/context';
import { DOCUMENT_VIEWS } from '@arbitrary-ui/viewer/render/views';
import {
	badgesOf,
	builtInName,
	builtInTheme,
	builtInThemes,
	type Badge
} from '@arbitrary-ui/viewer/themes/index';
import {
	PAGE_WIDTHS,
	TEXT_SIZES,
	type Brand,
	type ViewerDoc
} from '@arbitrary-ui/viewer/types';
import css from './element.css?inline';
import { PAGE_CLASS, scoped, sheetOf } from './styles';
import { EVERY_SITE, readSite } from '@arbitrary-ui/core/infer/web-sites';

export const TAG = 'arbitrary-ui';

export type { ShowInSourceDetail };
// Lets specs check keys against their own public key: the built script exposes the tag, not this module.
export { checkKeysWith } from '@arbitrary-ui/viewer/brand-license';

/** Writes why the license key let the brand attributes through only in part, in the tag's words. */
function tagWarning(w: BrandWarning): string {
	return w.kind === 'offSite'
		? `<arbitrary-ui>: this license key is for ${w.sites.join(', ')}, not ${w.host}. It counts as no key here.`
		: '<arbitrary-ui>: brand, brand-link and no-brand need a valid license key (license-key), and this license allows only part of them. The line stays the product’s own. See https://ui.arbitrary.one/business';
}

/** Writes that a mask hides nothing, for the page's developer. */
function unusedMaskWarning({ name, suggestion, file, of }: UnusedMask): string {
	const where = file === undefined ? 'options' : file;
	const hint = suggestion === undefined ? '' : ` Did you mean "${suggestion}"?`;
	return `<${TAG}> ${where}: the mask on "${name}" hides nothing: nothing in ${of ?? 'the document'} has that name or place.${hint}`;
}

/** Describes a built-in theme, as `ArbitraryUiElement.themes` lists them. */
export interface TagTheme {
	name: string;
	label: string;
	description?: string;
	/** Lists the standards it meets, held by the app's tests: `aa-contrast`, `color-vision`. */
	meets: Badge[];
}

/** Lists the tag's properties, which a page may set before the tag is defined (see #takeOverProperties). */
const PROPERTIES = [
	'localFile',
	'name',
	'options',
	'css',
	'schema',
	'schemaFiles',
	'brand',
	'licenseKey',
	'files',
	'value',
	'text'
] as const;

function viewerSheet(): CSSStyleSheet {
	return sheetOf(css);
}

const oneOf = <T extends string>(v: string | null, allowed: readonly T[]) =>
	isOneOf(allowed, v) ? v : undefined;

/**
 * Gives a path the document names as one from its folder, without `..` or a leading `/`; undefined where it leads
 * out of the folder. A page that fetches it would decode it first, so `%2e%2e` counts as `..`.
 */
function pathInFolder(path: string): string | undefined {
	const decoded = urlPath(path);
	return decoded !== undefined && folderPath('', decoded) === undefined
		? undefined
		: folderPath('', path);
}

export class ArbitraryUiElement extends HTMLElement {
	/**
	 * Lists the built-in themes, for a page's own picker: `name` is what the `theme` attribute takes,
	 * `label` and `description` what the app's picker says of it.
	 */
	static get themes(): TagTheme[] {
		return builtInThemes.map((t) => ({
			name: builtInName(t) ?? t.id,
			label: t.name,
			description: t.description,
			meets: badgesOf(t)
		}));
	}

	static observedAttributes = [
		'theme',
		'lang',
		'dark',
		'light',
		'locale',
		'time-zone',
		'dates',
		'keys',
		'fonts',
		'text-size',
		'page-width',
		'view',
		'missing',
		'web-media',
		'brand',
		'brand-link',
		'no-brand',
		'license-key'
	];

	#text = '';
	#value: unknown;
	/** Holds the files set, and the document and options they make together. */
	#files: { input: readonly InputFile[]; together: Together } | undefined;
	#name: string | undefined;
	/** Counts the data set as `value` or `files`: each is new data, in the same document while `name` stays (ViewerDoc.document). */
	#opens = 0;
	#auiFile: AuiFile = {};
	#css = '';
	#schema = '';
	#schemaFiles: Record<string, string> | undefined;
	#brand: Brand | false | undefined;
	#licenseKey = '';
	#page: HTMLDivElement;
	#viewer: ReturnType<typeof mountViewer> | undefined;
	#queued = false;
	/** Remembers the language the first render waited for, so a failed load doesn't wait again. */
	#waitedFor: string | undefined;

	#localFile: LocalFile | undefined;

	/**
	 * Reads a file by its path from the document's folder, for data that names sounds and images
	 * beside it: one that leads out of the folder is never asked for. Set it before the text: the viewer asks once, as it starts.
	 */
	get localFile(): LocalFile | undefined {
		return this.#localFile;
	}

	set localFile(read: LocalFile | undefined) {
		this.#localFile = read;
	}

	constructor() {
		super();
		const root = this.attachShadow({ mode: 'open' });
		root.adoptedStyleSheets = [viewerSheet()];
		this.#page = document.createElement('div');
		this.#page.className = PAGE_CLASS;
		root.append(this.#page);
		this.#takeOverProperties();
	}

	/**
	 * Takes over the properties a page set before the tag was defined, as a module script that runs
	 * after the page's own scripts: each sits on the element as a plain property, hiding the tag's
	 * own. Set again, it goes through the tag.
	 */
	#takeOverProperties() {
		for (const key of PROPERTIES) {
			if (!Object.hasOwn(this, key)) continue;
			const value: unknown = Reflect.get(this, key);
			Reflect.deleteProperty(this, key);
			Reflect.set(this, key, value);
		}
	}

	/** Holds the document's text: JSON, JSONC, YAML, XML, CSV, TSV, NDJSON, a log, TOML with a table; any TOML or markdown with a `.toml` or `.md` `name`. */
	get text() {
		return this.#text;
	}

	set text(text: string) {
		this.#text = text;
		this.#value = undefined;
		this.#files = undefined;
		this.#changed();
	}

	/** Holds data already read (an object from `fetch().json()`): shown as it is, no text parsed. */
	get value() {
		return this.#value;
	}

	set value(value: unknown) {
		this.#value = value;
		this.#opens++;
		this.#text = '';
		this.#files = undefined;
		this.#changed();
	}

	/**
	 * Holds files to show together, `{ name, text }` each, as the app shows files opened together:
	 * several data files compared side by side by what tells their names apart (`en.json`, `cs.json`),
	 * an aui file among them for the comparison's options, a file's own (`en.aui.json`) for its part.
	 * The `options` property applies over them. Setting it clears `text` and `value`.
	 */
	get files(): readonly InputFile[] | undefined {
		return this.#files?.input;
	}

	set files(files: readonly InputFile[] | undefined) {
		this.#text = '';
		this.#value = undefined;
		this.#files = undefined;
		this.#opens++;
		if (files?.length) {
			const together = openTogether(files);
			for (const p of [...together.skipped, ...together.problems])
				console.warn(`<${TAG}> files: ${p.name}: ${p.error}`);
			this.#files = { input: files, together };
		}
		this.#changed();
	}

	/** Names the document's file: `notes.md` reads as markdown. */
	get name() {
		return this.#name;
	}

	set name(name: string | undefined) {
		this.#name = name;
		this.#changed();
	}

	/**
	 * Holds options, as written in an aui file: an object, or its JSON text. Labels and values may be
	 * worded per language (`{ "en": "Amount", "cs": "Částka" }`): the tag's language picks one.
	 */
	get options(): AuiFile {
		return this.#auiFile;
	}

	set options(options: AuiFile | string) {
		const read = readAui(
			typeof options === 'string' ? options : stringify(options)
		);
		for (const e of [...read.errors, ...unusedSchemaNotes(read.schemas)])
			console.warn(`<${TAG}> options: ${e}`);
		this.#auiFile = read.file;
		this.#changed();
	}

	/** Holds CSS for the view, as a data file's own `.css` (nested under this view's root). */
	get css() {
		return this.#css;
	}

	set css(css: string) {
		this.#css = css;
		this.#changed();
	}

	/**
	 * Holds the data's JSON Schema, as an object or its JSON text: values that break it are flagged,
	 * and its titles, descriptions and formats show as an aui file's would.
	 */
	get schema(): string {
		return this.#schema;
	}

	set schema(schema: object | string | undefined) {
		this.#schema =
			typeof schema === 'object' ? stringify(schema) : (schema ?? '');
		this.#changed();
	}

	/** Holds the files the schema's `$ref`s reach, as their JSON text by path from the schema (`defs/money.json`). */
	get schemaFiles(): Record<string, string> | undefined {
		return this.#schemaFiles;
	}

	set schemaFiles(files: Record<string, string> | undefined) {
		this.#schemaFiles = files;
		this.#changed();
	}

	/**
	 * Sets the line under the document: `{ text, link }`, `false` for none; unset, the product's name.
	 * The `brand`, `brand-link` and `no-brand` attributes win over it.
	 */
	get brand(): Brand | false | undefined {
		if (this.hasAttribute('no-brand')) return false;
		const text = this.getAttribute('brand');
		if (text !== null)
			return { text, link: this.getAttribute('brand-link') ?? undefined };
		return this.#brand;
	}

	set brand(brand: Brand | false | undefined) {
		this.#brand = brand;
		this.#changed();
	}

	/**
	 * Sets the license key the brand options need: with a valid one, `brand` and `no-brand` take
	 * effect as the license allows, and the line credits the licensee. Checked on the page, offline.
	 * The `license-key` attribute wins over it.
	 */
	get licenseKey(): string {
		return this.getAttribute('license-key') ?? this.#licenseKey;
	}

	set licenseKey(key: string) {
		this.#licenseKey = key;
		this.#changed();
	}

	/**
	 * Brings the value at `path` into view, as `show-in-source` names one: a path in the value of
	 * `text` or `value`, or with `files`, a path in the file named `file`. A page's own editor calls it
	 * to follow its cursor (see revealAt for a place in `text`).
	 */
	reveal(path: Path, file?: string) {
		const files = this.#files;
		this.#whenShown((v) =>
			v.reveal(files ? files.together.documentPath(file, path) : path)
		);
	}

	/** Brings the value at a place in `text` into view, an offset from its start: a page's editor's cursor. */
	revealAt(offset: number) {
		this.#whenShown((v) => v.revealAt(offset));
	}

	/** Holds the warnings of masks said, each once however often the text changes. */
	readonly #maskWarnings = new Set<string>();

	#warnOfMasks(masks: readonly UnusedMask[]) {
		for (const warning of masks.map(unusedMaskWarning)) {
			if (this.#maskWarnings.has(warning)) continue;
			this.#maskWarnings.add(warning);
			console.warn(warning);
		}
	}

	/** Holds what was asked of the view before it showed: it shows a microtask after the document is set. */
	#asked: ((viewer: ReturnType<typeof mountViewer>) => void)[] = [];

	/** Does `ask` on the view now, or once it shows. */
	#whenShown(ask: (viewer: ReturnType<typeof mountViewer>) => void) {
		if (this.#viewer) ask(this.#viewer);
		else this.#asked.push(ask);
	}

	connectedCallback() {
		this.#changed();
	}

	disconnectedCallback() {
		// Moved, not removed, when it is back before the microtask: the view keeps its state.
		queueMicrotask(() => {
			if (this.isConnected) return;
			const gone = this.#viewer?.destroy();
			if (gone) inBackground(gone);
			this.#viewer = undefined;
		});
	}

	attributeChangedCallback() {
		this.#changed();
	}

	/** Several properties set in one go make one update. */
	#changed() {
		if (this.#queued) return;
		this.#queued = true;
		queueMicrotask(() => {
			this.#queued = false;
			this.#render();
		});
	}

	#render() {
		if (!this.isConnected) return;
		if (!this.#text && this.#value === undefined && !this.#files) return;
		const doc = this.#doc();
		// The first render waits for the page's language once, so the tag doesn't show English first.
		const { language } = doc;
		if (
			!this.#viewer
			&& !languageReady(language)
			&& this.#waitedFor !== language
		) {
			this.#waitedFor = language;
			inBackground(loadLanguage(language).finally(() => this.#changed()));
			return;
		}
		if (this.#viewer) return this.#viewer.update(doc);
		this.#viewer = mountViewer(this.#page, doc, {
			brandWarning: (w) => console.warn(tagWarning(w)),
			maskWarning: (masks) => this.#warnOfMasks(masks),
			showInSource: (range, path) =>
				this.dispatchEvent(
					new CustomEvent<ShowInSourceDetail>('show-in-source', {
						detail: (this.#files && inFile(path, this.#files.together)) ?? {
							range,
							path
						},
						bubbles: true,
						composed: true
					})
				),
			...(this.localFile && {
				localFile: (path: string) => {
					const at = pathInFolder(path);
					const blob = at === undefined ? undefined : this.localFile?.(at);
					return blob ?? Promise.resolve(undefined);
				}
			})
		});
		for (const ask of this.#asked.splice(0)) ask(this.#viewer);
	}

	#doc(): ViewerDoc {
		const attr = (name: string) => this.getAttribute(name) ?? undefined;
		const language =
			this.lang || document.documentElement.lang || navigator.language;
		const missing = attr('missing')?.split(/\s+/).filter(Boolean);
		const view = oneOf(this.getAttribute('view'), DOCUMENT_VIEWS);
		// The `options` property lays over the files' own, as `--options` does on the command line.
		const layers = this.#files?.together.layers;
		const options = documentOptions({
			...layers,
			// A `files` entry matches the document by the name it was given.
			...(!layers && this.#name ? { names: { data: this.#name } } : {}),
			aui: layers
				? { ...layers.aui, file: mergeAui([layers.aui.file, this.#auiFile]) }
				: { file: this.#auiFile },
			schema: this.#schema,
			schemaFiles: this.#schemaFiles,
			language
		});
		return {
			text: this.#files?.together.text ?? this.#text,
			value: this.#value,
			name: this.#files ? this.#files.together.name : this.#name,
			tokens: this.#files?.together.tokens,
			document: `${this.#opens} ${this.#name ?? ''}`,
			auiOptions: options.auiOptions,
			auiFiles: auiFilesUsed(options.sources),
			ownKeys: ownKeys(options.sources),
			ownOptions: options.ownOptions,
			schemaOptions: options.schemaOptions,
			...(this.#schema && {
				schema: this.#schema,
				schemaFiles: this.#schemaFiles
			}),
			format: {
				locale: attr('locale'),
				timeZone: attr('time-zone'),
				dates: oneOf(this.getAttribute('dates'), ['absolute', 'relative']),
				keys: oneOf(this.getAttribute('keys'), ['labels', 'names'])
			},
			...(missing && { missing }),
			theme: scoped(builtInTheme(attr('theme') ?? '')?.css ?? ''),
			css: '',
			hostCss: scoped(this.#css),
			language,
			colorScheme: (['dark', 'light'] as const).find((s) =>
				this.hasAttribute(s)
			),
			fonts: oneOf(this.getAttribute('fonts'), ['app', 'system']),
			textSize: oneOf(this.getAttribute('text-size'), TEXT_SIZES),
			pageWidth: oneOf(this.getAttribute('page-width'), PAGE_WIDTHS),
			webMedia: this.#webMedia(),
			...(view && { view }),
			brand: this.brand,
			licenseKey: this.licenseKey
		};
	}

	/**
	 * Gives the web media choice: the sites `web-media` lists (`cdn.example.com *.example.org`) load
	 * without asking, `on` or `*` every site; the reader is asked about the rest each time.
	 */
	#webMedia(): WebMedia {
		const written = (this.getAttribute('web-media') ?? '').trim();
		return {
			sites:
				written === 'on'
					? [EVERY_SITE]
					: written.split(/\s+/).filter((e) => readSite(e))
		};
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'arbitrary-ui': ArbitraryUiElement;
	}
}
