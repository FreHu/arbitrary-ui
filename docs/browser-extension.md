# The browser extension

The extension shows the data a website loads as the app shows a file ([viewer.md](viewer.md)). For example, an admin page that fetches its grid from an API becomes a table you can search and sort. It works in Chromium browsers.

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/arbitrary-ui/kdodmbhblhhlmfemnnealelcagfpmlal).

## Seeing what a page loads

1. Click the Arbitrary UI button in the browser's toolbar. The side panel opens and lists the data the page loads from then on.
2. To see what the page loaded before that, click **Reload to capture**. The browser asks you to allow the site.
3. Click an item in the list to show it. The panel follows the newest one until you do.

**Open in app** hands the item to the web app, where you can edit and export it. It goes from tab to tab, through no server.

> [!NOTE]
> **Reload to capture** allows the site from then on, not only this once. **Turn off** in the panel takes that back.

## What it may read

It gets access to no site when you install it. It reads a tab only after you do one of these:

- **Click its toolbar button**, or choose **Show in Arbitrary UI…** from the page's right-click menu. That covers the one tab, until it leaves the site.
- **Click Reload to capture.** That covers the site.
- **Turn on On for every site.**

It reads what responses hold only while its panel is open. [security.md](security.md#the-browser-extension) says more.

## What it lists

- **JSON, TOML and XML responses.** A CSV response isn't listed. Open the CSV by its own address, or pick it from the page.
- **Data written into the page's HTML**: JSON-LD, and the state that Next.js, Nuxt, Apollo and SvelteKit leave there. A JSON-LD block that isn't valid JSON is marked, since search engines ignore it.
- **Page**: the title, description, language versions, canonical link and other tags that search engines and social sites read. Marks point out facts such as two titles, or a canonical link to another address.
- **The file itself**, when the tab shows a data file such as `orders.json`.
- **A part of the page** you pick.

## Showing a part of the page

Some data is only on the page: a table, a code block, a text box.

1. Right-click the page and choose **Show in Arbitrary UI…**.
2. Click the block you want. The one under the pointer has an outline. Esc stops.

If you had text selected, the panel shows that text at once.

## The DevTools tab

The **Arbitrary UI** tab in DevTools lists the same kinds of response from DevTools' own network log. Open DevTools first, then load the page: it sees nothing from before.

If your company's review allows no extension that can read pages, there is a build with this tab alone, which asks for no permissions. You build it from source ([development.md](development.md#browser-extension)).
