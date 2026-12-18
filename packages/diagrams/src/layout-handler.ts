// Answers layout requests one message each, the same in the worker (layout.worker.ts) and on the
// page where a host refuses workers.
import type { Handler } from '@arbitrary-ui/viewer/render/worker-channel';
import { runLayout, type LayoutRequest, type LayoutResult } from './dagre-run';

export interface LayoutMessage {
	id: number;
	request: LayoutRequest;
}

export interface LayoutReply {
	id: number;
	result: LayoutResult;
}

/** Lays out each request it is sent, replying with the request's id. */
export const layoutHandler: Handler<LayoutMessage, LayoutReply> =
	(reply) => (m) =>
		reply({ id: m.id, result: runLayout(m.request) });
