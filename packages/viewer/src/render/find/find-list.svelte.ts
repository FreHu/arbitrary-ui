/**
 * Holds whether a document's find bar lists its matches under the box. Off, the default, the bar
 * only steps through them, as a find bar elsewhere does. One choice for every document on the page,
 * for as long as it is open.
 */
export const findList = $state({ shown: false });
