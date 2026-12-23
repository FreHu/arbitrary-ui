// The keys the viewer takes, grouped by where they work, for the list `?` opens (KeysDialog). A host
// adds groups of its own (its panes, its files) beside these.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';

/**
 * Describes a line of the list: its keys and what they do. Each key is a chord (`Ctrl+Shift+C`), or
 * presses one after another, apart by a comma (`Esc,Tab`); several keys are alternatives.
 */
export interface KeyLine {
	keys: string[];
	does: string;
}

/** Describes a group of lines: the keys of one place, as a table or a chart. */
export interface KeyGroup {
	/** Names the place, for a host to say where focus is (placeOf). */
	place: string;
	title: string;
	lines: KeyLine[];
}

/**
 * Lists the viewer's own keys: tables, charts, menus. `jumps`: the host shows a value in its text
 * (Alt+click), so Alt+Enter does too. `edits`: the host writes values changed in place, and turns
 * that on and off with E as with its Edit button.
 */
export function viewerKeys(jumps: boolean, edits = false): KeyGroup[] {
	return [
		{
			place: 'table',
			title: t('common.tables'),
			lines: [
				{ keys: ['↑↓←→'], does: t('keys.tableMove') },
				{ keys: ['Shift+↑↓←→'], does: t('keys.tablePick') },
				{ keys: ['Ctrl+C'], does: t('keys.tableCopy') },
				{ keys: ['Ctrl+Shift+C'], does: t('keys.tableCopyAs') },
				{ keys: ['Esc'], does: t('keys.tableLetGo') },
				{ keys: ['Shift+F10', t('keys.menuKey')], does: t('keys.tableMenu') },
				...(jumps ? [{ keys: ['Alt+Enter'], does: t('keys.showInText') }] : []),
				{ keys: ['Enter'], does: t('keys.tableOpen') },
				{ keys: ['F'], does: t('keys.tableSearch') },
				{ keys: ['1–9'], does: t('keys.columnMenu') },
				{ keys: ['F2'], does: t('keys.columnRename') },
				{
					keys: [t('keys.space'), 'Ctrl+A'],
					does: t('keys.tableSelect')
				}
			]
		},
		...(edits
			? [
					{
						place: 'edit',
						title: t('keys.edit'),
						lines: [
							{ keys: ['E'], does: t('keys.editToggle') },
							{ keys: ['F2', 'Enter'], does: t('keys.editCell') },
							{ keys: ['Enter', 'Shift+Enter'], does: t('keys.editKeep') },
							{ keys: ['Tab', 'Shift+Tab'], does: t('keys.editNext') },
							{ keys: ['Alt+Enter'], does: t('keys.editNewLine') },
							{ keys: ['Esc'], does: t('keys.editDrop') },
							{ keys: ['Ctrl+Enter'], does: t('keys.textWrite') },
							{ keys: ['Ctrl+B', 'Ctrl+I'], does: t('keys.textStyle') },
							{ keys: ['Ctrl+K'], does: t('keys.textLink') },
							{ keys: ['Ctrl+Shift+9'], does: t('keys.listTodo') },
							{ keys: ['Tab', 'Shift+Tab'], does: t('keys.listNest') },
							{ keys: ['Alt+↑↓'], does: t('keys.listMove') },
							{ keys: ['F2'], does: t('keys.editAsWritten') },
							{ keys: ['Ctrl+Z'], does: t('keys.editUndo') },
							{ keys: ['Ctrl+Shift+Z', 'Ctrl+Y'], does: t('keys.editRedo') }
						]
					}
				]
			: []),
		{
			place: 'chart',
			title: t('keys.chart'),
			lines: [
				{ keys: ['←→', '↑↓'], does: t('keys.chartMove') },
				{ keys: ['Home', 'End'], does: t('keys.chartEnds') },
				{ keys: ['Esc'], does: t('keys.chartHide') }
			]
		},
		{
			place: 'menu',
			title: t('keys.menu'),
			lines: [
				{ keys: ['↑↓'], does: t('keys.menuMove') },
				{ keys: ['Enter'], does: t('keys.menuChoose') },
				{ keys: ['Esc'], does: t('keys.menuClose') }
			]
		}
	];
}

/**
 * Names the viewer's place `el` is in, for the list to start with its keys: a table, a table whose
 * values are being changed, a chart, a menu. Undefined anywhere else; a host names its own places.
 */
export function placeOf(el: Element | null): string | undefined {
	if (!el) return undefined;
	if (el.closest('[role=menu]')) return 'menu';
	if (el.closest('.au-editing')) return 'edit';
	if (el.closest('.au-table')) return 'table';
	if (el.closest('figure.chart, figure[tabindex]')) return 'chart';
	return undefined;
}

/** Tells whether the keyboard is on a Mac, where Ctrl's shortcuts are ⌘'s and Alt is ⌥. */
export const onMac = () =>
	typeof navigator !== 'undefined'
	&& /Mac|iPhone|iPad/.test(navigator.platform);

/** Names each modifier as a Mac's keyboard prints it. */
const MAC_CAPS: Record<string, string> = { Ctrl: '⌘', Alt: '⌥' };

/** Splits a chord into the caps it shows, as a Mac prints them there: `Ctrl+Shift+C` → Ctrl, Shift, C. */
export const capsOf = (chord: string, mac = onMac()) =>
	chord.split('+').map((cap) => (mac && MAC_CAPS[cap]) || cap);

/** Writes a chord for a tooltip, as the list of keys shows it: Alt+1, or ⌥1 on a Mac. */
export const chordText = (chord: string, mac = onMac()) =>
	capsOf(chord, mac).join(mac ? '' : '+');
