/** Boots an iPhone simulator and opens its Safari to WebDriver. Needs a Mac with Xcode. */
import { execFile, spawn } from 'node:child_process';
import { cpus, loadavg } from 'node:os';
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
	await settled();
	// Safari's first-run tips would lie over the page. Without this they may, which a picture shows.
	await simctl(
		['spawn', udid, 'defaults', 'write', '-g'].concat(
			'com.apple.TipKit.HideAllTips',
			'-bool',
			'true'
		)
	).catch((e: unknown) => console.warn(String(e)));
}

/**
 * Waits until the Mac is no longer busy with the phone's first start, which goes on for minutes after
 * bootstatus says it is over: until then a tap or a session runs into its time limit. Gives up
 * waiting after six minutes, and the checks tell.
 */
async function settled() {
	const start = Date.now();
	const seconds = () => Math.round((Date.now() - start) / 1000);
	while (loadavg()[0] > cpus().length * 2 && seconds() < 360) await sleep(5000);
	console.log(
		`Settled after ${seconds()} s, at load ${loadavg()[0].toFixed(1)}`
	);
}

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
