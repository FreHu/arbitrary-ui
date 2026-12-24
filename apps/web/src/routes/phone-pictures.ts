// Lists the home page's phone pictures: the web app on a real phone. They are taken by hand;
// `scripts/phone-pictures.ts` writes them into static/phone/, light and dark, at 1x and 2x, and
// PhonePictures.svelte shows them.

/** Sizes one picture at 1x, in pixels: the phone's screen, scaled down. */
export const PHONE_PICTURE = { width: 240, height: 468 };

/** Lists the pictures in the order they show, each with what it shows for a screen reader. */
export const PHONE_PICTURES = [
	{
		name: 'table',
		alt: 'Arbitrary UI on a phone: orders as a table of customers, colored statuses and amounts in euros, with the total under it.'
	},
	{
		name: 'compare',
		alt: 'Arbitrary UI on a phone: two access tokens compared claim by claim. Six differences are marked, among them the audience, the scopes and the expiry date.'
	}
];
