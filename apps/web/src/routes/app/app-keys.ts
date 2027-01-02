// The web app's keys for the list `?` opens, beside the viewer's own (viewerKeys).
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	placeOf,
	viewerKeys,
	type KeyGroup
} from '@arbitrary-ui/viewer/render/key-list';

/** Lists every key the app takes: its panes, Files, the editor, Structure, then the viewer's. */
/** Lists the web app's keys; `edits`: the document's values can be changed in place, and how. */
export function appKeys(edits = false): KeyGroup[] {
	return [
		{
			place: 'app',
			title: t('keys.app'),
			lines: [
				{ keys: ['F6', 'Shift+F6'], does: t('keys.paneNext') },
				{ keys: ['Alt+1–4'], does: t('keys.panelKeys') },
				{ keys: ['Alt+R'], does: t('keys.splitter') },
				{ keys: ['Ctrl+F'], does: t('keys.search') },
				{ keys: ['Ctrl+S'], does: t('common.save') },
				{ keys: ['Alt+←'], does: t('keys.back') },
				{ keys: ['Esc'], does: t('keys.unfill') },
				{ keys: ['?'], does: t('keys.thisList') }
			]
		},
		{
			place: 'files',
			title: t('common.files'),
			lines: [
				{ keys: ['↑↓'], does: t('keys.filesMove') },
				{ keys: ['←→'], does: t('keys.filesFolder') },
				{ keys: ['Enter'], does: t('common.open') },
				{ keys: ['F2'], does: t('common.rename') },
				{ keys: ['Delete'], does: t('keys.delete') },
				{ keys: ['Backspace'], does: t('keys.up') }
			]
		},
		{
			place: 'editor',
			title: t('app.paneEditor'),
			lines: [
				{ keys: ['Esc,Tab'], does: t('keys.editorLeave') },
				{ keys: ['Ctrl+F'], does: t('keys.editorSearch') }
			]
		},
		{
			place: 'structure',
			title: t('common.structure'),
			lines: [
				{ keys: ['↑↓'], does: t('keys.structureMove') },
				{ keys: ['→', '←'], does: t('keys.structureFollow') },
				{ keys: ['Enter'], does: t('keys.structureOpen') },
				{ keys: ['Alt+Enter'], does: t('keys.structureShow') }
			]
		},
		...viewerKeys(true, edits)
	];
}

/** Names the place `el` is in, for the list to start with its keys. */
export function appPlaceOf(el: Element | null): string {
	if (!el) return 'app';
	if (el.closest('.files-pane'))
		return placeOf(el) === 'menu' ? 'menu' : 'files';
	if (el.closest('.cm-editor')) return 'editor';
	if (el.closest('[role=application]')) return 'structure';
	return placeOf(el) ?? 'app';
}
