/** Boots an iPhone simulator and opens its Safari to WebDriver. Needs a Mac with Xcode. */
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { driverReady, startSession, type Session } from '../lib/webdriver.ts';

const exec = promisify(execFile);

/** Runs `xcrun simctl`, and gives what it printed. A phone just booted takes minutes over anything. */
export const simctl = async (args: string[], timeout = 180_000) =>
	(await exec('xcrun', ['simctl', ...args], { timeout })).stdout;

/** Describes what `simctl list devices available -j` prints, as far as it is read here. */
export type DeviceList = {
	devices: Record<string, { udid: string; name: string }[]>;
};

/**
 * Picks the plain iPhone ("iPhone 17") with the newest iOS, the newest model where there are more;
 * any other iPhone where that iOS has no plain one.
 */
export function pickIphone({ devices }: DeviceList) {
	const newest = Object.entries(devices)
		.map(([runtime, list]) => ({
			ios: runtime.match(/\.iOS-([\d-]+)$/)?.[1].replaceAll('-', '.'),
			iphones: list
				.filter((d) => d.name.startsWith('iPhone'))
				.sort((a, b) => byNumber(b.name, a.name))
		}))
		.filter((r) => r.ios !== undefined && r.iphones.length > 0)
		.sort((a, b) => byNumber(b.ios!, a.ios!))[0];
	if (!newest) throw new Error('This Mac has no iPhone simulator.');
	const { udid, name } =
		newest.iphones.find((d) => /^iPhone \d+$/.test(d.name))
		?? newest.iphones[0];
	return { udid, name, ios: newest.ios! };
}

const byNumber = (a: string, b: string) =>
	a.localeCompare(b, 'en', { numeric: true });

/** Boots the simulator, and waits until its first start's data migration is over (minutes). */
export async function boot(udid: string) {
	await simctl(['boot', udid], 120_000);
	await simctl(['bootstatus', udid, '-b'], 600_000);
	await settled(udid);
}

/**
 * Hides Safari's first-run tips, which would lie over the page, again and again until the phone does
 * it promptly: its first start goes on for minutes after bootstatus says it is over, and until then a
 * tap or a session runs into its time limit. Gives up waiting after six minutes, and the checks tell.
 */
async function settled(udid: string) {
	const hideTips = ['spawn', udid, 'defaults', 'write', '-g'].concat(
		'com.apple.TipKit.HideAllTips',
		'-bool',
		'true'
	);
	const start = Date.now();
	for (let took = Infinity; took > 3000 && Date.now() - start < 360_000;) {
		const asked = Date.now();
		await simctl(hideTips).catch((e: unknown) => console.warn(String(e)));
		took = Date.now() - asked;
		console.log(`The phone took ${took} ms to set a preference`);
	}
}

/**
 * Tells whether the session failed because safaridriver sees no simulator with iOS 27, which no wait
 * mends: https://github.com/joyvuu-dave/comeals-monorepo/issues/330. With an older iOS it is a fault.
 */
export const driverMissesIos = (ios: string, e: unknown) =>
	parseInt(ios) >= 27 && String(e).includes('Could not find any session hosts');

/** Sets how often a session is tried: on a simulator just booted, safaridriver may not find Safari. */
const TRIES = 4;
const DRIVER = 'http://127.0.0.1:4444';

/**
 * Runs `use` with the simulator's Safari, then ends the session and the driver. Only opening the
 * session is tried again, never what `use` does.
 */
export async function withPhoneSafari<T>(
	udid: string,
	use: (safari: Session) => Promise<T>
): Promise<T> {
	const { safari, stop } = await openSafari(udid);
	try {
		return await use(safari);
	} finally {
		await safari.close().catch((e: unknown) => console.warn(String(e)));
		stop();
	}
}

async function openSafari(udid: string) {
	for (let n = 1; ; n++) {
		// safaridriver looks for a Safari that runs. A failure here is the simulator still settling.
		await simctl(['launch', udid, 'com.apple.mobilesafari']).catch(() => {});
		const driver = spawn('safaridriver', ['-p', new URL(DRIVER).port], {
			stdio: 'inherit'
		});
		const stop = () => void driver.kill();
		try {
			for (let s = 0; !(await driverReady(DRIVER)); s++) {
				if (s > 90 || driver.exitCode !== null)
					throw new Error('safaridriver did not start.');
				await sleep(1000);
			}
			const safari = await startSession(DRIVER, {
				browserName: 'safari',
				platformName: 'iOS',
				'safari:useSimulator': true,
				'safari:deviceUDID': udid
			});
			return { safari, stop };
		} catch (e) {
			stop();
			if (n === TRIES) throw e;
			console.warn(`No session yet (${n} of ${TRIES}): ${String(e)}`);
			await sleep(10_000);
		}
	}
}
