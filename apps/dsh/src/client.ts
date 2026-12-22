// Browser half: registers the viewer in DeepSeek Harness's document panel, in Better Sidebar's
// file window, and in its own right-Sidebar page type.
import '@arbitrary-ui/shipped/install';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { kept, type Kept } from '../../vscode/src/webview/kept';
import {
	blobOf,
	definitions,
	ID,
	isPreviewablePath,
	viewerExtensions
} from './file-types';
import { DocumentViewer } from './document-viewer';
import {
	callHost,
	fileAddress,
	fileNameOf,
	fileOf,
	loadDocument,
	remoteValue,
	slashPath,
	type FileRef,
	type LoadedDocument
} from './loader';
import {
	embedsBeside,
	type HostResolved,
	type ViewerServices
} from './services';
import { watchFile } from './watch';
import { acceptLoaded } from './load-state';
import type {
	BetterSidebarService,
	DocumentBodyProps,
	DshContext,
	DshSeat,
	PageProps,
	ReactLike,
	ReactNode,
	WorkspaceFileBytes
} from './types';

const PAGE_ID = `${ID}/page`;
const PAGE_KIND = 'arbitrary-ui';

/** The context the loading components close over; set by `apply`. */
let ctxForLoad: DshContext;
let viewerServices: ViewerServices | undefined;
let viewerKept: Kept | undefined;

const KEPT_KEY = 'dsh-arbitrary-ui:kept';

function createKeptStore(): Kept {
	let values: Record<string, string> = {};
	try {
		const parsed: unknown = JSON.parse(localStorage.getItem(KEPT_KEY) ?? '{}');
		if (typeof parsed === 'object' && parsed !== null)
			values = Object.fromEntries(
				Object.entries(parsed).filter(([, value]) => typeof value === 'string')
			);
	} catch {
		// Storage is unavailable or holds something else: start afresh.
	}
	document.body.dataset.kept = JSON.stringify(values);
	return kept((message) => {
		if (message.type !== 'keep') return;
		values = { ...values, [message.key]: message.value };
		try {
			localStorage.setItem(KEPT_KEY, JSON.stringify(values));
		} catch {
			// The page refuses storage; this preview still keeps its picks.
		}
	});
}

interface LoadingState {
	status: 'loading' | 'ready' | 'error' | 'invalid';
	loaded?: LoadedDocument;
	message?: string;
}

function createComponents(React: ReactLike) {
	const { createElement, useEffect, useRef, useState } = React;

	function pageMessage(text: string): ReactNode {
		return createElement(
			'div',
			{
				style: {
					padding: '16px',
					fontSize: '12px',
					lineHeight: '18px',
					color: 'var(--dsw-alias-label-secondary)'
				}
			},
			text
		);
	}

	function ViewerSurface(props: {
		loaded: LoadedDocument;
		heading?: string;
		onVersion?: (version: string) => void;
	}): ReactNode {
		const { loaded, heading, onVersion } = props;
		const ref = useRef<HTMLDivElement | null>(null);
		const view = useRef<DocumentViewer | null>(null);
		const [whole, setWhole] = useState<{
			source: LoadedDocument;
			doc: LoadedDocument;
		} | null>(null);
		const shown = whole && whole.source === loaded ? whole.doc : loaded;
		const loadRef = useRef(loaded);
		loadRef.current = loaded;
		const readWhole = useRef<() => void>(() => {});
		const onVersionRef = useRef(onVersion);
		onVersionRef.current = onVersion;
		readWhole.current = () => {
			const source = loadRef.current;
			const services = viewerServices ?? createServices(ctxForLoad);
			inBackground(
				services
					.reload(source, { whole: true })
					.then((doc) => setWhole({ source, doc }))
			);
		};
		useEffect(() => {
			const element = ref.current;
			if (!element) return;
			const mounted = new DocumentViewer(
				element,
				viewerServices ?? createServices(ctxForLoad),
				viewerKept ?? createKeptStore(),
				{
					onReadWhole: () => readWhole.current(),
					onVersion: (version) => onVersionRef.current?.(version)
				}
			);
			view.current = mounted;
			return () => {
				mounted.destroy();
				view.current = null;
			};
		}, []);
		useEffect(() => {
			view.current?.show(shown);
		}, [shown]);
		useEffect(() => {
			if (heading) view.current?.heading(heading);
		}, [heading, shown]);
		return createElement('div', {
			ref,
			style: { display: 'block', height: '100%', minHeight: 0 }
		});
	}

	function stateOf(
		state: LoadingState,
		heading?: string,
		onVersion?: (version: string) => void
	): ReactNode {
		if (state.status === 'invalid')
			return pageMessage('This tab is not a file address.');
		if (state.status === 'error')
			return pageMessage(state.message ?? 'Could not read this file.');
		if (state.status !== 'ready' || !state.loaded)
			return pageMessage('Reading the file…');
		return createElement(ViewerSurface, {
			loaded: state.loaded,
			heading,
			onVersion
		});
	}

	/** Reads one file whenever its address or revision changes. */
	function useDocumentLoad(
		file: FileRef | undefined,
		revision: number,
		signal?: AbortSignal,
		hooks?: {
			loaded?: (version: string) => void;
			failed?: () => void;
			watch?: boolean;
		}
	): {
		state: LoadingState;
		remember: (version: string) => void;
	} {
		const [state, setState] = useState<LoadingState>({ status: 'loading' });
		const stateRef = useRef(state);
		stateRef.current = state;
		const [generation, setGeneration] = useState(0);
		const known = useRef<{ key: string; version: string } | undefined>(
			undefined
		);
		const remember = (version: string) => {
			if (file)
				known.current = {
					key: `${file.sessionId}\u0000${file.path}`,
					version
				};
		};
		useEffect(() => {
			if (!file) {
				known.current = undefined;
				setState({ status: 'invalid' });
				return;
			}
			const key = `${file.sessionId}\u0000${file.path}`;
			const controller = new AbortController();
			const abort = () => controller.abort();
			signal?.addEventListener?.('abort', abort);
			let live = true;
			setState((previous) =>
				previous.status === 'ready'
				&& previous.loaded
				&& previous.loaded.sessionId === file.sessionId
				&& previous.loaded.path === file.path
					? previous
					: { status: 'loading' }
			);
			const startKnown =
				known.current?.key === key ? known.current.version : undefined;
			loadDocument(
				ctxForLoad,
				file.sessionId,
				file.path,
				controller.signal
			).then(
				(loaded) => {
					if (!live) return;
					const nowKnown =
						known.current?.key === key ? known.current.version : undefined;
					if (
						!acceptLoaded({
							state: stateRef.current.status,
							startKnown,
							nowKnown,
							loadedVersion: loaded.version
						})
					) {
						if (nowKnown !== undefined) hooks?.loaded?.(nowKnown);
						return;
					}
					known.current = { key, version: loaded.version };
					setState({ status: 'ready', loaded });
					hooks?.loaded?.(loaded.version);
				},
				(error: unknown) => {
					if (!live) return;
					setState({
						status: 'error',
						message: String((error as Error | undefined)?.message ?? error)
					});
					hooks?.failed?.();
				}
			);
			return () => {
				live = false;
				signal?.removeEventListener?.('abort', abort);
				controller.abort();
			};
		}, [file?.sessionId, file?.path, revision, signal, generation]);
		useEffect(() => {
			const remote = ctxForLoad.remote?.workspaceFiles;
			if (!hooks?.watch || !file || !remote) return;
			const controller = new AbortController();
			inBackground(
				watchFile(
					remote,
					file.sessionId,
					file.path,
					controller.signal,
					() =>
						known.current?.key === `${file.sessionId}\u0000${file.path}`
							? known.current.version
							: undefined,
					() => setGeneration((n) => n + 1)
				)
			);
			return () => controller.abort();
		}, [file?.sessionId, file?.path, hooks?.watch]);
		return { state, remember };
	}

	/** A document renderer body: DSH hands the address and the renderer loading request. */
	function DocumentBody(props: DocumentBodyProps): ReactNode {
		const { resourceAddress, content } = props;
		const file = fileOf(resourceAddress);
		const revision = content.kind === 'renderer' ? content.revision : -1;
		const { state, remember } = useDocumentLoad(
			file,
			revision,
			undefined,
			content.kind === 'renderer'
				? { loaded: content.loaded, failed: content.failed }
				: undefined
		);
		return stateOf(
			state,
			undefined,
			content.kind === 'renderer'
				? (version: string) => {
						remember(version);
						content.loaded(version);
					}
				: undefined
		);
	}

	/** The body of this plugin's own right-Sidebar page: one file address, read on navigation. */
	function PageBody(props: PageProps): ReactNode {
		const info = props.useTabInfo();
		const file = fileOf(info?.tab?.contentId);
		const revision = info?.tab?.navigation?.revision ?? 0;
		const signal = info?.tab?.signal;
		const params = info?.tab?.navigation?.params;
		const heading =
			typeof params?.heading === 'string' ? params.heading : undefined;
		const { state, remember } = useDocumentLoad(file, revision, signal, {
			watch: true
		});
		return stateOf(state, heading, remember);
	}

	function Icon(props: { size?: number }): ReactNode {
		const size = props.size ?? 16;
		return createElement(
			'svg',
			{
				width: size,
				height: size,
				viewBox: '0 0 16 16',
				fill: 'currentColor',
				'aria-hidden': 'true'
			},
			createElement('rect', {
				x: 2,
				y: 3,
				width: 12,
				height: 2.2,
				rx: 1.1
			}),
			createElement('rect', {
				x: 2,
				y: 7,
				width: 8,
				height: 2.2,
				rx: 1.1,
				opacity: 0.8
			}),
			createElement('rect', {
				x: 2,
				y: 11,
				width: 10,
				height: 2.2,
				rx: 1.1,
				opacity: 0.6
			}),
			createElement('circle', {
				cx: 13,
				cy: 11.6,
				r: 1.8,
				opacity: 0.5
			})
		);
	}

	function PageTitle(props: PageProps): ReactNode {
		const info = props.useTabInfo();
		return createElement(
			'span',
			{
				style: {
					display: 'inline-flex',
					alignItems: 'center',
					gap: '4px',
					minWidth: 0
				}
			},
			createElement(Icon, { size: 16 }),
			createElement(
				'span',
				{
					style: {
						overflow: 'hidden',
						textOverflow: 'ellipsis',
						whiteSpace: 'nowrap'
					}
				},
				info?.tab?.title
			)
		);
	}

	const iconOf = (size: number) => createElement(Icon, { size });

	return { DocumentBody, PageBody, PageTitle, iconOf, ViewerSurface };
}

function disposeSeat(value: unknown) {
	if (typeof value === 'function') value();
	else (value as DshSeat | undefined)?.dispose?.();
}

function openPage(
	ctx: DshContext,
	sessionId: string,
	path: string,
	heading?: string
) {
	const sidebar = ctx.get('sidebarRight') as
		{ openResource?: (address: string, options?: unknown) => void } | undefined;
	if (typeof sidebar?.openResource !== 'function')
		throw new Error('The right Sidebar is not available');
	sidebar.openResource(fileAddress(sessionId, path), {
		kind: PAGE_KIND,
		...(heading ? { params: { heading } } : {})
	});
}

function openFolder(ctx: DshContext, path: string): boolean {
	const sidebar = ctx.get('sidebarRight') as
		{ openTab?: (kind: string, options?: unknown) => void } | undefined;
	if (typeof sidebar?.openTab !== 'function') return false;
	try {
		sidebar.openTab('files', { params: { path } });
		return true;
	} catch {
		return false;
	}
}

function createServices(ctx: DshContext): ViewerServices {
	const files = ctx.remote.workspaceFiles;
	return {
		async localFile(file, path, signal) {
			const resolved = await callHost<HostResolved>(
				ctx,
				'resolve',
				{
					sessionId: file.sessionId,
					path: file.path,
					requestPath: path
				},
				signal
			);
			if (resolved.kind !== 'file') return undefined;
			const result = await files.readBytes(
				file.sessionId,
				resolved.absolutePath,
				{},
				signal
			);
			const value = remoteValue<WorkspaceFileBytes>(result);
			if (!value) return undefined;
			return blobOf(path, value.data);
		},
		async filesBeside(file, signal) {
			const paths = await callHost<string[]>(
				ctx,
				'filesBeside',
				{ sessionId: file.sessionId, path: file.path },
				signal
			);
			return embedsBeside(paths);
		},
		async openLink(file, href, _how, signal) {
			const resolved = await callHost<HostResolved>(
				ctx,
				'link',
				{ sessionId: file.sessionId, path: file.path, href },
				signal
			);
			if (resolved.kind === 'outside') return { outside: true };
			if (resolved.kind === 'several') return { several: resolved.paths };
			if (resolved.kind === 'missing') return { missing: true };
			if (resolved.kind === 'folder') {
				const revealed = openFolder(ctx, resolved.path);
				return revealed ? { folder: true, revealed: true } : { folder: true };
			}
			if (resolved.kind === 'file') {
				openPage(ctx, file.sessionId, resolved.path, resolved.fragment);
				return { opened: true };
			}
			return { failed: true };
		},
		async reload(file, options, signal) {
			return loadDocument(
				ctx,
				file.sessionId,
				file.path,
				signal ?? new AbortController().signal,
				options
			);
		},
		async writeText(file, text, signal) {
			if (file.kind !== 'text' || !file.whole)
				throw new Error(
					'The file was not read whole; reopen it before editing.'
				);
			return callHost<{ version?: string }>(
				ctx,
				'write',
				{
					sessionId: file.sessionId,
					path: file.path,
					text,
					version: file.version,
					whole: file.whole
				},
				signal
			);
		},
		async writeAui(file, request, signal) {
			return callHost<{
				own?: { version?: string };
				folders: Record<string, { version?: string }>;
				failed?: { code?: string; message: string };
			}>(
				ctx,
				'writeAui',
				{
					sessionId: file.sessionId,
					path: file.path,
					...request
				},
				signal
			);
		}
	};
}

export function create(React: unknown) {
	const react = React as ReactLike;
	const components = createComponents(react);

	function registerDocumentPreviews(ctx: DshContext) {
		for (const definition of definitions()) {
			ctx.effect(() => ctx.documentPreviews.register(definition));
			ctx.effect(() =>
				ctx.slots.inject('sidebar.right.tab.document', () =>
					ctx.slots.register(
						{
							name: 'sidebar.right.tab.document',
							key: definition.id
						},
						components.DocumentBody
					)
				)
			);
		}
	}

	function registerPage(ctx: DshContext) {
		ctx.effect(() => {
			const seat = ctx.inject(['sidebarRightTabs'], (injected) => {
				const tabs = injected.get('sidebarRightTabs') as
					| {
							register?: (definition: {
								id: string;
								kind: string;
								title: (address: string) => string;
							}) => DshSeat;
					  }
					| undefined;
				if (typeof tabs?.register !== 'function') return;
				return tabs.register({
					id: PAGE_ID,
					kind: PAGE_KIND,
					title: (address) => fileNameOf(address)
				});
			});
			return () => seat?.dispose?.();
		});
		ctx.effect(() =>
			ctx.slots.inject('sidebar.right.pane.tab', () =>
				ctx.slots.register(
					{ name: 'sidebar.right.pane.tab', key: PAGE_ID },
					components.PageBody
				)
			)
		);
		ctx.effect(() =>
			ctx.slots.inject('sidebar.right.pane.tab.title', () =>
				ctx.slots.register(
					{ name: 'sidebar.right.pane.tab.title', key: PAGE_ID },
					components.PageTitle
				)
			)
		);
	}

	function registerBetterSidebar(ctx: DshContext) {
		ctx.effect(() => {
			const seat = ctx.inject(['betterSidebar'], (injected) => {
				const service = injected.get('betterSidebar') as
					BetterSidebarService | undefined;
				if (service === undefined) return;
				const disposers: (() => void)[] = [];
				const keep = (dispose: unknown) => {
					if (typeof dispose === 'function')
						disposers.push(dispose as () => void);
				};
				if (typeof service.registerFileViewer === 'function')
					keep(
						service.registerFileViewer({
							id: `${ID}/viewer`,
							title: () => 'Arbitrary UI',
							icon: components.iconOf,
							exts: viewerExtensions(),
							priority: 10,
							fetchStrategy: 'custom',
							load: (path, scope, signal) =>
								loadDocument(
									ctxForLoad,
									scope.sessionId,
									slashPath(path),
									signal ?? new AbortController().signal
								),
							component: ({ customData }) =>
								customData
									? react.createElement(components.ViewerSurface, {
											loaded: customData
										})
									: null
						})
					);
				if (typeof service.registerFileAction === 'function')
					keep(
						service.registerFileAction({
							id: `${ID}/open-page`,
							label: 'Open in Arbitrary UI',
							icon: components.iconOf,
							order: 40,
							when: (row) =>
								!row.isDir
								&& row.sessionId !== undefined
								&& isPreviewablePath(row.path),
							run: (context) => {
								if (context.sessionId === undefined) return;
								openPage(ctx, context.sessionId, context.path);
							}
						})
					);
				if (typeof service.registerTabAction === 'function')
					keep(
						service.registerTabAction({
							id: `${ID}/open-page-tab`,
							label: 'Arbitrary UI',
							title: 'Open in Arbitrary UI',
							icon: components.iconOf,
							order: 40,
							when: (context) =>
								!context.isDir
								&& context.path !== ''
								&& isPreviewablePath(context.path),
							run: (context) => openPage(ctx, context.sessionId, context.path)
						})
					);
				return () => {
					for (const dispose of disposers) {
						try {
							dispose();
						} catch {
							// The service already dropped the registration.
						}
					}
				};
			});
			return () => disposeSeat(seat);
		});
	}

	return {
		inject: [
			'slots',
			'documentPreviews',
			'connection',
			'remote',
			'remote.workspaceFiles'
		],
		apply(ctx: DshContext) {
			ctxForLoad = ctx;
			viewerServices = createServices(ctx);
			viewerKept = createKeptStore();
			registerDocumentPreviews(ctx);
			registerPage(ctx);
			registerBetterSidebar(ctx);
		}
	};
}
