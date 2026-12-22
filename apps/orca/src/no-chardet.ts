// Stands in for chardet (vite.config.ts): it guesses the encoding of text that isn't UTF-8, and
// Orca gives the editor its text files decoded. Guessing nothing makes decodeBytes read them as UTF-8.
export const analyse = (): {
	name: string;
	confidence: number;
	lang?: string;
}[] => [];
