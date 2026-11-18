// The reader's display settings, for any host that offers them (the web app, the browser
// extension's panels): what they are, where they are kept, and what the viewer takes from them.
// DisplaySettingsMenu.svelte is the menu that sets them.
import { load, oneOf, save } from '@arbitrary-ui/core/input/storage';
import { lightWhilePrinting, useFonts } from './colorScheme';
import {
	PAGER_PLACES,
	type PagerPlace,
	type Paging,
	type WebMedia
} from './render/context';
import { builtInThemes, type Theme } from './themes/index';
import { pageVariables } from './themes/page';
import type { Fonts } from './types';

export const THEME_CHOICES = ['system', 'light', 'dark'] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

/**
 * Where the theme choice is kept. The web app's static/theme.js reads it before the first
 * paint, outside the build: theme-script.svelte.spec.ts holds the two together.
 */
export const THEME_KEY = 'arbitrary-ui:theme';

/** Kept in the page's own storage, so each host (and each origin) has its own. */
const STORE = {
	theme: THEME_KEY,
	look: 'arbitrary-ui:look',
	fonts: 'arbitrary-ui:fonts',
	locale: 'arbitrary-ui:locale',
	dataLocale: 'arbitrary-ui:data-locale',
	timeZone: 'arbitrary-ui:tz',
	dates: 'arbitrary-ui:dates',
	keys: 'arbitrary-ui:keys',
	webMedia: 'arbitrary-ui:web-media',
	savesView: 'arbitrary-ui:saves-view',
	pageSize: 'arbitrary-ui:page-size',
	pager: 'arbitrary-ui:pager'
};

/** Rows per page the reader can start tables with; `auto` leaves each table its own. */
export const PAGE_SIZE_CHOICES = [
	'auto',
	'10',
	'25',
	'50',
	'100',
	'250',
	'500'
] as const;
export type PageSizeChoice = (typeof PAGE_SIZE_CHOICES)[number];

export class DisplaySettings {
	theme = $state<ThemeChoice>(
		oneOf(load(STORE.theme), THEME_CHOICES, 'system')
	);

	/** The preview's theme, by id (`builtin:paper`); empty is the default look. */
	look = $state(load(STORE.look) ?? '');
	/** Themes the host has beyond the built-in ones, a group each (an opened folder's own). */
	ownThemes = $state.raw<{ label: string; themes: Theme[] }[]>([]);
	/** Every theme the reader can pick, the built-in ones first. */
	readonly themes: Theme[] = $derived([
		...builtInThemes,
		...this.ownThemes.flatMap((g) => g.themes)
	]);

	/** The picked theme's CSS, as the preview takes it; empty for the default look. */
	readonly themeCss = $derived(
		this.themes.find((t) => t.id === this.look)?.css ?? ''
	);

	fonts = $state<Fonts>(oneOf(load(STORE.fonts), ['app', 'system'], 'app'));
	/** The reader's language; empty follows the browser's. */
	locale = $state(load(STORE.locale) ?? '');
	/** Numbers and dates in another locale than the language; empty follows the language. */
	dataLocale = $state(load(STORE.dataLocale) ?? '');
	/** Empty for local time. */
	timeZone = $state(load(STORE.timeZone) ?? '');
	dates = $state(
		oneOf(load(STORE.dates), ['absolute', 'relative'], 'absolute')
	);

	/** Headings as readable labels, or as the property names in the data. */
	keys = $state(oneOf(load(STORE.keys), ['labels', 'names'], 'labels'));
	/** Images and sounds load from the web without asking: off until the reader says so. */
	webMediaOn = $state(load(STORE.webMedia) === 'on');
	/** What the reader changes in a table goes into its file's hints at once, without Save to hints. */
	savesView = $state(load(STORE.savesView) === 'on');

	/** Rows per page a table starts with when its hints don't say. */
	pageSize = $state<PageSizeChoice>(
		oneOf(load(STORE.pageSize), PAGE_SIZE_CHOICES, 'auto')
	);

	/** Where a table puts its page buttons and the rows-per-page pick. */
	pager = $state<PagerPlace>(oneOf(load(STORE.pager), PAGER_PLACES, 'both'));

	#systemDark = $state(matchMedia('(prefers-color-scheme: dark)').matches);
	readonly dark = $derived(
		this.theme === 'dark' || (this.theme === 'system' && this.#systemDark)
	);

	/** The picked language, else the browser's. */
	readonly language = $derived(this.locale || navigator.language);
	/** What the viewer formats values by. */
	readonly format = $derived({
		locale: this.dataLocale || this.locale || undefined,
		timeZone: this.timeZone || undefined,
		dates: this.dates,
		keys: this.keys
	});

	/** How the reader wants tables paged, as the viewer takes it. */
	readonly paging: Paging = $derived({
		pageSize: this.pageSize === 'auto' ? undefined : Number(this.pageSize),
		controls: this.pager
	});

	/** The reader's choice about images and sounds on the web, as the viewer takes it. */
	readonly webMedia: WebMedia;

	constructor() {
		// Arrow functions and a captured `this`: the viewer calls these detached.
		const own = () => this;
		this.webMedia = {
			get on() {
				return own().webMediaOn;
			},
			turnOn: () => (this.webMediaOn = true)
		};
	}

	/**
	 * Called once from the host's component: keeps each setting as it changes, and draws the page
	 * in the colours and fonts picked (light while printing). The language is the host's to set
	 * (`useLanguage(settings.language, …)`), as only it knows the catalogs it has.
	 *
	 * `surroundingsDark`: what "as the system" means where the page sits inside something with
	 * colours of its own (a DevTools tab follows DevTools, not the operating system).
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
			document.documentElement.dataset.theme = this.dark ? 'dark' : 'light';
			save(STORE.theme, this.theme);
		});
		$effect(lightWhilePrinting);
		$effect(() => save(STORE.look, this.look));
		// The theme's colours on the whole page, so what the host draws around the preview matches.
		$effect(() => {
			const el = document.createElement('style');
			el.dataset.arbitraryUi = 'page-theme';
			el.textContent = pageVariables(this.themeCss);
			document.head.append(el);
			return () => el.remove();
		});
		$effect(() => {
			useFonts(this.fonts);
			save(STORE.fonts, this.fonts);
		});
		$effect(() => save(STORE.locale, this.locale));
		$effect(() => save(STORE.dataLocale, this.dataLocale));
		$effect(() => save(STORE.timeZone, this.timeZone));
		$effect(() => save(STORE.dates, this.dates));
		$effect(() => save(STORE.keys, this.keys));
		$effect(() => save(STORE.webMedia, this.webMediaOn ? 'on' : 'off'));
		$effect(() => save(STORE.savesView, this.savesView ? 'on' : 'off'));
		$effect(() => save(STORE.pageSize, this.pageSize));
		$effect(() => save(STORE.pager, this.pager));
	}
}
