# In an agent's chat

Ask an agent to show you a data file, and it opens in the conversation as the page you know from the app: you can sort, filter and search it, and change values. This doc is for you if you work with an agent in a chat window.

![A chat with an agent: asked to show the orders example, it answers with the file as a table of customers, cities, colored statuses and amounts, with buttons to edit, search and save it](media/agent-chat.webp)

The agent doesn't get the file's content from this. It names the file, and the chat shows it.

> [!NOTE]
> The agent can still open the file itself, as any other on your machine. What you change here and save, it is told.

## Setting it up

You need Node 24 or later, and a chat app that shows MCP Apps from a program on your machine.

**Claude chats in Orca and the Code tab of Claude Desktop** both run Claude Code. Install its plugin, for all your projects:

```sh
claude plugin install arbitrary-ui --marketplace FreHu/arbitrary-ui
```

It also brings [the agent skill](cli.md#for-agents), with which Claude makes pages and compares files. To have the chat alone, add only its server:

```sh
claude mcp add --scope user arbitrary-ui -- npx -y arbitrary-ui@latest mcp
```

With both, Claude Code starts the server once, as long as the command is this one.

**The Chat tab of Claude Desktop** has a list of its own. **Settings**, **Developer**, **Edit Config** opens a folder. Open `claude_desktop_config.json` in it with a text editor and add this. If the file has `mcpServers` already, add only the `arbitrary-ui` part inside it.

```json
{
	"mcpServers": {
		"arbitrary-ui": {
			"command": "npx",
			"args": ["-y", "arbitrary-ui@latest", "mcp"]
		}
	}
}
```

Then quit Claude and start it again. Closing its window isn't enough: on Windows, right-click its icon beside the clock and quit there.

**Another chat app:** add a server that runs `npx -y arbitrary-ui@latest mcp` over stdio. In a terminal, and in Claude Code's extension for VS Code, no page shows: the agent is told to open one in your browser instead ([`arbitrary-ui export`](cli.md#exporting-a-page)).

Then start a new chat and ask, for one: "Show me orders.csv". The chat may ask you to allow `show_file` first.

## If no file shows

- **The agent has no tool `show_file`:** start a new chat, as one that was open before doesn't get it. Quit Claude Desktop as above. In Claude Code, `claude mcp list` has to say `Connected` beside `arbitrary-ui` or `plugin:arbitrary-ui:arbitrary-ui`.
- **The agent has `show_file` twice:** you added the server by hand with another command. Remove that one: `claude mcp remove arbitrary-ui`.
- **`Unknown command "mcp"`, or a feature described here is missing:** an old version runs. Keep the `@latest` in the lines above: without it, `npx` runs an older copy you installed with `npm install -g`. A new release is used the next time the chat app starts.
- **The agent opens your browser instead:** this app shows no pages in its chats.
- **You see only a line that says the file was handed over:** this app can't draw it, which can happen on a phone. The agent can't tell, so it is asked to put what matters in its answer too.
- **It can't be reached:** run `node --version`. It has to be 24 or later.

## Very large files

A file that is over 15 MB once zipped doesn't show: a CSV reaches that at roughly 60 MB. The agent is told to [export a page](cli.md#exporting-a-page) instead, which opens in your browser.

## Images and embedded files

A Markdown file shows its images, and the data files it embeds, from anywhere in its git repository. Without a repository, they have to be in its folder or below.

In Claude Desktop they don't load by themselves, as the chat may ask you before each read. Click the button in the toolbar, such as **Load 9 images and files**, and all are read at once. To change an embedded file, ask for that file itself.

## Links to other files

A link to another file of the same repository opens it in place of the document, at the heading the link names. The arrow at the start of the toolbar goes back.

- **You can change the file a link opened**, as any other. Save or discard your changes before you go on to the next file.
- **Links out of the repository don't open**, nor do links to folders. Without a repository, only files in the document's folder or below open.
- **The agent is told which file you went to**, so "change the second heading" means the file you see.

## Changing values

Turn on **Edit** (the pencil) and change what you like: [which files can be changed, and how](viewer.md).

- **Nothing reaches the file until you save.** **Save** in the toolbar counts your changes, and the menu beside it can discard them. **Ctrl+S** and turning Edit off save too.
- **The chat may ask before it saves.** It asks once, however many values you changed, and shows each with its line. Orca's **Allow for this session** counts only once.
- **A column you rename keeps the options in the data's own aui file**, such as its label and format. That file is saved with your changes: all of it, or nothing. [What doesn't follow a rename](viewer.md#changing-values).
- **If another program changed the file meanwhile,** both changes are kept. Where both changed the same line, nothing is saved and you are told which line.

> [!WARNING]
> Closing the chat drops changes you haven't saved.

The settings you pick in the toolbar, such as the text size, hold for the files you go to by links. The next file the agent shows starts with the usual ones.

After a long pause, the chat app may have stopped the agent. The page then says so, and works again once you send a message.
