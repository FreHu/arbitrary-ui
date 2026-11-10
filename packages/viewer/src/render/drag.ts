/**
 * Follows a pointer from `down` until it lifts or is cancelled: `move` gets how far it has
 * gone sideways, in px. The handle captures the pointer, so the drag goes on outside it.
 */
export function followPointer(
	down: PointerEvent,
	move: (dx: number) => void,
	end: () => void
) {
	const handle = down.currentTarget as HTMLElement;
	const x0 = down.clientX;
	const onMove = (m: PointerEvent) => move(m.clientX - x0);
	const onEnd = () => {
		handle.removeEventListener('pointermove', onMove);
		handle.removeEventListener('pointerup', onEnd);
		handle.removeEventListener('pointercancel', onEnd);
		end();
	};
	handle.setPointerCapture(down.pointerId);
	handle.addEventListener('pointermove', onMove);
	handle.addEventListener('pointerup', onEnd);
	handle.addEventListener('pointercancel', onEnd);
}
