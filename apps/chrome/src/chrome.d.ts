// The few extension APIs the panels use; not worth a dependency on @types/chrome.
declare namespace chrome {
	interface Tab {
		id?: number;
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
			postMessage(msg: unknown): void;
			disconnect(): void;
			onMessage: Event<(msg: unknown) => void>;
			onDisconnect: Event<() => void>;
		}
	}
	const runtime: {
		/** Read in onDisconnect, or Chrome logs it as unchecked. */
		lastError?: { message?: string };
		/** To the extension's worker: only the messages background.js answers. */
		sendMessage<T = unknown>(
			msg: import('./capture').BackgroundMessage
		): Promise<T>;
		onConnect: Event<(port: runtime.Port) => void>;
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
	};
	const sidePanel: {
		setPanelBehavior(o: { openPanelOnActionClick: boolean }): Promise<void>;
	};
	/** `getSelf` needs no permission. */
	const management: {
		/** `development`: loaded unpacked, as on the developer's machine. */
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
		/** A HAR entry, with a way to read its body. */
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
