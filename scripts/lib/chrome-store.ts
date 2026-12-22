/** Reads what the Chrome Web Store's API answers, for scripts/publish-chrome.ts. */

interface Refusal {
	error?: {
		status?: string;
		message?: string;
		details?: { reason?: string }[];
	};
}

/**
 * Tells whether the store refused a change only because an earlier version is still in review. The reason
 * alone (`NOT_UPDATEABLE`) may stand for other states of the item, so the message has to say it too:
 * an answer in other words is a failure, not a wait.
 */
export function waitsForReview(answer: string): boolean {
	let error: Refusal['error'];
	try {
		error = (JSON.parse(answer) as Refusal | null)?.error;
	} catch {
		return false;
	}
	return (
		error?.status === 'FAILED_PRECONDITION'
		&& !!error.details?.some((d) => d.reason === 'NOT_UPDATEABLE')
		&& /\bin review\b/i.test(error.message ?? '')
	);
}
