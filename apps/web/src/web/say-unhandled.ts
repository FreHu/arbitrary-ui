import { sayFailure } from '@arbitrary-ui/viewer/render/in-background';

/**
 * Makes a failure nothing handled (a save, an export, a folder that won't list) say so instead of a
 * click doing nothing. A net under the specific messages, not a replacement for them. Returns what
 * stops it.
 */
export function sayUnhandledFailures(): () => void {
	const said = (e: PromiseRejectionEvent) => {
		const r: unknown = e.reason;
		// Monaco's cancelled work and aborted fetches aren't failures.
		if (
			r instanceof Error
			&& (r.name === 'Canceled' || r.name === 'AbortError')
		)
			return;
		sayFailure(r);
	};
	window.addEventListener('unhandledrejection', said);
	return () => window.removeEventListener('unhandledrejection', said);
}
