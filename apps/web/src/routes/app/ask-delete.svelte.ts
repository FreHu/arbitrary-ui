// Asks before files or folders are deleted from disk, in the app's own dialog (DeleteDialog) rather
// than the browser's: themed, the safe answer first, one question at a time.

/** Holds the delete being asked about, which DeleteDialog shows. */
export const deleteAsk = $state<{
	current?: { message: string; answer(yes: boolean): void };
}>({});

/** Asks whether to delete what `message` names; resolves true for Delete, false for Cancel or Escape. */
export function askToDelete(message: string): Promise<boolean> {
	// A question still open is a no: only one shows.
	deleteAsk.current?.answer(false);
	return new Promise((resolve) => {
		deleteAsk.current = {
			message,
			answer(yes) {
				deleteAsk.current = undefined;
				resolve(yes);
			}
		};
	});
}
