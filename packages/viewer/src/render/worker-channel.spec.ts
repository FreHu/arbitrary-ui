import { describe, expect, it, vi } from 'vitest';
import { WorkerChannel } from './worker-channel';
import type { EchoIn, EchoOut } from './worker-channel.test.worker';

describe('WorkerChannel without a worker', () => {
	it('without a page handler, work no worker can do is lost, not run on the page', () => {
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
});
