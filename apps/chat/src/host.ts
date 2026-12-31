// Talks to the chat app that shows this page (MCP Apps, JSON-RPC over postMessage): calls to the server, what the
// agent is told, links and downloads, the page's height and full screen.
import { bytesToBase64 } from '@arbitrary-ui/core/infer/formats/base64';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import type { Saver } from '@arbitrary-ui/viewer/render/download';

/** Names the version of MCP Apps this page speaks. */
const PROTOCOL = '2026-01-26';

/**
 * Caps the page's height in the conversation, in px: past it the page scrolls inside, so its toolbar stays in sight. In a
 * taller frame the toolbar scrolls away with the conversation.
 */
const MAX_HEIGHT = 720;
/** Caps the reads under way: Orca refuses more than 16 requests at once, saves among them. */
const READS_AT_ONCE = 8;

export interface HostContext {
	theme?: 'light' | 'dark';
	locale?: string;
	displayMode?: string;
	availableDisplayModes?: string[];
}

/** Holds a JSON-RPC message: a request, a notification or an answer. */
interface Message {
	id?: number;
	method?: string;
	params?: unknown;
	result?: unknown;
	error?: { message: string };
}

interface ToolResult {
	content: { type: string; text?: string }[];
	isError?: boolean;
	_meta?: Record<string, unknown>;
}

/** Holds what the page hears from the chat app. */
export interface Heard {
	/** Takes what the tool that opened the page answered. */
	opened(text: string, meta: Record<string, unknown>): void;
	/** Takes the reader's theme and language, at the start and as they change. */
	context(c: HostContext): void;
	/** Takes whether the page is in full screen; undefined where the chat app has none. */
	filled(on: boolean | undefined): void;
}

const textOf = ({ content }: ToolResult) =>
	content.map((c) => c.text ?? '').join('\n');
const maximized = () => document.querySelector('.au-maximized');

export class Host {
	readonly #heard: Heard;
	readonly #waiting = new Map<
		number,
		{ resolve(v: unknown): void; reject(e: Error): void }
	>();
	#next = 1;
	#mode = 'inline';
	#modes: readonly string[] = [];
	/** Tells whether the chat app saves files for the page. */
	#saves = false;

	constructor(heard: Heard) {
		this.#heard = heard;
	}

	#post(message: object) {
		parent.postMessage({ jsonrpc: '2.0', ...message }, '*');
	}

	#ask<T>(method: string, params: unknown): Promise<T> {
		return new Promise((resolve, reject) => {
			const id = this.#next++;
			this.#waiting.set(id, {
				resolve,
				reject
			});
			this.#post({ id, method, params });
		});
	}

	/** Calls one of the server's tools and gives its answer; throws what the tool or the chat app refused with. */
	async callTool<T>(name: string, args: object): Promise<T> {
		const result = await this.#ask<ToolResult>('tools/call', {
			name,
			arguments: args
		});
		if (result.isError) throw new Error(textOf(result));
		return JSON.parse(textOf(result)) as T;
	}

	/** Counts the reads under way, and holds those that wait for one to end. */
	#reads = 0;
	readonly #queued: (() => void)[] = [];

	/** Reads one of the server's resources, which no chat app asks the reader about. */
	async readResource<T>(uri: string): Promise<T> {
		if (this.#reads >= READS_AT_ONCE)
			await new Promise<void>((go) => this.#queued.push(go));
		this.#reads++;
		try {
			return await this.#readNow<T>(uri);
		} finally {
			this.#reads--;
			this.#queued.shift()?.();
		}
	}

	async #readNow<T>(uri: string): Promise<T> {
		const { contents } = await this.#ask<{ contents: { text: string }[] }>(
			'resources/read',
			{ uri }
		);
		return JSON.parse(contents[0].text) as T;
	}

	/** Has the agent know `text` from the reader's next message on, in place of what it was told before. */
	tellAgent(text: string) {
		// An app that takes none only leaves the agent uninformed.
		this.#ask('ui/update-model-context', {
			content: text ? [{ type: 'text', text }] : []
		}).catch((e: unknown) => console.warn(e));
	}

	/** Saves a file where the chat app does so. */
	get saver(): Saver | undefined {
		if (!this.#saves) return undefined;
		return async (name, data) => {
			const bytes = new Uint8Array(await data.arrayBuffer());
			const result = await this.#ask<{ isError?: boolean }>(
				'ui/download-file',
				{
					contents: [
						{
							type: 'resource',
							resource: {
								uri: `file:///${encodeURIComponent(name)}`,
								mimeType: data.type || 'application/octet-stream',
								blob: bytesToBase64(bytes)
							}
						}
					]
				}
			);
			return result.isError ? 'cancelled' : 'requested';
		};
	}

	/** Takes what the chat app sent. */
	#receive(m: Message) {
		switch (m.method) {
			case 'ui/notifications/tool-result': {
				const result = m.params as ToolResult;
				this.#heard.opened(textOf(result), result._meta ?? {});
				return;
			}
			case 'ui/notifications/host-context-changed':
				this.#context(m.params as HostContext);
				return;
			case 'ui/resource-teardown':
			case 'ping':
				this.#post({ id: m.id, result: {} });
				return;
			case undefined: {
				const waiting = this.#waiting.get(m.id!);
				this.#waiting.delete(m.id!);
				if (m.error) waiting?.reject(new Error(m.error.message));
				else waiting?.resolve(m.result);
			}
		}
	}

	#setMode(mode: string) {
		this.#mode = mode;
		document.documentElement.dataset.displayMode = mode;
		this.#heard.filled(
			this.#modes.includes('fullscreen') ? mode === 'fullscreen' : undefined
		);
	}

	#context(c: HostContext) {
		if (c.availableDisplayModes) this.#modes = c.availableDisplayModes;
		this.#heard.context(c);
		const was = this.#mode;
		this.#setMode(c.displayMode ?? was);
		if (this.#mode === was) return;
		this.#filledByPart = false;
		// The reader left full screen with the app's own button: what was maximized goes back too.
		if (this.#mode === 'inline' && maximized())
			dispatchEvent(
				new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
			);
	}

	/** Says how high the page is. Maximized, the document has left the body, whose height says nothing. */
	#sendSize = () => {
		if (maximized() || this.#mode !== 'inline') return;
		this.#post({
			method: 'ui/notifications/size-changed',
			params: {
				width: innerWidth,
				height: Math.min(
					MAX_HEIGHT,
					Math.ceil(document.body.getBoundingClientRect().height)
				)
			}
		});
	};

	/** Tells whether the page is in full screen only as a part of it was maximized: restored, the page goes back too. */
	#filledByPart = false;

	/** Asks for full screen, or for the page's own place in the chat. */
	async fill(on: boolean) {
		const mode = on ? 'fullscreen' : 'inline';
		if (this.#modes.includes('fullscreen') && mode !== this.#mode)
			try {
				const answer = await this.#ask<{ mode: string }>(
					'ui/request-display-mode',
					{ mode }
				);
				this.#setMode(answer.mode);
			} catch (e) {
				console.warn(e);
			}
		this.#sendSize();
	}

	/** Has web links open in the reader's browser: the frame may go nowhere. */
	#openLink = (e: MouseEvent) => {
		const link = e
			.composedPath()
			.find((t): t is HTMLAnchorElement => t instanceof HTMLAnchorElement);
		// As written: a path to a file beside reads as an address of the chat app's own once resolved.
		const written = link?.getAttribute('href')?.trim() ?? '';
		if (!link || !/^(https?:|mailto:|\/\/)/i.test(written)) return;
		e.preventDefault();
		inBackground(this.#ask('ui/open-link', { url: link.href }));
	};

	/**
	 * Starts the exchange: `ready` prepares the page once the reader's theme and language are known, and then the chat
	 * app says what the tool answered.
	 */
	async start(ready: () => Promise<void>) {
		addEventListener('message', (e: MessageEvent) => {
			const m = e.data as (Message & { jsonrpc?: string }) | undefined;
			if (e.source === parent && m?.jsonrpc === '2.0') this.#receive(m);
		});
		addEventListener('click', this.#openLink, true);
		const { hostContext, hostCapabilities } = await this.#ask<{
			hostContext?: HostContext;
			hostCapabilities?: { downloadFile?: object };
		}>('ui/initialize', {
			protocolVersion: PROTOCOL,
			appInfo: { name: 'arbitrary-ui', version: '1' },
			appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] }
		});
		this.#saves = !!hostCapabilities?.downloadFile;
		if (hostContext) this.#context(hostContext);
		new ResizeObserver(this.#sendSize).observe(document.body);
		let filled = false;
		new MutationObserver(() => {
			const now = !!maximized();
			if (now === filled) return;
			filled = now;
			if (!now && !this.#filledByPart) return this.#sendSize();
			this.#filledByPart = now && this.#mode === 'inline';
			inBackground(this.fill(now));
		}).observe(document.body, { childList: true });
		await ready();
		this.#post({ method: 'ui/notifications/initialized', params: {} });
	}
}
