// Makes up lines for the landing page's live log: what a Node service logs with pino, one JSON
// object per line, as packages/examples/src/logs-and-formats/json-lines.log has them.

/** Holds the demo tab's id: not an example's. */
export const LIVE = 'live-log';

const ROUTES = [
	['GET', '/api/orders'],
	['GET', '/api/orders/:id'],
	['POST', '/api/orders'],
	['GET', '/api/cart'],
	['PUT', '/api/cart'],
	['GET', '/api/products'],
	['POST', '/api/login'],
	['GET', '/health']
] as const;

const FAILURES = [
	{
		status: 404,
		level: 40,
		msg: 'not found'
	},
	{
		status: 409,
		level: 40,
		msg: 'order already paid'
	},
	{
		status: 500,
		level: 50,
		msg: 'database timeout'
	},
	{
		status: 502,
		level: 50,
		msg: 'payment provider unavailable'
	}
] as const;

let seq = 0;

/** Builds one request's line at `time`; `random` in [0, 1), as Math.random. */
export function logLine(time: number, random: () => number = Math.random) {
	const [method, path] = ROUTES[Math.floor(random() ** 1.6 * ROUTES.length)];
	const failure =
		random() < 0.08
			? FAILURES[Math.floor(random() * FAILURES.length)]
			: undefined;
	const url = path.replace(':id', String(5000 + Math.floor(random() * 300)));
	return JSON.stringify({
		level: failure?.level ?? 30,
		time,
		pid: 4711,
		hostname: 'api-7c9f',
		reqId: `req-${(seq++).toString(36)}`,
		msg: failure?.msg ?? 'request completed',
		url,
		method,
		statusCode: failure?.status ?? (method === 'POST' ? 201 : 200),
		responseTime: Math.round(8 + random() ** 3 * (failure ? 3000 : 400))
	});
}

/** Returns the last `count` lines up to `now`, a few seconds apart. */
export function backlog(now: number, count: number) {
	return Array.from({ length: count }, (_, i) =>
		logLine(now - (count - i) * 2500 - Math.floor(Math.random() * 2000))
	);
}
