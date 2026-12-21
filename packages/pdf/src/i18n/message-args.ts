// Written by `npm run i18n` from en.yaml: each message's arguments, `never` for none.
export interface MessageArgs {
	'pdf.cantShowHere': never;
	'pdf.missing': { path: string | number };
	'pdf.nameAndSize': { name: string | number; size: string | number };
	'pdf.openInNewTab': never;
	'pdf.readFailed': { path: string | number; reason: string | number };
}
