// Turns what failed while reading a Parquet file into why, in the reader's words. hyparquet's own
// messages, and the engine's on damaged bytes ("Invalid typed array length: 28"), stay as detail.
import { UnreadableFile } from '@arbitrary-ui/core/input/unreadable';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { t } from '../i18n/index';

const MAGIC = [0x50, 0x41, 0x52, 0x31]; // PAR1
const ENCRYPTED = [0x50, 0x41, 0x52, 0x45]; // PARE: the footer of a file with encryption

/** Tells whether `bytes` end with `magic`. */
const endsWith = (bytes: Uint8Array, magic: number[]) =>
	bytes.length >= magic.length
	&& magic.every((b, i) => bytes[bytes.length - magic.length + i] === b);

/** Sorts what went wrong reading `bytes` into one of five reasons, keeping its message as detail. */
export function problemOf(error: unknown, bytes: Uint8Array): UnreadableFile {
	const detail = messageOf(error);
	if (endsWith(bytes, ENCRYPTED))
		return new UnreadableFile(t('parquet.encrypted'), detail);
	if (
		bytes.length < 12
		|| !endsWith(bytes, MAGIC)
		|| /footer != PAR1|too short|metadata length .* exceeds/.test(detail)
	)
		return new UnreadableFile(t('parquet.notParquet'), detail);
	const codec = /unsupported compression codec: (\w+)/.exec(detail);
	if (codec)
		return new UnreadableFile(
			t('parquet.unsupportedCodec', { codec: codec[1] }),
			detail
		);
	const encoding = /unsupported encoding: (\w+)/.exec(detail);
	if (encoding)
		return new UnreadableFile(
			t('parquet.unsupportedEncoding', { encoding: encoding[1] }),
			detail
		);
	// "Unhandled" is a value hyparquet doesn't recognize (a thrift type 15): damage, not a feature.
	if (/unsupported/i.test(detail))
		return new UnreadableFile(t('parquet.unsupported'), detail);
	if (
		/longer than|Invalid string length|allocation failed|out of memory/i.test(
			detail
		)
	)
		return new UnreadableFile(t('parquet.tooBig'), detail);
	return new UnreadableFile(t('parquet.damaged'), detail);
}
