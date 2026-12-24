// Describes what a JSON Web Token holds, as the JSON Schema it is shown with where the reader has none.
// The fields are those of IANA's registries, https://www.iana.org/assignments/jwt and
// https://www.iana.org/assignments/jose: the claims of RFC 7519 and OpenID Connect, and the header's of
// RFC 7515, 7516 and 7518. In English, as the text of any schema. Nothing is required: every claim is optional.
import { stringify } from '../json';

/** Describes a field: its type, its name, and what it means where the name leaves a question. */
const field = (type: string | object, title: string, description?: string) => ({
	...(typeof type === 'string' ? { type } : type),
	title,
	...(description && { description })
});

const TEXTS = { type: 'array', items: { type: 'string' } };
const TEXT_OR_TEXTS = {
	type: ['string', 'array'],
	items: { type: 'string' }
};

const HEADER = {
	alg: field(
		'string',
		'Algorithm',
		'How the token is signed or encrypted. "none" means it is not signed.'
	),
	enc: field(
		'string',
		'Encryption Algorithm',
		'How the contents are encrypted.'
	),
	typ: field('string', 'Type', 'What kind of token it is.'),
	cty: field('string', 'Content Type', 'What the payload holds.'),
	kid: field(
		'string',
		'Key ID',
		"Which of the issuer's keys the token was signed or encrypted with."
	),
	zip: field(
		'string',
		'Compression Algorithm',
		'How the contents were compressed before they were encrypted.'
	),
	crit: field(
		TEXTS,
		'Critical',
		'Header fields the recipient must understand to accept the token.'
	),
	jku: field('string', 'JWK Set URL', "Where the issuer's public keys are."),
	jwk: field('object', 'JSON Web Key', 'The public key itself.'),
	x5u: field('string', 'X.509 URL', 'Where the certificate of the key is.'),
	x5c: field(TEXTS, 'X.509 Certificate Chain'),
	x5t: field('string', 'X.509 Certificate SHA-1 Thumbprint'),
	'x5t#S256': field('string', 'X.509 Certificate SHA-256 Thumbprint'),
	epk: field(
		'object',
		'Ephemeral Public Key',
		'A key made for this token alone, to agree on the encryption key.'
	),
	apu: field('string', 'Agreement PartyUInfo', 'Says who encrypted the token.'),
	apv: field('string', 'Agreement PartyVInfo', 'Says who the token is for.'),
	iv: field(
		'string',
		'Initialization Vector',
		'Used to encrypt the encryption key.'
	),
	tag: field(
		'string',
		'Authentication Tag',
		'Shows whether the encrypted key was changed.'
	),
	p2s: field('string', 'PBES2 Salt Input'),
	p2c: field(
		'integer',
		'PBES2 Count',
		'How many times the password was hashed to make the key.'
	)
};

const CLAIMS = {
	iss: field('string', 'Issuer', 'Who issued the token.'),
	sub: field(
		'string',
		'Subject',
		'Who or what the token is about, usually the user.'
	),
	aud: field(
		TEXT_OR_TEXTS,
		'Audience',
		'Who the token is for. A service not named here must reject it.'
	),
	exp: field(
		'number',
		'Expiration Time',
		'From this time on, the token must be rejected.'
	),
	nbf: field(
		'number',
		'Not Before',
		'Before this time, the token must be rejected.'
	),
	iat: field('number', 'Issued At', 'When the token was issued.'),
	jti: field('string', 'JWT ID', 'Tells this token from every other.'),
	azp: field(
		'string',
		'Authorized Party',
		'The application the token was issued to.'
	),
	auth_time: field('number', 'Authentication Time', 'When the user signed in.'),
	nonce: field(
		'string',
		'Nonce',
		'Ties the token to the sign-in request it answers.'
	),
	acr: field(
		'string',
		'Authentication Context Class Reference',
		"How strictly the user was checked at sign-in, in the issuer's own terms."
	),
	amr: field(
		TEXTS,
		'Authentication Methods References',
		'How the user signed in, such as with a password or a one-time code.'
	),
	at_hash: field(
		'string',
		'Access Token Hash',
		'Ties an ID token to the access token issued with it.'
	),
	c_hash: field(
		'string',
		'Code Hash',
		'Ties an ID token to the authorization code issued with it.'
	),
	sid: field('string', 'Session ID', "The user's session at the issuer."),
	name: field('string', 'Full Name'),
	given_name: field('string', 'Given Name'),
	family_name: field('string', 'Family Name'),
	middle_name: field('string', 'Middle Name'),
	nickname: field('string', 'Nickname'),
	preferred_username: field(
		'string',
		'Preferred Username',
		'The name the user goes by. It may change, and others may have the same.'
	),
	profile: field('string', 'Profile Page'),
	picture: field('string', 'Profile Picture'),
	website: field('string', 'Website'),
	email: field('string', 'Email'),
	email_verified: field(
		'boolean',
		'Email Verified',
		"Whether the issuer checked that the address is the user's."
	),
	gender: field('string', 'Gender'),
	birthdate: field('string', 'Birthdate'),
	zoneinfo: field('string', 'Time Zone'),
	locale: field('string', 'Locale'),
	phone_number: field('string', 'Phone Number'),
	phone_number_verified: field(
		'boolean',
		'Phone Number Verified',
		"Whether the issuer checked that the number is the user's."
	),
	address: field('object', 'Address'),
	updated_at: field(
		'number',
		'Updated At',
		"When the user's details last changed."
	)
};

let text: string | undefined;

/** Gives the schema's text, as a schema beside the data has it. */
export const tokenSchema = (): string =>
	(text ??= stringify({
		$schema: 'https://json-schema.org/draft/2020-12/schema',
		type: 'object',
		properties: {
			header: { type: 'object', properties: HEADER },
			payload: { properties: CLAIMS }
		}
	}));
