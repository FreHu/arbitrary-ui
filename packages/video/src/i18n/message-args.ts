// Written by `npm run i18n` from en.yaml: each message's arguments, `never` for none.
export interface MessageArgs {
	'video.player.cantPlay': never;
	'video.player.cantPlayPicture': { codec: string | number };
	'video.player.damaged': never;
	'video.player.missing': { path: string | number };
	'video.player.noPicture': never;
	'video.player.readFailed': { path: string | number; reason: string | number };
	'video.player.readStopped': never;
	'video.player.subtitleTrack': { n: string | number };
	'video.player.subtitleTrackNumbered': { n: string | number; name: string | number };
	'video.player.subtitlesFailed': never;
	'video.player.subtitlesLoading': never;
	'video.player.subtitlesReading': { done: string | number };
}
