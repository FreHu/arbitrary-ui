// Says which sites a schema may load from in this editor: those the editor loads schemas from itself, by its
// own settings, and those the reader allowed (web-media.ts). The editor's settings are only read.
import { allowsSite } from '@arbitrary-ui/core/infer/web-sites';
import * as vscode from 'vscode';
import { editorTrusts } from './trusted-domains';
import { keptSites } from './web-media';
import type { SchemaRules } from './web-schemas';

/** Names the editor's settings on schema downloads. */
export const SCHEMA_DOWNLOAD = 'json.schemaDownload';

/** Reads the rules as the settings are now. */
export function schemaRules(): SchemaRules {
	const settings = vscode.workspace.getConfiguration(SCHEMA_DOWNLOAD);
	const enabled = settings.get<boolean>('enable');
	if (enabled === false) return { blocked: 'off', allows: () => undefined };
	if (!vscode.workspace.isTrusted)
		return { blocked: 'untrusted', allows: () => undefined };
	// An editor without the setting, or without JSON support, loads from no site by itself.
	const trusted =
		enabled && settings.get<Record<string, unknown>>('trustedDomains');
	const sites = keptSites();
	return {
		allows: (url) => {
			if (trusted && editorTrusts(url, trusted)) return 'trusted';
			return allowsSite(sites, url) ? 'allowed' : undefined;
		}
	};
}
