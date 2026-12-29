import { onTestFinished } from 'vitest';
import { useSaver } from './download';

/** Takes what the page saves until the test ends, and gives the latest file. */
export function watchSaves(): () => Blob | undefined {
	let saved: Blob | undefined;
	onTestFinished(
		useSaver((_, data) => {
			saved = data;
			return Promise.resolve('saved');
		})
	);
	return () => saved;
}
