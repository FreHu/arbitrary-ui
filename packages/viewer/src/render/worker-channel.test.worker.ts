// Runs as a worker for worker-channel's spec: doubles numbers, after `wait` ms if asked, and says where
// it ran and how long a sent buffer was.
import { serve, type Handler } from './worker-channel';

export type EchoIn = { n: number; wait?: number; buffer?: ArrayBuffer };
export type EchoOut = { n: number; inWorker: boolean; bytes?: number };

export const echo: Handler<EchoIn, EchoOut> = (reply) => async (m) => {
	if (m.wait) await new Promise((r) => setTimeout(r, m.wait));
	reply({
		n: m.n * 2,
		inWorker: typeof window === 'undefined',
		bytes: m.buffer?.byteLength
	});
};

if (typeof window === 'undefined') serve(echo);
