// The webview's line to the extension: VS Code's API, which a page may take only once.
import type { LogLevel, PanelState, ToHost } from '../protocol';

declare function acquireVsCodeApi(): {
	postMessage(message: ToHost): void;
	setState(state: PanelState): void;
};

export const host = acquireVsCodeApi();

/** Writes `message` to the extension's log (Output → Arbitrary UI), by the panel it comes from. */
export function logToHost(message: string, level: LogLevel = 'debug') {
	host.postMessage({ type: 'log', level, message });
}
