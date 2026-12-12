// The extension's log: Output → Arbitrary UI, and a file in VS Code's logs folder. VS Code adds the
// time and the level to each line; "Developer: Set Log Level…" picks which levels are kept.
import * as vscode from 'vscode';
import type { LogLevel } from './protocol';

let channel: vscode.LogOutputChannel | undefined;

/** Opens the log as the extension activates: what's logged before is dropped. */
export function startLog(context: vscode.ExtensionContext) {
	channel = vscode.window.createOutputChannel('Arbitrary UI', { log: true });
	context.subscriptions.push(channel);
}

/** Writes `message` to the log at `level`: `debug` for what only tracing a problem needs. */
export function log(message: string, level: LogLevel = 'info') {
	channel?.[level](message);
}
