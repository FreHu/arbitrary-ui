// Describes the home page's picture of a file open in an agent's chat. It is taken by hand;
// `scripts/chat-picture.ts` writes it into static/chat/, light and dark, at 1x and 2x.

export const CHAT_PICTURE = {
	path: '/chat/orders',
	/** Sizes it at 1x, in pixels. */
	width: 640,
	height: 438,
	alt: 'A chat with an agent: asked to show the orders example, it answers with the file as a table of customers, cities, colored statuses and amounts. Buttons over the table edit, search and save it.'
};
