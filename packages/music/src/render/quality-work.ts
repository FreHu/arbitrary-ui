// Does the quality check's work, the same in its worker (quality.worker.ts) and on the page when
// there is none: decoded samples in, chunk by chunk, what they show out. Imports no UI, so the
// worker's inline bundle stays small.
import type { Handler } from '@arbitrary-ui/viewer/render/worker-channel';
import {
	QualityMeter,
	type QualityAnalysis,
	type QualitySetup
} from '../infer/quality';

export type QualityIn =
	| { type: 'start'; setup: QualitySetup }
	| { type: 'feed'; channels: Float32Array[] }
	| { type: 'finish' };

export type QualityOut =
	| { type: 'progress'; samples: number }
	| { type: 'done'; analysis: QualityAnalysis };

/** Sets the samples read between replies: a progress step, and on the page a pause to draw it. */
const STEP = 1 << 20;

export const qualityWork: Handler<QualityIn, QualityOut> = (reply, signal) => {
	let meter: QualityMeter | undefined;
	let samples = 0;
	// Messages wait their turn: a feed's steps pause between them.
	let queue = Promise.resolve();
	const handle = async (m: QualityIn) => {
		if (m.type === 'start') {
			meter = new QualityMeter(m.setup);
			samples = 0;
		} else if (m.type === 'feed' && meter) {
			const n = m.channels[0]?.length ?? 0;
			for (let at = 0; at < n; at += STEP) {
				if (signal.aborted) return;
				meter.feed(
					m.channels.map((c) => c.subarray(at, Math.min(n, at + STEP)))
				);
				samples += Math.min(STEP, n - at);
				reply({ type: 'progress', samples });
				await new Promise((r) => setTimeout(r));
			}
		} else if (m.type === 'finish' && meter) {
			const analysis = meter.finish();
			reply({ type: 'done', analysis }, [
				analysis.image.buffer,
				analysis.spectrum.buffer
			]);
		}
	};
	return (m) => (queue = queue.then(() => handle(m)));
};
