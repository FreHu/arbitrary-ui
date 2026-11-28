// Picks the aui file that keeps a comparison's rules, among those in the compared files' folders, and
// remembers it for that set of files: one file can keep the rules of many comparisons.
import * as vscode from 'vscode';
import { rulesFileNames } from '@arbitrary-ui/core/input/rules-files';
import { auiOwner, isAuiFile } from '@arbitrary-ui/core/input/sidecar';
import { fileName } from './files';

/** Names the workspace state that maps a set of compared files to its rules file. */
const REMEMBERED = 'arbitraryUi.comparisonRules';

/** Gives the rules file remembered for the set of compared files `key`, if any. */
export function rememberedRules(
	state: vscode.Memento,
	key: string
): vscode.Uri | undefined {
	const at = state.get<Record<string, string>>(REMEMBERED, {})[key];
	return at ? vscode.Uri.parse(at) : undefined;
}

/** Remembers `uri` as the rules file of the set of compared files `key`. */
export function rememberRules(
	state: vscode.Memento,
	key: string,
	uri: vscode.Uri
): Thenable<void> {
	return state.update(REMEMBERED, {
		...state.get<Record<string, string>>(REMEMBERED, {}),
		[key]: uri.toString()
	});
}

const textAt = async (uri: vscode.Uri) => {
	try {
		return new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
	} catch {
		return undefined;
	}
};

/** Lists the files in the folders of `files` that can keep a comparison's rules. */
async function candidates(files: vscode.Uri[]): Promise<vscode.Uri[]> {
	const dirs = [
		...new Map(
			files.map((f) => {
				const dir = vscode.Uri.joinPath(f, '..');
				return [dir.toString(), dir] as const;
			})
		).values()
	];
	const found = await Promise.all(
		dirs.map(async (dir) => {
			const entries = await Promise.resolve(
				vscode.workspace.fs.readDirectory(dir)
			).catch(() => []);
			const names = entries
				.filter(([, type]) => type === vscode.FileType.File)
				.map(([name]) => name);
			const rules = await rulesFileNames(names, (n) =>
				textAt(vscode.Uri.joinPath(dir, n))
			);
			return rules.map((n) => vscode.Uri.joinPath(dir, n));
		})
	);
	return found.flat();
}

/**
 * Asks which aui file keeps the rules of the compared `files`: one already holding rules in their
 * folders, or a new one. Gives none when the question was dismissed or the new name can't be one.
 */
export async function pickRulesFile(
	files: vscode.Uri[]
): Promise<vscode.Uri | undefined> {
	const found = await candidates(files);
	const picked = await vscode.window.showQuickPick(
		[
			...found.map((uri) => ({
				label: fileName(uri),
				description: vscode.workspace.asRelativePath(
					vscode.Uri.joinPath(uri, '..')
				),
				uri
			})),
			{ label: vscode.l10n.t('New file…'), uri: undefined }
		],
		{
			placeHolder: vscode.l10n.t(
				'Which aui file keeps the rules for these files?'
			)
		}
	);
	if (!picked) return undefined;
	if (picked.uri) return picked.uri;
	const uri = await vscode.window.showSaveDialog({
		defaultUri: vscode.Uri.joinPath(files[0], '..', 'comparison.aui.json'),
		filters: { JSON: ['json'] }
	});
	if (!uri) return undefined;
	const name = fileName(uri);
	const owner = auiOwner(name, files.map(fileName));
	if (!isAuiFile(name) || owner) {
		vscode.window.showWarningMessage(
			owner
				? vscode.l10n.t(
						"Arbitrary UI: {name} is {data}'s own aui file; the rules of files compared together go in another.",
						{ name, data: owner }
					)
				: vscode.l10n.t(
						"Arbitrary UI: {name} isn't an aui file. Pick a name ending in .aui.json.",
						{ name }
					)
		);
		return undefined;
	}
	return uri;
}
