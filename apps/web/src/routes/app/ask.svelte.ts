// Asks the reader in the app's own dialogs rather than the browser's: themed, one question at a time,
// and closing one never gives the window its focus back, which would list the open folder again. A yes
// or no goes through `ask` (AskDialog), a name through `askName` (NameDialog), a text to paste through
// `askPaste` (PasteDialog).
import { t } from '@arbitrary-ui/core/i18n/language.svelte';

/** Describes a question answered by doing what it asks about, or not. */
export interface Question {
	/** Names what would be done. */
	title: string;
	/** Says what happens then. */
	body: string;
	/** Words the button that does it, a verb. */
	yes: string;
	/** Words the one that doesn't, where that is more than Cancel. */
	no?: string;
	/** Words a second way to go on, beside `yes`; only askEither tells it from it. */
	other?: string;
	/** Marks what can't be taken back: its button is red. */
	danger?: boolean;
}

/** Names an answer: go on, don't, or go on the question's other way. */
export type Answer = boolean | 'other';

/** Holds the question open, which AskDialog shows. */
export const asked = $state<{
	current?: Question & { answer(answer: Answer): void };
}>({});

/** Asks `question`; resolves true where the reader goes on, false for Cancel or Escape. */
export const ask = async (question: Omit<Question, 'other'>) =>
	(await askEither(question)) === true;

/** Asks `question`, which may have two ways to go on; resolves false for Cancel or Escape. */
export function askEither(question: Question): Promise<Answer> {
	// A question still open is a no: only one shows.
	asked.current?.answer(false);
	return new Promise((resolve) => {
		asked.current = {
			...question,
			answer(answer) {
				asked.current = undefined;
				resolve(answer);
			}
		};
	});
}

/** Asks whether to delete what `message` names. */
export const askToDelete = (message: string) =>
	ask({
		title: t('folders.deleteTitle'),
		body: message,
		yes: t('folders.deleteNow'),
		danger: true
	});

/**
 * Asks what to do with the changes to `file` that aren't saved, before something else takes its place;
 * resolves true to save them, 'other' to drop them, false to stay.
 */
export const askToSave = (file: string) =>
	askEither({
		title: t('app.saveFirstTitle', { file }),
		body: t('app.saveFirst'),
		yes: t('common.save'),
		other: t('app.saveFirstNot')
	});

/** Describes a question for a name. */
export interface NameQuestion {
	/** Says what is named: the dialog's heading, and its field's name. */
	title: string;
	/** Words the button that uses the name, a verb: "Create file". */
	yes: string;
	/** Holds the name to start from. */
	typed: string;
	/** Tells how much of `typed` starts picked, from its beginning. */
	picked: number;
	/** Uses the name; resolves to what is wrong with it, said under the field, or undefined once it is used. */
	use(name: string): Promise<string | undefined>;
}

/** Holds the name being asked for, which NameDialog shows. */
export const nameAsked = $state<{
	current?: NameQuestion & { close(): void };
}>({});

/** Asks for a name until one is used or the reader gives up. */
export function askName(question: NameQuestion): Promise<void> {
	nameAsked.current?.close();
	return new Promise((resolve) => {
		nameAsked.current = {
			...question,
			close() {
				nameAsked.current = undefined;
				resolve();
			}
		};
	});
}

/** Holds the wait for a text pasted into PasteDialog's field. */
export const pasteAsked = $state<{
	current?: { answer(text?: string): void };
}>({});

/** Asks for a text to be pasted into a field; resolves to it, or to undefined where the reader gives up. */
export function askPaste(): Promise<string | undefined> {
	pasteAsked.current?.answer();
	return new Promise((resolve) => {
		pasteAsked.current = {
			answer(text) {
				pasteAsked.current = undefined;
				resolve(text);
			}
		};
	});
}
