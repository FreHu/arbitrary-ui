# The browser extension

A Chromium extension that shows the data a website loads, as tables, in the side panel or a DevTools tab. An admin page that fetches its grid from an API becomes a searchable, sortable table. It shows what the [viewer](viewer.md) shows.

It isn't in the Chrome Web Store yet: build it and load it unpacked ([development.md](development.md#browser-extension)), or take the zip from a release ([development.md](development.md#releasing)).

## What it reads, and when

Installing it gives it access to no site. It reads a tab only after you click its toolbar button there, or turn it on for a site or for every site. [security.md](security.md) has what each of these allows.

## What it lists

The data responses the page loads, a data file the tab shows itself, and the data a server-rendered page writes into its HTML. The panel opens the newest list and follows new ones until you pick one.

## The DevTools tab

An **Arbitrary UI** tab in DevTools does the same from DevTools' own network log. A build with this tab alone reads no page at all, for companies whose review allows no extension that can.
