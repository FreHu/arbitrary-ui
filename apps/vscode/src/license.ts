/**
 * Shows the license the extension runs under, in the status bar while a preview is open: "Arbitrary
 * UI · Free", or the company a license key names. The key is the `arbitraryUi.licenseKey` setting,
 * which a company can deploy with its VS Code settings. It is checked here, in the extension host,
 * offline (core's checkLicenseKey): a fork of VS Code on an older Chromium may lack Ed25519 in its
 * webviews, and the preview needs nothing from the key.
 */
import * as vscode from 'vscode';
import {
	checkLicenseKey,
	licensedTo,
	type LicenseCheck
} from '@arbitrary-ui/core/license/key';

/** Says what the key in the setting is, and what a click on the badge does about it. */
function tooltipOf(c: LicenseCheck | undefined): string {
	if (!c)
		return vscode.l10n.t(
			'Free for personal use and for companies under 100 people and $1M revenue. Click to enter a license key.'
		);
	if (c.valid)
		return vscode.l10n.t('Licensed to {licensee} until {date}.', {
			licensee: c.license.licensee,
			date: c.license.expires
		});
	if (c.reason === 'expired' && c.license)
		return vscode.l10n.t(
			"The license key for {licensee} expired on {date}. Click to enter this year's key.",
			{ licensee: c.license.licensee, date: c.license.expires }
		);
	return vscode.l10n.t(
		"The license key in the settings doesn't check out. Click to paste it again, whole."
	);
}

export class LicenseBadge implements vscode.Disposable {
	private readonly item = vscode.window.createStatusBarItem(
		'arbitraryUi.license',
		vscode.StatusBarAlignment.Right,
		100
	);
	private check: LicenseCheck | undefined;
	private checking = 0;

	constructor() {
		this.item.name = vscode.l10n.t('Arbitrary UI license');
		this.item.command = {
			title: vscode.l10n.t('Arbitrary UI license'),
			command: 'workbench.action.openSettings',
			arguments: ['arbitraryUi.licenseKey']
		};
		this.render();
	}

	/** Reads the setting again and checks the key in it. */
	async recheck() {
		const run = ++this.checking;
		const key = vscode.workspace
			.getConfiguration('arbitraryUi')
			.get<string>('licenseKey', '')
			.trim();
		const check = key ? await checkLicenseKey(key) : undefined;
		if (run !== this.checking) return;
		this.check = check;
		this.render();
	}

	/** Shows the badge while a preview is open, hides it otherwise. */
	shown(open: boolean) {
		if (open) this.item.show();
		else this.item.hide();
	}

	private render() {
		const c = this.check;
		const licensee = licensedTo(c);
		this.item.text = licensee
			? vscode.l10n.t('Arbitrary UI · {licensee}', { licensee })
			: vscode.l10n.t('Arbitrary UI · Free');
		this.item.tooltip = tooltipOf(c);
	}

	dispose() {
		this.item.dispose();
	}
}
