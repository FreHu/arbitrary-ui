# The browser extension

The browser extension shows the data a website loads the way the app shows a file ([viewer.md](viewer.md)), in the side panel or a DevTools tab. It works in Chromium browsers. For example, an admin page that fetches its grid from an API becomes a table you can search and sort.

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/arbitrary-ui/kdodmbhblhhlmfemnnealelcagfpmlal). [The Browser extension example](https://ui.arbitrary.one/app?example=browser-extension) sums up what it adds. To try a version before the store has it, build it and load it unpacked ([development.md](development.md#browser-extension)).

## What it reads, and when

When you install it, it gets access to no site. It reads a tab only after you do one of these:

- click its toolbar button on that tab
- choose **Show in Arbitrary UI…** from the page's right-click menu
- turn it on for a site
- turn it on for every site

After a click, it lists what the page loads until you leave the page. It reads what those responses hold only while its panel is open.

[security.md](security.md) says what each of these allows.

## What it lists

- **Data responses** the page loads. A CSV response whose content type says `header=absent` or `header=present` reads its first line as it says, not as guessed. A CSV opened by its address doesn't get this: the browser drops the parameter.
- **Page**, one entry for what the page's markup says without showing it.
  - It holds the title and description with their length, the language, and links to the page's other versions.
  - It also holds the instructions to search engines, the cards for social sites, and the other meta tags.
  - A mark beside a field states a plain fact about it, such as two titles or descriptions, or a canonical link to another address.
  - A mark beside the language versions says when they leave out the page itself or an x-default.
  - A line above the fields says when the page has no title.
- **Data a server-rendered page writes into its HTML**: its JSON-LD, Next.js and Nuxt state, an Apollo cache in either, and SvelteKit's fetched responses. A JSON-LD block that isn't valid JSON is listed too, with why, since search engines ignore it.
- **A part of the page** you pick yourself.

The panel opens the newest item in the list. It follows new ones until you pick one.

The item shows as every host shows a document ([viewer.md](viewer.md)), as the preview, its outline or its structure. It gets the same notes about its text, such as a key written twice. A response that doesn't read shows as its text, with why in a note; JSON cut off partway shows as far as it goes. A line also says when a guard such as `)]}'` came off its JSON.

## What's new after an update

After the extension updates, the side panel shows what changed since it last showed, once, inside the panel. A fresh install shows nothing. By default only an update with new features shows it; the fixes of the updates before it show along with it. **What's new** under **Updates** in the display settings, the button at the panel's top, picks after which updates it shows, or never.

## Showing a part of the page

Some data is only on the page, not in anything it loaded: a table, a code block with JSON or CSV in it, a text box. To see it in the panel, right-click the page and choose **Show in Arbitrary UI…**.

- If you had text selected, the panel shows that text.
- Otherwise, move the pointer over the page. The block under it gets an outline: the code block, text box or table it is in. Click to show it in the panel. Esc stops without picking anything.

What you pick comes over as follows:

- **A code block or text box** shows as code, with its spacing.
- **Other text** shows with its lines as written.
- **On a page that shows one data file**, such as a repository's `…/blob/main/clippy.toml`, what you pick reads as that file: as TOML there. A markdown file's page doesn't count: its blocks are of other kinds.
- **The block you picked last** is the one the panel opens. It stays in the list until the page changes.

## The DevTools tab

An **Arbitrary UI** tab in DevTools does the same, using DevTools' own network log. A build with only this tab reads no page at all. It is meant for companies whose review allows no extension that can read pages.
