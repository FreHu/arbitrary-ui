import { describe, expect, it, vi } from 'vitest';
import { WorkerChannel } from './worker-channel';
import EchoWorker from './worker-channel.test.worker?worker&inline';
import { echo, type EchoIn, type EchoOut } from './worker-channel.test.worker';

function channel(worker: () => Worker = () => new EchoWorker()) {
	const replies: EchoOut[] = [];
	const lost = vi.fn();
	const c = new WorkerChannel<EchoIn, EchoOut>({
		worker,
		handler: echo,
		onReply: (m) => replies.push(m),
		onLost: lost
	});
	return {
		c,
		replies,
		lost
	};
}

describe('WorkerChannel', () => {
	it('runs the work in a worker', async () => {
		const { c, replies } = channel();
		c.send({ n: 2 });
		c.send({ n: 5 });
		await vi.waitFor(() => expect(replies).toHaveLength(2));
		expect(replies).toEqual([
			{ n: 4, inWorker: true },
			{ n: 10, inWorker: true }
		]);
		expect(c.onPage).toBe(false);
		c.destroy();
	});

	it('runs the same work on the page when no worker can start', async () => {
		const { c, replies } = channel(() => {
			throw new DOMException('refused', 'SecurityError');
		});
		c.send({ n: 3 });
		await vi.waitFor(() =>
			expect(replies).toEqual([{ n: 6, inWorker: false }])
		);
		expect(c.onPage).toBe(true);
	});

	it('sends again on the page what a worker that failed to load was sent', async () => {
		const { c, replies, lost } = channel(
			() => new Worker('data:text/javascript,throw new Error("no")')
		);
		c.send({ n: 1 });
		c.send({ n: 7 });
		await vi.waitFor(() => expect(replies).toHaveLength(2));
		expect(replies.map((r) => r.n)).toEqual([2, 14]);
		expect(c.onPage).toBe(true);
		expect(lost).not.toHaveBeenCalled();
	});

	it('drops the work under way on restart', async () => {
		for (const make of [
			() => new EchoWorker(),
			() => {
				throw new Error('no worker');
			}
		]) {
			const { c, replies } = channel(make);
			c.send({ n: 1, wait: 50 });
			c.restart();
			c.send({ n: 9 });
			await vi.waitFor(() => expect(replies).toHaveLength(1));
			await new Promise((r) => setTimeout(r, 100));
			expect(replies.map((r) => r.n)).toEqual([18]);
			c.destroy();
		}
	});

	it('without a page handler, work no worker can do is lost, not run on the page', async () => {
		const lost = vi.fn();
		const replies: EchoOut[] = [];
		const c = new WorkerChannel<EchoIn, EchoOut>({
			worker: () => {
				throw new DOMException('refused', 'SecurityError');
			},
			onReply: (m) => replies.push(m),
			onLost: lost
		});
		c.send({ n: 1 });
		expect(lost).toHaveBeenCalledOnce();
		expect(replies).toEqual([]);
	});

	it('moves to the page when told, and stays there', async () => {
		const { c, replies } = channel();
		c.toPage();
		c.send({ n: 4 });
		await vi.waitFor(() =>
			expect(replies).toEqual([{ n: 8, inWorker: false }])
		);
		expect(c.onPage).toBe(true);
	});

	it('hands a buffer over instead of copying it', async () => {
		const { c, replies } = channel();
		const buffer = new ArrayBuffer(1024);
		c.send({ n: 1, buffer }, [buffer]);
		expect(buffer.byteLength).toBe(0);
		await vi.waitFor(() => expect(replies).toHaveLength(1));
		expect(replies[0].bytes).toBe(1024);
		c.destroy();
	});
});
