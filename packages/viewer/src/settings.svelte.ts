// Holds the reader's display settings, for any host that offers them (the web app, the browser
// extension's panels): what they are, where they are kept, and what the viewer takes from them.
// DisplaySettingsFields.svelte sets them: in a popup (DisplaySettingsMenu.svelte) or on a host's settings page.
import { MISSING_WORDS } from '@arbitrary-ui/core/infer/missing-words';
import { setSampleSize } from '@arbitrary-ui/core/infer/sample.svelte';
import { load, oneOf, save } from '@arbitrary-ui/core/input/storage';
import { stringify } from '@arbitrary-ui/core/infer/json';
import {
	allowsEverySite,
	EVERY_SITE,
	readWebSites
} from '@arbitrary-ui/core/infer/web-sites';
import {
	lightWhilePrinting,
	useFonts,
	usePageWidth,
	useTextSize
} from './colorScheme';
import {
	PAGERS,
	type Pager,
	type Paging,
	type WebMedia
} from './render/context';
import { builtInThemes, type Theme } from './themes/index';
import { pageVariables } from './themes/page-variables';
import { Picks } from './render/picks.svelte';
import { cssForPage } from './render/web-css';
import {
	PAGE_WIDTHS,
	TEXT_SIZES,
	type Fonts,
	type PageWidth,
	type TextSize
} from './types';

/** Returns the browser's language and time zone, the format a host shows until the reader picks. */
export const browserFormat = () => ({
	locale: navigator.language,
	timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
});

/** Lists the reader's light or dark choices: `system` follows the device. */
export const COLOR_SCHEME_CHOICES = ['system', 'light', 'dark'] as const;
export type ColorSchemeChoice = (typeof COLOR_SCHEME_CHOICES)[number];

/**
 * Names where the light or dark choice is kept. The web app's static/color-scheme.js reads it before the
 * first paint, outside the build: color-scheme-script.svelte.spec.ts holds the two together.
 */
export const COLOR_SCHEME_KEY = 'arbitrary-ui:color-scheme';

/** Names the theme the preview starts in. */
export const DEFAULT_THEME = 'builtin:slate';

/**
 * Holds their keys in the store: the page's own storage, so each host (and each origin) has its own,
 * or one the host keeps (SettingsStore).
 */
const STORE = {
	colorScheme: COLOR_SCHEME_KEY,
	theme: 'arbitrary-ui:theme',
	fonts: 'arbitrary-ui:fonts',
	exportSystemFonts: 'arbitrary-ui:export-system-fonts',
	textSize: 'arbitrary-ui:text-size',
	pageWidth: 'arbitrary-ui:page-width',
	pickedLanguage: 'arbitrary-ui:language',
	pickedLocale: 'arbitrary-ui:locale',
	timeZone: 'arbitrary-ui:tz',
	dates: 'arbitrary-ui:dates',
	keys: 'arbitrary-ui:keys',
	webMedia: 'arbitrary-ui:web-media',
	savesView: 'arbitrary-ui:saves-view',
	pageSize: 'arbitrary-ui:page-size',
	pager: 'arbitrary-ui:pager',
	sampleSize: 'arbitrary-ui:sample-size',
	missing: 'arbitrary-ui:missing'
};

/**
 * Lists the rows per page the reader can start tables with; `auto` leaves each table its own. None past
 * the `pageSize` option's 100 (PAGE_SIZES): a size stored before falls back to `auto`.
 */
export const PAGE_SIZE_CHOICES = ['auto', '10', '25', '50', '100'] as const;
export type PageSizeChoice = (typeof PAGE_SIZE_CHOICES)[number];

/** Lists how many items a guess about a table may read (see sampleSize); past it, no value distribution. */
export const SAMPLE_SIZE_CHOICES = ['1000', '5000', '20000', '100000'] as const;
export type SampleSizeChoice = (typeof SAMPLE_SIZE_CHOICES)[number];

/** Names the settings a host may keep in a place of its own and leave out of the menu (VS Code). */
export type HostSetting =
	| 'colorScheme'
	| 'theme'
	| 'fonts'
	| 'language'
	| 'webMedia';

/** Describes where a host keeps the settings: the page's own storage, or the host's (a VS Code webview's). */
export interface SettingsStore {
	load(key: string): string | null;
	save(key: string, value: string): void;
}

/** Keeps in the page's own storage: for a host whose page is its own. */
export const pageStorage: SettingsStore = { load, save };

export class DisplaySettings {
	/** Holds light, dark, or following the device. */
	colorScheme = $state<ColorSchemeChoice>('system');

	/** Holds the preview's theme, by id (`builtin:paper`). */
	theme = $state(DEFAULT_THEME);
	/** Holds the themes the host has beyond the built-in ones, a group each (an opened folder's own). */
	ownThemes = $state.raw<{ label: string; themes: Theme[] }[]>([]);
	/** Lists every theme the reader can pick, the built-in ones first. */
	readonly themes: Theme[] = $derived([
		...builtInThemes,
		...this.ownThemes.flatMap((g) => g.themes)
	]);

	/** Holds the picked theme's CSS, for the preview; empty for Slate, which the base styles draw. */
	readonly themeCss = $derived(
		this.themes.find((t) => t.id === this.theme)?.css ?? ''
	);

	fonts = $state<Fonts>('app');
	/** Exported pages use the fonts of whoever opens them, whatever the app itself is drawn in. */
	exportSystemFonts = $state(true);
	/** Holds the fonts an exported page is drawn in. */
	readonly exportFonts: Fonts = $derived(
		this.exportSystemFonts ? 'system' : this.fonts
	);
	textSize = $state<TextSize>('default');
	pageWidth = $state<PageWidth>('column');
	/** Holds the reader's language; empty follows the browser's. */
	pickedLanguage = $state('');
	/** Holds the locale numbers and dates are formatted in; empty follows the language. */
	pickedLocale = $state('');
	/** Holds the time zone; empty for local time. */
	timeZone = $state('');
	dates = $state<'absolute' | 'relative'>('absolute');

	/** Chooses headings as readable labels, or as the property names in the data. */
	keys = $state<'labels' | 'names'>('labels');
	/**
	 * Lists the sites media loads from without asking (WebSites), `*` for every site: empty until the
	 * reader allows one.
	 */
	webMediaSites = $state<string[]>([]);
	/** Media loads from every site without asking: the settings' checkbox. */
	get webMediaOn() {
		return allowsEverySite(this.webMediaSites);
	}
	set webMediaOn(on: boolean) {
		const rest = this.webMediaSites.filter((s) => s !== EVERY_SITE);
		this.webMediaSites = on ? [EVERY_SITE, ...rest] : rest;
	}
	/** What the reader changes in a table goes into its aui file at once, without Save view. */
	savesView = $state(false);

	/** Holds the rows per page a table starts with when its options don't say. */
	pageSize = $state<PageSizeChoice>('auto');

	/** Holds where a table puts its page buttons and the rows-per-page pick; `none` for no pages. */
	pager = $state<Pager>('bottom');

	/** Holds how many items a guess about a table reads, and the most a table may have to show its value distribution. */
	sampleSize = $state<SampleSizeChoice>('5000');

	/**
	 * Holds the words that mean a missing value in a table's column of numbers or dates, separated by
	 * spaces, as typed in the settings: `-` added, `NA` taken out where it names Namibia.
	 */
	missingText = $state(MISSING_WORDS.join(' '));
	/** Lists those words, for the viewer. */
	readonly missing: string[] = $derived(
		this.missingText.split(/\s+/).filter(Boolean)
	);

	#systemDark = $state(matchMedia('(prefers-color-scheme: dark)').matches);
	readonly dark = $derived(
		this.colorScheme === 'dark'
			|| (this.colorScheme === 'system' && this.#systemDark)
	);

	/** Holds the picked language, else the browser's. */
	readonly language = $derived(this.pickedLanguage || navigator.language);
	/** Holds what the viewer formats values by. */
	readonly format = $derived({
		locale: this.pickedLocale || this.pickedLanguage || undefined,
		timeZone: this.timeZone || undefined,
		dates: this.dates,
		keys: this.keys
	});

	/** Returns `format` with numbers, dates and times in the browser's format until the reader picks. */
	get formatOrBrowser() {
		const browser = browserFormat();
		return {
			...this.format,
			locale: this.format.locale ?? browser.locale,
			timeZone: this.format.timeZone ?? browser.timeZone
		};
	}

	/** Holds how the reader wants tables paged, for the viewer. */
	readonly paging: Paging = $derived({
		pageSize: this.pageSize === 'auto' ? undefined : Number(this.pageSize),
		controls: this.pager
	});

	/** Holds the reader's choice about media on the web, for the viewer. */
	readonly webMedia: WebMedia;

	/** Holds the reader's other choices in the viewer, in the same store: the host's root component provides them. */
	readonly picks: Picks;

	readonly #store: SettingsStore;

	/** Takes `store`, where they are kept; unset, the page's own storage. */
	constructor(store: SettingsStore = pageStorage) {
		this.#store = store;
		this.picks = new Picks(store);
		this.load();
		// Arrow functions and a captured `this`: the viewer calls these detached.
		const own = () => this;
		this.webMedia = {
			get sites() {
				return own().webMediaSites;
			},
			allow: (entries: string[]) => {
				const add = entries.filter((e) => !this.webMediaSites.includes(e));
				if (add.length) this.webMediaSites = [...this.webMediaSites, ...add];
			}
		};
	}

	/** Reads every setting from the store: at the start, and again when another place changed them. */
	load() {
		const read = (key: string) => this.#store.load(key);
		this.colorScheme = oneOf(
			read(STORE.colorScheme),
			COLOR_SCHEME_CHOICES,
			'system'
		);
		// Keeps only a theme's id: a built-in one, or a folder's own (offered once that folder opens).
		// Anything else, such as light or dark kept under this key before it named the theme, starts Slate.
		const theme = read(STORE.theme) ?? '';
		this.theme =
			builtInThemes.some((t) => t.id === theme) || theme.startsWith('folder:')
				? theme
				: DEFAULT_THEME;
		this.fonts = oneOf(read(STORE.fonts), ['app', 'system'], 'app');
		this.exportSystemFonts = read(STORE.exportSystemFonts) !== 'off';
		this.textSize = oneOf(read(STORE.textSize), TEXT_SIZES, 'default');
		this.pageWidth = oneOf(read(STORE.pageWidth), PAGE_WIDTHS, 'column');
		this.pickedLanguage = read(STORE.pickedLanguage) ?? '';
		this.pickedLocale = read(STORE.pickedLocale) ?? '';
		this.timeZone = read(STORE.timeZone) ?? '';
		this.dates = oneOf(read(STORE.dates), ['absolute', 'relative'], 'absolute');
		this.keys = oneOf(read(STORE.keys), ['labels', 'names'], 'labels');
		this.webMediaSites = readWebSites(read(STORE.webMedia));
		this.savesView = read(STORE.savesView) === 'on';
		this.pageSize = oneOf(read(STORE.pageSize), PAGE_SIZE_CHOICES, 'auto');
		this.pager = oneOf(read(STORE.pager), PAGERS, 'bottom');
		this.sampleSize = oneOf(
			read(STORE.sampleSize),
			SAMPLE_SIZE_CHOICES,
			'5000'
		);
		this.missingText = read(STORE.missing) ?? MISSING_WORDS.join(' ');
		this.picks.reload();
	}

	/**
	 * Call once from the host's component; it keeps each setting as it changes, and draws the page
	 * in the colors and fonts picked (light while printing). The language is the host's to set
	 * (`useLanguage(settings.language, …)`), as only it knows the catalogs it has.
	 *
	 * `surroundingsDark` says what "as the system" means where the page sits inside something with
	 * colors of its own (a DevTools tab follows DevTools, not the operating system).
	 */
	apply(o: { surroundingsDark?: boolean } = {}) {
		if (o.surroundingsDark !== undefined) this.#systemDark = o.surroundingsDark;
		else
			$effect(() => {
				const media = matchMedia('(prefers-color-scheme: dark)');
				const on = (e: MediaQueryListEvent) => (this.#systemDark = e.matches);
				media.addEventListener('change', on);
				return () => media.removeEventListener('change', on);
			});
		$effect(() => {
			document.documentElement.dataset.colorScheme = this.dark
				? 'dark'
				: 'light';
		});
		$effect(lightWhilePrinting);
		// The theme's colors on the whole page, so what the host draws around the preview matches.
		$effect(() => {
			const el = document.createElement('style');
			el.dataset.arbitraryUi = 'page-theme';
			el.textContent = cssForPage(
				pageVariables(this.themeCss),
				this.webMediaSites
			);
			document.head.append(el);
			return () => el.remove();
		});
		$effect(() => useFonts(this.fonts));
		$effect(() => useTextSize(this.textSize));
		$effect(() => usePageWidth(this.pageWidth));
		this.keep();
	}

	/**
	 * Keeps each setting as it changes, from the host's component: `apply` does, and a host that
	 * draws the page itself (VS Code's colors, the viewer's fonts) calls only this.
	 */
	keep() {
		const save = (key: string, value: string) => this.#store.save(key, value);
		$effect(() => save(STORE.colorScheme, this.colorScheme));
		$effect(() => save(STORE.theme, this.theme));
		$effect(() => save(STORE.fonts, this.fonts));
		$effect(() =>
			save(STORE.exportSystemFonts, this.exportSystemFonts ? 'on' : 'off')
		);
		$effect(() => save(STORE.textSize, this.textSize));
		$effect(() => save(STORE.pageWidth, this.pageWidth));
		$effect(() => save(STORE.pickedLanguage, this.pickedLanguage));
		$effect(() => save(STORE.pickedLocale, this.pickedLocale));
		$effect(() => save(STORE.timeZone, this.timeZone));
		$effect(() => save(STORE.dates, this.dates));
		$effect(() => save(STORE.keys, this.keys));
		$effect(() => save(STORE.webMedia, stringify(this.webMediaSites)));
		$effect(() => save(STORE.savesView, this.savesView ? 'on' : 'off'));
		$effect(() => save(STORE.pageSize, this.pageSize));
		$effect(() => save(STORE.pager, this.pager));
		$effect(() => save(STORE.sampleSize, this.sampleSize));
		// The guesses read it from core, where no setting reaches: set it there.
		$effect(() => setSampleSize(Number(this.sampleSize)));
		$effect(() => save(STORE.missing, this.missingText));
	}
}
