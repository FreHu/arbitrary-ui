// Builds made-up JSON Web Tokens for specs. None is signed by anyone: the signature is a fixed text.
import { toBase64Url } from './binary-testing';

const part = (json: string) => toBase64Url(new TextEncoder().encode(json));

/** Holds a header spaced as Keycloak writes it. */
export const TOKEN_HEADER =
	'{"alg" : "RS256","typ" : "JWT","kid" : "made-up-key"}';

/** Holds the third part of every token here: no signature of anything. */
export const TOKEN_SIGNATURE = part('not a signature, made up for a spec');

/** Builds a token of `claims`, under `header` as JSON text. */
export const madeUpToken = (
	claims: unknown = { sub: 'ann', roles: ['warehouse-manager'] },
	header = TOKEN_HEADER
) => `${part(header)}.${part(JSON.stringify(claims))}.${TOKEN_SIGNATURE}`;
