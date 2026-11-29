// Defines <arbitrary-ui>: the viewer as a tag for someone else's page (docs/embedding.md). A host like the
// others, around mountViewer, in a shadow root: the page's styles don't reach the viewer, and the
// viewer's reset and theme don't reach the page.
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import {
	inLanguage,
	readAui,
	type AuiFile,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { isOneOf } from '@arbitrary-ui/core/infer/guards';
import { schemaOptionsOf } from '@arbitrary-ui/core/infer/schema';
import {
	brandUnder,
	siteAllowed,
	checkLicenseKey,
	licensedTo,
	type LicenseCheck
} from '@arbitrary-ui/core/license/key';
import type { TextRange } from '@arbitrary-ui/core/infer/locate';
import { mountViewer } from '@arbitrary-ui/viewer/mount.svelte.ts';
import {
	type LocalFile,
	type WebMedia
} from '@arbitrary-ui/viewer/render/context';
import { DOCUMENT_VIEWS } from '@arbitrary-ui/viewer/render/views';
import { builtInTheme } from '@arbitrary-ui/viewer/themes/index';
import {
	TEXT_SIZES,
	type Brand,
	type ViewerDoc
} from '@arbitrary-ui/viewer/types';
import css from './element.css?inline';
import { documentRules, PAGE_CLASS, scoped } from './styles';

export const TAG = 'arbitrary-ui';

/**
 * Holds the public key license keys are checked against; unset, the built-in one. Only specs set it,
 * through `checkKeysWith`: the built script exposes the tag, not this module.
 */
let publicKey: string | undefined;
export function checkKeysWith(key: string | undefined) {
	publicKey = key;
}

/** Tells the page what an Alt+click on a value means: where it sits in `text`, and its path. */
export interface ShowInSourceDetail {
	/** Marks a value the text doesn't have (a column the options add). */
	range?: TextRange;
	path: Path;
}

/** Holds one stylesheet for every tag on the page; the rules only the document honours go there once. */
let sheet: CSSStyleSheet | undefined;
function viewerSheet(): CSSStyleSheet {
	if (sheet) return sheet;
	sheet = new CSSStyleSheet();
	sheet.replaceSync(scoped(css));
	const page = new CSSStyleSheet();
	page.replaceSync(documentRules(sheet.cssRules).join('\n'));
	document.adoptedStyleSheets = [...document.adoptedStyleSheets, page];
	return sheet;
}

const oneOf = <T extends string>(v: string | null, allowed: readonly T[]) =>
	isOneOf(allowed, v) ? v : undefined;

/**
 * Remembers the reader's "Always" in the web media dialog for every tag on the page, until it reloads.
 * The tag keeps nothing in the page's storage: that is the page's, not ours.
 */
let webMediaAlways = false;
const tags = new Set<ArbitraryUiElement>();

export class ArbitraryUiElement extends HTMLElement {
	static observedAttributes = [
		'theme',
		'lang',
		'mode',
		'locale',
		'time-zone',
		'dates',
		'keys',
		'fonts',
		'text-size',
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
	#name: string | undefined;
	#auiFile: AuiFile = {};
	#css = '';
	#schema = '';
	#schemaFiles: Record<string, string> | undefined;
	#brand: Brand | false | undefined;
	#licenseKey = '';
	/** Holds the key last checked and what the check found; the brand waits while one runs. */
	#checked: { key: string; check: LicenseCheck | undefined } | undefined;
	/** Remembers the brand options last warned about, so each is said once. */
	#warned = '';
	/** Remembers that the console said the key is for other sites. */
	#warnedSite = false;
	#page: HTMLDivElement;
	#viewer: ReturnType<typeof mountViewer> | undefined;
	#queued = false;

	/**
	 * Reads a file by its path relative to the document, for data that names sounds and images
	 * beside it. Set it before the text: the viewer asks once, as it starts.
	 */
	localFile: LocalFile | undefined;

	constructor() {
		super();
		const root = this.attachShadow({ mode: 'open' });
		root.adoptedStyleSheets = [viewerSheet()];
		this.#page = document.createElement('div');
		this.#page.className = PAGE_CLASS;
		root.append(this.#page);
	}

	/** Holds the document's text: JSON, JSONC, YAML, CSV, NDJSON, a log; markdown with a `.md` `name`. */
	get text() {
		return this.#text;
	}

	set text(text: string) {
		this.#text = text;
		this.#value = undefined;
		this.#changed();
	}

	/** Holds data already read (an object from `fetch().json()`): shown as it is, no text parsed. */
	get value() {
		return this.#value;
	}

	set value(value: unknown) {
		this.#value = value;
		this.#text = '';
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
			typeof options === 'string' ? options : JSON.stringify(options)
		);
		for (const e of read.errors) console.warn(`<${TAG}> options: ${e}`);
		this.#auiFile = read.file;
		this.#changed();
	}

	/** Holds CSS for the view, as a data file's own `.css` (nested under `.au-root`). */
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
			typeof schema === 'string' ? schema : (JSON.stringify(schema) ?? '');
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

	connectedCallback() {
		tags.add(this);
		this.#changed();
	}

	disconnectedCallback() {
		// Moved, not removed, when it is back before the microtask: the view keeps its state.
		queueMicrotask(() => {
			if (this.isConnected) return;
			tags.delete(this);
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
		if (!this.#text && this.#value === undefined) return;
		const key = this.licenseKey.trim();
		if (this.#checked?.key !== key) {
			const checking = { key, check: undefined };
			this.#checked = checking;
			if (key)
				inBackground(
					checkLicenseKey(key, { publicKey }).then((check) => {
						if (this.#checked !== checking) return;
						this.#checked = { key, check };
						this.#changed();
					})
				);
			else this.#checked = { key, check: undefined };
		}
		const doc = this.#doc();
		if (this.#viewer) return this.#viewer.update(doc);
		this.#viewer = mountViewer(this.#page, doc, {
			showInSource: (range, path) =>
				this.dispatchEvent(
					new CustomEvent<ShowInSourceDetail>('show-in-source', {
						detail: { range, path },
						bubbles: true,
						composed: true
					})
				),
			...(this.localFile && {
				localFile: (path: string) =>
					this.localFile?.(path) ?? Promise.resolve(undefined)
			})
		});
	}

	/**
	 * Applies the license to the brand options: without a valid key they change nothing, and the
	 * console says so once. While a key is being checked, the product's own line shows.
	 */
	#brandShown() {
		const checking = !!this.#checked?.key && !this.#checked.check;
		const found = this.#checked?.check;
		// A key bound to other sites counts as none here: a copy taken from a licensee's page.
		const offSite = !!found?.valid && !siteAllowed(found.license, location);
		const check = offSite ? undefined : found;
		if (offSite && found?.valid && !this.#warnedSite) {
			this.#warnedSite = true;
			console.warn(
				`<arbitrary-ui>: this license key is for ${found.license.sites?.join(', ')}, not ${location.hostname}. It counts as no key here.`
			);
		}
		const { brand, ignored } = brandUnder(this.brand, check);
		const asked = JSON.stringify(this.brand ?? null);
		if (ignored && !checking && this.#warned !== asked) {
			this.#warned = asked;
			console.warn(
				'<arbitrary-ui>: brand, brand-link and no-brand need a valid license key (license-key), and this license allows only part of them. The line stays the product’s own. See https://ui.arbitrary.one/business'
			);
		}
		return { brand: checking ? undefined : brand, licensee: licensedTo(check) };
	}

	#doc(): ViewerDoc {
		const attr = (name: string) => this.getAttribute(name) ?? undefined;
		const language =
			this.lang || document.documentElement.lang || navigator.language;
		const missing = attr('missing')?.split(/\s+/).filter(Boolean);
		const view = oneOf(this.getAttribute('view'), DOCUMENT_VIEWS);
		return {
			text: this.#text,
			value: this.#value,
			name: this.#name,
			auiOptions: inLanguage(this.#auiFile, language),
			...(this.#schema && {
				schema: this.#schema,
				schemaFiles: this.#schemaFiles,
				schemaOptions: schemaOptionsOf(this.#schema, this.#schemaFiles)
			}),
			format: {
				locale: attr('locale'),
				timeZone: attr('time-zone'),
				dates: oneOf(this.getAttribute('dates'), ['absolute', 'relative']),
				keys: oneOf(this.getAttribute('keys'), ['labels', 'names'])
			},
			...(missing && { missing }),
			theme: scoped(builtInTheme(attr('theme') ?? '')?.css ?? ''),
			css: scoped(this.#css),
			language,
			mode: oneOf(this.getAttribute('mode'), ['light', 'dark']),
			fonts: oneOf(this.getAttribute('fonts'), ['app', 'system']),
			textSize: oneOf(this.getAttribute('text-size'), TEXT_SIZES),
			webMedia: this.#webMedia(),
			...(view && { view }),
			...this.#brandShown()
		};
	}

	/**
	 * Gives the web media choice: `web-media="on"` loads without asking; unset, the reader is asked,
	 * and "Always" holds for every tag until the page reloads.
	 */
	#webMedia(): WebMedia {
		if (this.getAttribute('web-media') === 'on')
			return { on: true, turnOn() {} };
		return {
			on: webMediaAlways,
			turnOn() {
				webMediaAlways = true;
				for (const tag of tags) tag.#changed();
			}
		};
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'arbitrary-ui': ArbitraryUiElement;
	}
}
