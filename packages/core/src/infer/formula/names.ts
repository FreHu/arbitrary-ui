// Decides how a field is named in a formula: on its own (`price`, `množství`), or in backticks
// (`Unit price`). Words the language keeps for itself always take backticks.

/** Lists the words a formula keeps: values, operators written as words, and the item itself. */
export const RESERVED = new Set([
	'true',
	'false',
	'null',
	'in',
	'row',
	'and',
	'or',
	'not'
]);

/** Matches a name a formula can write without backticks: letters, digits and `_`, not starting with a digit; JSON-LD's `@id` too. */
export const PLAIN_NAME = /^@?[\p{L}_][\p{L}\p{N}_]*$/u;

/** Decides whether a field can be named on its own in a formula, without backticks. */
export const isPlainName = (name: string) =>
	PLAIN_NAME.test(name) && !RESERVED.has(name);

/** Writes a field's name as a formula needs it: as it is when plain, else in backticks. */
export const nameInFormula = (name: string) =>
	isPlainName(name) ? name : `\`${name}\``;
