import type { ScanError, SyntaxKind } from 'jsonc-parser';

/** Holds jsonc-parser's const enums, which this build can't read from its declarations. */
export const Token = {
	OpenBrace: 1 as SyntaxKind,
	CloseBrace: 2 as SyntaxKind,
	OpenBracket: 3 as SyntaxKind,
	CloseBracket: 4 as SyntaxKind,
	Comma: 5 as SyntaxKind,
	Colon: 6 as SyntaxKind,
	String: 10 as SyntaxKind,
	Number: 11 as SyntaxKind,
	EOF: 17 as SyntaxKind
};

/** Lists the tokens for comments, line breaks and whitespace. */
export const TRIVIA: ReadonlySet<SyntaxKind> = new Set([
	12, 13, 14, 15
] as SyntaxKind[]);

export const ScanErrors = {
	None: 0 as ScanError,
	UnexpectedEndOfString: 2 as ScanError
};
