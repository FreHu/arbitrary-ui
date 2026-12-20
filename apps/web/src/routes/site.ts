// Holds where the site's pages live. Which of them a search should find is public-pages.ts: its
// list imports every page's +page.ts, the app's with its code, which no page should load.
import { SITE } from '@arbitrary-ui/core/site';

export { SITE };

/** Names the image that scripts/og-image.ts writes from the landing page. */
export const PREVIEW_IMAGE = `${SITE}og.png`;
