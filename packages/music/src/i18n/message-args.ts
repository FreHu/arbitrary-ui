// Written by `npm run i18n` from en.yaml: each message's arguments, `never` for none.
export interface MessageArgs {
	'music.elapsedOf': { length: string | number; time: string | number };
	'music.exitFullScreen': never;
	'music.fullScreen': never;
	'music.fullScreenTitle': never;
	'music.linkTitle': never;
	'music.noWaveform': { caption: string | number };
	'music.notInFolder': { caption: string | number };
	'music.noteAt': { duration: string | number; note: string | number; time: string | number };
	'music.pause': never;
	'music.pianoRoll': { count: number; length: string | number; n: string | number };
	'music.pictureBars': never;
	'music.pictureBirds': never;
	'music.pictureGroup': never;
	'music.pictureScope': never;
	'music.pictureStars': never;
	'music.pictureTunnel': never;
	'music.play': never;
	'music.playFrom': { time: string | number };
	'music.playNotes': never;
	'music.playNotesTitle': never;
	'music.seek': never;
	'music.sidebar.playFolder': { name: string | number };
	'music.sidebar.playFolderTitle': never;
	'music.songs': { count: number; n: string | number };
	'music.songsLength': { count: number; length: string | number; n: string | number };
	'music.spectrogram': never;
	'music.stop': never;
	'music.synthSpectrumTitle': never;
	'music.track': { n: string | number };
	'music.value.audio': never;
	'music.value.lyrics': { count: number; n: string | number };
	'music.value.midiNote': { raw: string | number };
	'music.value.waveform': { count: number; n: string | number };
	'music.value.waveformTimed': { count: number; duration: string | number; n: string | number };
	'music.webSoundLink': { url: string | number };
}
