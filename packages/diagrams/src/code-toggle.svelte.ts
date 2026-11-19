import type { MenuItem } from '@arbitrary-ui/viewer/render/menu';
import { t } from './i18n/index';

/**
 * Makes the menu line "Show the code" for a drawn ```mermaid block: the code shown under the drawing,
 * or hidden as the viewer hides it. Called as a component starts, with an element of its drawing.
 */
export function codeToggle(drawn: () => Element | undefined): () => MenuItem {
	let shown = $state(false);
	$effect(() => {
		drawn()?.closest('figure.au-fence')?.toggleAttribute('data-drawn', !shown);
	});
	return () => ({
		label: t('diagrams.showCode'),
		checked: shown,
		keepOpen: true,
		onclick: () => (shown = !shown)
	});
}
