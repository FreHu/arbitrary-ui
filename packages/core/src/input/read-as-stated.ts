// Reads a file's text as its options say, and lays its options out over what that reading states: the one way from
// "how the file is written is known" to "the options are built", for a host that starts with neither.
import { cellReading, type AuiOptions } from '../infer/aui';
import { parseResponse, type Parsed } from '../infer/wire';

const PLAIN = cellReading({}).key;

/**
 * Reads `text` and gives it with its options. `optionsOf` lays the files' options over what a reading states of
 * itself (Parsed.comments): a CSV's headings and decimals, the cells its locale leaves unread. Where those options
 * say how the text reads (its locale, columns of versions), it is read again and they are laid out again: what
 * the first reading stated is gone. `first` is the text as read without options, where the host has it.
 */
export function readAsStated<O extends { auiOptions: AuiOptions }>(
	text: string,
	name: string | undefined,
	optionsOf: (parsed: Parsed) => O,
	first = parseResponse(text, name)
): O & { parsed: Parsed } {
	const o = optionsOf(first);
	const reading = cellReading(o.auiOptions);
	if (reading.key === PLAIN) return { ...o, parsed: first };
	const parsed = parseResponse(text, name, reading);
	return { ...optionsOf(parsed), parsed };
}
