// Written by `npm run i18n` from en.yaml: each message's arguments, `never` for none.
export interface MessageArgs {
	'parquet.damaged': never;
	'parquet.encrypted': never;
	'parquet.notParquet': never;
	'parquet.tooBig': never;
	'parquet.unsupported': never;
	'parquet.unsupportedCodec': { codec: string | number };
	'parquet.unsupportedEncoding': { encoding: string | number };
}
