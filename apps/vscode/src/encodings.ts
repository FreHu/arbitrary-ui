// Tells which characters a file VS Code has open can be saved with. VS Code writes the file in its own
// encoding (the status bar's, `TextDocument.encoding`) and puts a question mark for a character that
// encoding lacks, without a word.
import { encodeAs } from '@arbitrary-ui/core/input/encode';
import { ENCODINGS } from '@arbitrary-ui/core/input/text-in';
import { own } from '@arbitrary-ui/core/infer/record';

/** Holds the names VS Code has for encodings, where they aren't a browser's without its hyphens. */
const OTHER_NAMES: Record<string, string> = {
	utf8bom: 'utf-8',
	cp866: 'ibm866',
	macroman: 'macintosh',
	gb2312: 'gbk',
	cp950: 'big5'
};

/** Holds the encodings browsers read as a Windows one, with characters at 0x80–0x9F the real one lacks. */
const LATIN: Record<string, string> = {
	iso88591: 'windows-1252',
	iso88599: 'windows-1254'
};

const bare = (name: string) => name.replace(/[^a-z0-9]/g, '');

/**
 * Gives a test for the characters an encoding holds, by VS Code's name for it (`windows1252`);
 * undefined for Unicode, which holds every one, and for an encoding we have no table of (`cp852`).
 */
export function holdsIn(
	name: string | undefined
): ((char: string) => boolean) | undefined {
	if (name === undefined) return undefined;
	const latin = LATIN[name];
	const encoding =
		latin
		?? own(OTHER_NAMES, name)
		?? ENCODINGS.find((e) => bare(e) === bare(name));
	if (!encoding || encoding.startsWith('utf-')) return undefined;
	return (char) => {
		const { bytes } = encodeAs(char, { encoding, by: 'chosen' });
		return !!bytes && !(latin && bytes[0] >= 0x80 && bytes[0] <= 0x9f);
	};
}
