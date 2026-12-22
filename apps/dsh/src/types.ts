// The parts of the DeepSeek Harness client API this plugin uses, typed here so the package depends
// on nothing from the Harness at build time.

export type ReactNode = unknown;

export interface ReactLike {
	createElement(
		type: unknown,
		props?: Record<string, unknown> | null,
		...children: unknown[]
	): ReactNode;
	useRef<T>(initial: T): { current: T };
	useState<S>(
		initial: S | (() => S)
	): [S, (value: S | ((previous: S) => S)) => void];
	useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
}

export interface Disposer {
	dispose?: () => void;
}

export interface DshSeat extends Disposer {
	(): void;
}

export interface RemoteFailureShape {
	code?: string;
	message?: string;
}

export interface RemoteResult<T> {
	ok?: boolean;
	value?: T;
	error?: RemoteFailureShape;
}

export interface WorkspaceFileText {
	absolutePath?: string;
	version: string;
	bytes?: number;
	offset: number;
	text: string;
	lines: number;
	eof: boolean;
}

export interface WorkspaceFileBytes {
	absolutePath?: string;
	version: string;
	bytes?: number;
	offset: number;
	data: Uint8Array<ArrayBuffer>;
	eof: boolean;
}

export interface WorkspaceFiles {
	read(
		sessionId: string,
		path: string,
		range?: { offset?: number; limit?: number },
		signal?: AbortSignal
	): Promise<RemoteResult<WorkspaceFileText>>;
	readBytes(
		sessionId: string,
		path: string,
		options?: {
			range?: { offset?: number; length?: number };
			baseFile?: string;
		},
		signal?: AbortSignal
	): Promise<RemoteResult<WorkspaceFileBytes>>;
	changes?(
		sessionId: string,
		path: string,
		signal?: AbortSignal
	): AsyncIterable<
		| { readonly kind: 'ready' }
		| {
				readonly kind: 'change';
				readonly change:
					| { readonly absolutePath: string; readonly version: string }
					| { readonly absolutePath: string; readonly absent: true };
		  }
	>;
}

export interface DocumentPreviewDefinition {
	id: string;
	extensions: readonly string[];
	binaryExtensions?: readonly string[];
	priority?: 'builtin' | 'extension';
	title: () => string;
	loading: 'text-pages' | 'bytes-complete' | 'renderer';
	wrap?: boolean;
}

export interface TabInfo {
	tab: {
		id?: string;
		title?: string;
		contentId?: string;
		signal?: AbortSignal;
		navigation?: {
			revision?: number;
			params?: { heading?: unknown } | undefined;
		};
	};
}

export interface PageProps {
	useTabInfo: () => TabInfo;
}

export interface RendererContent {
	kind: 'renderer';
	revision: number;
	loaded: (version: string) => void;
	failed: () => void;
	reload: () => void;
}

export interface DocumentBodyProps {
	resourceAddress: string;
	content: RendererContent | { kind: 'text' } | { kind: 'bytes' };
}

export interface BetterSidebarFileViewer {
	id: string;
	title: () => string;
	icon: (size: number) => ReactNode;
	exts: readonly string[];
	priority: number;
	fetchStrategy: 'custom';
	load: (
		path: string,
		scope: { sessionId: string },
		signal?: AbortSignal
	) => Promise<unknown>;
	component: (props: { customData?: unknown }) => ReactNode;
}

export interface BetterSidebarFileAction {
	id: string;
	label: string;
	icon: (size: number) => ReactNode;
	order: number;
	when: (row: { isDir?: boolean; sessionId?: string; path: string }) => boolean;
	run: (context: { sessionId?: string; path: string }) => void;
}

export interface BetterSidebarTabAction {
	id: string;
	label: string;
	title: string;
	icon: (size: number) => ReactNode;
	order: number;
	when: (context: {
		isDir?: boolean;
		sessionId: string;
		path: string;
	}) => boolean;
	run: (context: { sessionId: string; path: string }) => void;
}

export interface BetterSidebarService {
	registerFileViewer?: (viewer: BetterSidebarFileViewer) => () => void;
	registerFileAction?: (action: BetterSidebarFileAction) => () => void;
	registerTabAction?: (action: BetterSidebarTabAction) => () => void;
}

export interface DshContext {
	effect(fn: () => unknown): void;
	inject(
		services: readonly string[],
		callback: (scope: DshContext) => void | (() => void) | Disposer
	): Disposer | void;
	get(name: string): unknown;
	slots: {
		inject(seat: string, callback: () => unknown): unknown;
		register(
			options: { name: string; key?: string },
			component: unknown
		): Disposer;
	};
	documentPreviews: {
		register(definition: DocumentPreviewDefinition): Disposer;
	};
	remote: {
		workspaceFiles: WorkspaceFiles;
	};
}
