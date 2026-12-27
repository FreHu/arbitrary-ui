// Checks a sound file's quality, from its bytes to its verdict: the page reads and decodes (the
// browser decodes off the main thread), a worker analyzes (quality-work.ts). An MP3 too long to
// hold decoded is decoded a slice at a time; another format that long isn't checked.
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { WorkerChannel } from '@arbitrary-ui/viewer/render/worker-channel';
import { soundFormat, type SoundFormat } from '../infer/sound-format';
import {
	verdict,
	type QualityAnalysis,
	type QualitySetup,
	type Verdict
} from '../infer/quality';
import { qualityWork, type QualityIn, type QualityOut } from './quality-work';
import QualityWorker from './quality.worker?worker&inline';

export type QualityPhase =
	| 'idle'
	| 'reading'
	| 'decoding'
	| 'analyzing'
	| 'done'
	| 'failed'
	| 'tooLong';

/**
 * Says why a check failed: its bytes couldn't be read (not in the folder, a read error), the browser
 * couldn't decode them, or the analysis was lost (a bug or a crashed worker, which the reader is told
 * as a failed decode).
 */
export interface QualityFailure {
	why: 'read' | 'decode' | 'analysis';
	reason?: string;
}

const failureOf = (why: QualityFailure['why'], e?: unknown): QualityFailure =>
	e === undefined ? { why } : { why, reason: messageOf(e) };

export interface QualityResult {
	format: SoundFormat;
	analysis: QualityAnalysis;
	verdict: Verdict;
}

/** Sets the picture's rows: frequency from 0 to the file's Nyquist frequency. */
export const PICTURE_ROWS = 256;

/** Returns the picture's width for a box `cssWidth` wide (800 before it is laid out): its device pixels, 320 to 2400. */
export function pictureWidth(cssWidth: number | undefined): number {
	const width = Math.round((cssWidth ?? 800) * (devicePixelRatio || 1));
	return Math.max(320, Math.min(2400, width));
}
/** Sets the MP3 slice decoded at a time: about 3 minutes at 320 kbps, 70 MB decoded. */
const SLICE = 8 * 1024 * 1024;

/**
 * Returns what decoding may take: an eighth of the device's memory as the browser reports it (Chrome
 * reports up to 8 GB; elsewhere 4 is assumed), so 1 GB on most computers.
 */
function memoryBudget(): number {
	const gb = (navigator as { deviceMemory?: number }).deviceMemory ?? 4;
	return (gb / 8) * 2 ** 30;
}

const decodeAt = (bytes: ArrayBuffer, rate: number) =>
	new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes);

export class QualityCheck {
	phase = $state<QualityPhase>('idle');
	/** Holds the progress of the analysis, 0 to 1. */
	progress = $state(0);
	result = $state.raw<QualityResult>();
	/** Holds what decoding would have taken, when it was too much. */
	needed = $state(0);
	/** Holds why it failed, when it did. */
	failure = $state.raw<QualityFailure>();

	#channel: WorkerChannel<QualityIn, QualityOut>;
	#run = 0;
	#format?: SoundFormat;
	#total = 0;
	#analyzed = 0;
	#waiting?: { samples: number; go: () => void };

	constructor() {
		this.#channel = new WorkerChannel({
			worker: () => new QualityWorker(),
			handler: qualityWork,
			onReply: (m) => this.#reply(m),
			// The browser logs the worker's own error; this names the check it cost.
			onLost: () => {
				console.error('Sound quality check: its analysis was lost.');
				this.#fail(failureOf('analysis'));
				this.#settled();
			}
		});
	}

	/** Checks the sound `read` gives; `width` is the picture's, in pixels. Resolves once it is through. */
	async run(read: () => Promise<ArrayBuffer>, width: number) {
		const run = this.#start();
		const stale = () => run !== this.#run;
		let bytes: Uint8Array;
		try {
			bytes = new Uint8Array(await read());
		} catch (e) {
			if (!stale()) this.#fail(failureOf('read', e));
			return;
		}
		if (stale()) return;
		const format = (this.#format = soundFormat(bytes));
		const rate = format.sampleRate ?? 48000;
		const channels = format.channels ?? 2;
		// Unknown length: as long as the file would be at 128 kbps, which most lossy files exceed.
		const seconds =
			format.duration ?? (bytes.length * 8) / ((format.kbps ?? 128) * 1000);
		const decoded = seconds * rate * channels * 4;
		const sliced = decoded > memoryBudget();
		if (sliced && format.codec !== 'MP3') {
			this.needed = decoded;
			this.phase = 'tooLong';
			return;
		}
		this.phase = 'decoding';
		const setup = {
			sampleRate: rate,
			channels,
			width,
			height: PICTURE_ROWS,
			bitDepth: format.bitDepth
		};
		try {
			if (!sliced) {
				const buf = await decodeAt(bytes.buffer as ArrayBuffer, rate);
				if (stale()) return;
				this.#begin({
					...setup,
					channels: buf.numberOfChannels,
					length: buf.length
				});
				this.#feed(
					Array.from({ length: buf.numberOfChannels }, (_, c) =>
						buf.getChannelData(c)
					)
				);
			} else {
				this.#begin({ ...setup, length: Math.round(seconds * rate) });
				let fed = 0;
				for (let at = 0; at < bytes.length; at += SLICE) {
					const buf = await decodeAt(bytes.slice(at, at + SLICE).buffer, rate);
					if (stale()) return;
					// One slice analyzed while the next decodes: no more held at once.
					await this.#analyzedUpTo(fed);
					if (stale()) return;
					fed += buf.length;
					this.#feed(
						Array.from({ length: buf.numberOfChannels }, (_, c) =>
							buf.getChannelData(c)
						)
					);
				}
				this.#total = fed;
			}
			const settled = new Promise<void>((go) => (this.#settle = go));
			this.#channel.send({ type: 'finish' });
			await settled;
		} catch (e) {
			if (!stale()) this.#fail(failureOf('decode', e));
		}
	}

	#fail(failure: QualityFailure) {
		this.failure = failure;
		this.phase = 'failed';
	}

	cancel() {
		this.#start();
		this.phase = 'idle';
	}

	/** Ends `run`'s wait: the check finished, failed, or was dropped. */
	#settle?: () => void;
	#settled() {
		this.#settle?.();
		this.#settle = undefined;
	}

	destroy() {
		this.#run++;
		this.#channel.destroy();
	}

	#start(): number {
		this.#channel.restart();
		this.#settled();
		this.#waiting?.go();
		this.#waiting = undefined;
		this.phase = 'reading';
		this.progress = 0;
		this.result = undefined;
		this.failure = undefined;
		this.#analyzed = 0;
		return ++this.#run;
	}

	#begin(setup: QualitySetup) {
		this.#total = setup.length;
		this.#channel.send({ type: 'start', setup });
		this.phase = 'analyzing';
	}

	/** Hands the samples over, not copies; a copy where the browser won't let them go. */
	#feed(channels: Float32Array[]) {
		try {
			this.#channel.send(
				{ type: 'feed', channels },
				channels.map((c) => c.buffer)
			);
		} catch {
			const copies = channels.map((c) => c.slice());
			this.#channel.send(
				{ type: 'feed', channels: copies },
				copies.map((c) => c.buffer)
			);
		}
	}

	#analyzedUpTo(samples: number): Promise<void> {
		if (this.#analyzed >= samples) return Promise.resolve();
		return new Promise((go) => (this.#waiting = { samples, go }));
	}

	#reply(m: QualityOut) {
		if (m.type === 'progress') {
			this.#analyzed = m.samples;
			this.progress = this.#total ? Math.min(1, m.samples / this.#total) : 0;
			if (this.#waiting && m.samples >= this.#waiting.samples) {
				this.#waiting.go();
				this.#waiting = undefined;
			}
			return;
		}
		const format = this.#format!;
		this.result = {
			format,
			analysis: m.analysis,
			verdict: verdict(format, m.analysis)
		};
		this.progress = 1;
		this.phase = 'done';
		this.#settled();
	}
}
