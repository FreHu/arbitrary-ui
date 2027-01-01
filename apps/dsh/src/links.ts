// Follows a link in the document: the Host half says what it leads to, and this half opens it.
import {
	followPlace,
	type LinkPlace
} from '@arbitrary-ui/core/input/follow-link';
import type { LinkOpened } from '@arbitrary-ui/viewer/render/links';
import { callHost, fileAddress, type FileRef } from './loader';
import type { DshContext } from './types';

/** Names the kind of the right Sidebar's page this plugin draws. */
export const PAGE_KIND = 'arbitrary-ui';

export function openPage(
	ctx: DshContext,
	sessionId: string,
	path: string,
	heading?: string
) {
	const sidebar = ctx.get('sidebarRight') as
		| { openResource?: (address: string, options?: unknown) => void }
		| undefined;
	if (typeof sidebar?.openResource !== 'function')
		throw new Error('The right Sidebar is not available');
	sidebar.openResource(fileAddress(sessionId, path), {
		kind: PAGE_KIND,
		...(heading ? { params: { heading } } : {})
	});
}

function openFolder(ctx: DshContext, path: string): boolean {
	const sidebar = ctx.get('sidebarRight') as
		| { openTab?: (kind: string, options?: unknown) => void }
		| undefined;
	if (typeof sidebar?.openTab !== 'function') return false;
	try {
		sidebar.openTab('files', { params: { path } });
		return true;
	} catch {
		return false;
	}
}

/** Says what each of `hrefs`, links in `file`, leads to. */
export const linkPlaces = (
	ctx: DshContext,
	{ sessionId, path }: FileRef,
	hrefs: readonly string[]
): Promise<LinkPlace[]> =>
	callHost<LinkPlace[]>(ctx, 'links', { sessionId, path, hrefs });

/** Opens what a link in `file` leads to, or says why it stays shut. */
export async function openLink(
	ctx: DshContext,
	file: FileRef,
	href: string,
	signal?: AbortSignal
): Promise<LinkOpened> {
	const place = await callHost<LinkPlace>(
		ctx,
		'link',
		{ sessionId: file.sessionId, path: file.path, href },
		signal
	);
	return followPlace(place, {
		open(path, fragment) {
			openPage(ctx, file.sessionId, path, fragment);
			return Promise.resolve({ opened: true as const });
		},
		openOther: 'never',
		showFolder: (path) => Promise.resolve(openFolder(ctx, path)),
		makeMissing: 'never'
	});
}
