# The browser extension

The browser extension shows the data a website loads the way the app shows a file ([viewer.md](viewer.md)), in the side panel or a DevTools tab. It works in Chromium browsers. For example, an admin page that fetches its grid from an API becomes a table you can search and sort.

It isn't in the Chrome Web Store yet. To get it, do one of these:

- Build it and load it unpacked ([development.md](development.md#browser-extension)).
- Take the zip from a release ([development.md](development.md#releasing)).

## What it reads, and when

When you install it, it gets access to no site. It reads a tab only after you do one of these:

- click its toolbar button on that tab
- turn it on for a site
- turn it on for every site

[security.md](security.md) says what each of these allows.

## What it lists

- the data responses the page loads
- a data file the tab shows by itself
- the data a server-rendered page writes into its HTML

The panel opens the newest item in the list. It follows new ones until you pick one.

## The DevTools tab

An **Arbitrary UI** tab in DevTools does the same, using DevTools' own network log. A build with only this tab reads no page at all. It is meant for companies whose review allows no extension that can read pages.
