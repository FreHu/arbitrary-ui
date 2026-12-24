/**
 * Drives a browser over W3C WebDriver with nothing but fetch: only the commands the iPhone check
 * uses. Playwright can't drive Safari itself, and safaridriver, which can, comes with macOS.
 */

/** Runs one command and gives its value; throws with WebDriver's own reason. */
async function send(
	method: string,
	url: string,
	body?: unknown,
	timeout = 120_000
): Promise<unknown> {
	const res = await fetch(url, {
		method,
		signal: AbortSignal.timeout(timeout),
		...(body !== undefined && {
			headers: { 'Content-Type': 'application/json; charset=utf-8' },
			body: JSON.stringify(body)
		})
	});
	const { value } = (await res.json()) as { value: unknown };
	if (!res.ok) {
		const { error, message } = value as { error: string; message: string };
		throw new Error(`${method} ${new URL(url).pathname}: ${error}: ${message}`);
	}
	return value;
}

/** Says whether the driver at `server` takes a new session. */
export async function driverReady(server: string): Promise<boolean> {
	try {
		const status = await send('GET', `${server}/status`, undefined, 2000);
		return (status as { ready: boolean }).ready;
	} catch {
		return false;
	}
}

export type Session = Awaited<ReturnType<typeof startSession>>;

/** Opens a session with a browser that has the `capabilities`, through the driver at `server`. */
export async function startSession(
	server: string,
	capabilities: Record<string, unknown>,
	timeout = 120_000
) {
	const made = (await send(
		'POST',
		`${server}/session`,
		{ capabilities: { alwaysMatch: capabilities } },
		timeout
	)) as { sessionId: string; capabilities: Record<string, unknown> };
	const session = `${server}/session/${made.sessionId}`;
	return {
		capabilities: made.capabilities,
		goto: async (url: string) => {
			await send('POST', `${session}/url`, { url });
		},
		/** Runs `fn` in the page: its source is sent alone, so it reaches nothing outside itself. */
		run: async <A extends unknown[], T>(
			fn: (...args: A) => T,
			...args: A
		): Promise<T> =>
			(await send('POST', `${session}/execute/sync`, {
				script: `return (${fn})(...arguments);`,
				args
			})) as T,
		close: async () => {
			await send('DELETE', session);
		}
	};
}
