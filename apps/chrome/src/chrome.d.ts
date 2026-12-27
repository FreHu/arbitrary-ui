// Declares the few extension APIs the panels use; not worth a dependency on @types/chrome.
declare namespace chrome {
	interface Tab {
		id?: number;
		windowId?: number;
	}
	/** Holds sites as match patterns: `https://shop.test/*`. */
	interface Sites {
		origins?: string[];
	}
	interface PageScript {
		id: string;
		js: string[];
		matches: string[];
		runAt: 'document_start';
		world: 'MAIN' | 'ISOLATED';
	}
	interface MessageSender {
		tab?: Tab;
	}
	interface Event<F> {
		addListener(f: F): void;
		removeListener(f: F): void;
	}
	namespace runtime {
		interface Port {
			name: string;
			/** Ports carry what relay.js tells a watching panel, and nothing else. */
			postMessage(msg: import('./capture').RelayMessage): void;
			disconnect(): void;
			onMessage: Event<(msg: unknown) => void>;
			onDisconnect: Event<() => void>;
		}
	}
	const runtime: {
		/** Read in onDisconnect, or Chrome logs it as unchecked. */
		lastError?: { message?: string };
		/** To the extension's worker (what background.js answers) or from it to an open panel. */
		sendMessage<T = unknown>(
			msg:
				| import('./capture').BackgroundMessage
				| import('./capture').PanelMessage
		): Promise<T>;
		/** Gives a file packaged with the extension, as a URL a page can fetch. */
		getURL(path: string): string;
		/** Gives manifest.json as the browser read it: its `version` is the one running. */
		getManifest(): { version: string };
		reload(): void;
		onConnect: Event<(port: runtime.Port) => void>;
		onInstalled: Event<() => void>;
		onStartup: Event<() => void>;
		/** `true` from the listener keeps `reply` open for an answer sent later. */
		onMessage: Event<
			(
				msg: unknown,
				sender: MessageSender,
				reply: (answer: unknown) => void
			) => boolean | undefined
		>;
	};
	const storage: {
		session: {
			get(key: string): Promise<Record<string, unknown>>;
			set(items: Record<string, unknown>): Promise<void>;
			remove(key: string): Promise<void>;
		};
		/** Kept across restarts: the version last run and the What's new setting (whats-new.svelte.ts). */
		local: {
			get(key: string | string[]): Promise<Record<string, unknown>>;
			set(items: Record<string, unknown>): Promise<void>;
		};
	};
	const sidePanel: {
		setPanelBehavior(o: { openPanelOnActionClick: boolean }): Promise<void>;
		/** Works only within the person's gesture, such as the click on the toolbar button. */
		open(o: { windowId: number }): Promise<void>;
	};
	/** The extension's items in a page's right-click menu. Choosing one lends it the tab, as the toolbar button does. */
	const contextMenus: {
		create(
			item: {
				id: string;
				title: string;
				contexts: ('page' | 'selection' | 'editable' | 'link')[];
				documentUrlPatterns?: string[];
			},
			done?: () => void
		): void;
		onClicked: Event<
			(info: { menuItemId: string | number }, tab?: Tab) => void
		>;
	};
	/** Stands for the toolbar button. A click on it lends the extension the tab (`activeTab`). */
	const action: {
		onClicked: Event<(tab: Tab) => void>;
	};
	/** Needs the tab lent by a click, or its site granted; rejects otherwise. */
	const scripting: {
		executeScript(o: {
			target: { tabId: number };
			files: string[];
			world?: 'MAIN' | 'ISOLATED';
		}): Promise<unknown>;
		getRegisteredContentScripts(): Promise<
			{ id: string; matches?: string[] }[]
		>;
		registerContentScripts(scripts: PageScript[]): Promise<void>;
		updateContentScripts(scripts: PageScript[]): Promise<void>;
		unregisterContentScripts(): Promise<void>;
	};
	const permissions: {
		getAll(): Promise<Sites>;
		contains(p: Sites): Promise<boolean>;
		/** Works only within the person's gesture; the browser asks them. */
		request(p: Sites): Promise<boolean>;
		remove(p: Sites): Promise<boolean>;
		onAdded: Event<(p: Sites) => void>;
		onRemoved: Event<(p: Sites) => void>;
	};
	/** `getSelf` needs no permission. */
	const management: {
		/** Is `development` when loaded unpacked, as on the developer's machine. */
		getSelf(): Promise<{ installType: string }>;
	};
	const tabs: {
		query(q: {
			active?: boolean;
			currentWindow?: boolean;
			lastFocusedWindow?: boolean;
		}): Promise<Tab[]>;
		connect(tabId: number, o: { name: string }): runtime.Port;
		reload(tabId: number): Promise<void>;
		onActivated: Event<(info: { tabId: number }) => void>;
		onUpdated: Event<(tabId: number, change: { status?: string }) => void>;
		onRemoved: Event<(tabId: number) => void>;
	};
	/** Only in the devtools page and the panels it creates. */
	namespace devtools {
		/** Describes a HAR entry, with a way to read its body. */
		interface Request {
			startedDateTime: string;
			request: { method: string; url: string };
			response: { status: number; content: { mimeType?: string } };
			getContent(cb: (content: string | null, encoding: string) => void): void;
		}
		const network: {
			getHAR(cb: (har: { entries: Request[] }) => void): void;
			onRequestFinished: Event<(request: Request) => void>;
			onNavigated: Event<(url: string) => void>;
		};
		const inspectedWindow: {
			tabId: number;
			eval<T>(expression: string, cb: (result: T) => void): void;
		};
		const panels: {
			themeName: 'default' | 'dark';
			create(
				title: string,
				icon: string,
				page: string,
				cb?: (panel: unknown) => void
			): void;
		};
	}
}

/** The extension's service worker loads more scripts with this (background.js). */
declare function importScripts(...urls: string[]): void;
