import { onTestFinished } from 'vitest';
import { cdp } from 'vitest/browser';

/**
 * Gives the test a finger for its pointer, as a phone has (`(pointer: coarse)`, no hover), until it
 * finishes. What a component read of the pointer as it mounted stays.
 */
export async function touchScreen(): Promise<void> {
	const touch = (enabled: boolean) =>
		cdp().send('Emulation.setTouchEmulationEnabled', { enabled });
	await touch(true);
	onTestFinished(async () => void (await touch(false)));
}
