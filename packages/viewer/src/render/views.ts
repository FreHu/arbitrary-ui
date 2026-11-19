// Lists the ways a host without panes shows one document (the browser extension's panels, VS Code's
// preview), as a pane of the web app shows it. ViewPicker.svelte is their select.
import type { PlainKey } from '@arbitrary-ui/core/i18n/index';

export const DOCUMENT_VIEWS = ['preview', 'outline', 'structure'] as const;
export type DocumentView = (typeof DOCUMENT_VIEWS)[number];

export const VIEW_LABEL: Record<DocumentView, PlainKey> = {
	preview: 'app.preview',
	outline: 'app.paneOutline',
	structure: 'app.paneStructure'
};

/** Names the key where a host keeps the view last picked, which the next document opens in. */
export const VIEW_KEY = 'arbitrary-ui:panel-view';
