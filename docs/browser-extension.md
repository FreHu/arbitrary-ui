# The browser extension

The browser extension shows the data a website loads the way the app shows a file ([viewer.md](viewer.md)), in the side panel or a DevTools tab. It works in Chromium browsers. For example, an admin page that fetches its grid from an API becomes a table you can search and sort.

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/arbitrary-ui/kdodmbhblhhlmfemnnealelcagfpmlal). To try a version before the store has it, build it and load it unpacked ([development.md](development.md#browser-extension)).

## What it reads, and when

When you install it, it gets access to no site. It reads a tab only after you do one of these:

- click its toolbar button on that tab
- choose **Show in Arbitrary UI…** from the page's right-click menu
- turn it on for a site
- turn it on for every site

After a click, it lists what the page loads until you leave the page. It reads what those responses hold only while its panel is open.

[security.md](security.md) says what each of these allows.

## What it lists

- the data responses the page loads
- what a page's markup says without showing it, as one Page entry: title, description and their length in characters, language, canonical, robots, hreflang alternates, Open Graph, Twitter cards and its other meta tags. A mark beside a field says what is plainly so about it, and a line above the fields says when the page has no title: two titles or descriptions, a canonical link to another address, hreflang alternates that leave out the page itself or an x-default
- the data a server-rendered page writes into its HTML: its JSON-LD, Next.js and Nuxt state, an Apollo cache in either, and SvelteKit's fetched responses. A JSON-LD block that isn't valid JSON is listed too, with why, since search engines ignore it
- a part of the page you pick yourself

The panel opens the newest item in the list. It follows new ones until you pick one.

The item shows as every host shows a document ([viewer.md](viewer.md)): as the preview, its outline or its structure, with the same notes about its text. A CSV row wider than its header is named, a key written twice is marked, a file too complex to read shows as its text, and a line says when a guard such as `)]}'` came off its JSON.

## Showing a part of the page

Some data is only on the page, not in anything it loaded: a table, a code block with JSON or CSV in it, a text box. To see it in the panel, right-click the page and choose **Show in Arbitrary UI…**. The panel opens.

- If you had text selected, the panel shows that text.
- Otherwise, move the pointer over the page. The block under it gets an outline: the code block, text box or table it is in. Click to show it in the panel. Esc stops without picking anything.

A table comes over as its rows and cells. Text that isn't data shows as the text it is: from a code block or text box as code, with its spacing; otherwise with its lines as written. The block you picked last is the one the panel opens. It stays in the list until the page changes.

## The DevTools tab

An **Arbitrary UI** tab in DevTools does the same, using DevTools' own network log. A build with only this tab reads no page at all. It is meant for companies whose review allows no extension that can read pages.
