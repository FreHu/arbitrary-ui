# In an agent's chat

Ask an agent to show you a data file, and it opens in the conversation as the page you know from the app: you can sort, filter and search it, and change values. This doc is for you if you work with an agent in a chat window.

The agent doesn't get the file's content from this. It names the file, and the chat shows it.

> [!NOTE]
> The agent can still open the file itself, as any other on your machine. What you change here and save, it is told.

## Setting it up

You need Node 24 or later, and a chat app that shows MCP Apps from a program on your machine.

**Claude Code**, for all your projects. This also covers Claude chats in Orca and the Code tab of Claude Desktop:

```sh
claude mcp add --scope user arbitrary-ui -- npx -y arbitrary-ui mcp
```

**The Chat tab of Claude Desktop** has a list of its own. Under **Settings**, **Developer**, **Edit Config**, open `claude_desktop_config.json`, add this beside what is there, then quit Claude and start it again:

```json
{
	"mcpServers": {
		"arbitrary-ui": {
			"command": "npx",
			"args": ["-y", "arbitrary-ui", "mcp"]
		}
	}
}
```

**Another chat app:** add a server that runs `npx -y arbitrary-ui mcp` over stdio. In a terminal, and in Claude Code's extension for VS Code, no page shows: the agent is told to open one in your browser instead ([`arbitrary-ui export`](cli.md#exporting-a-page)).

Then start a new chat and ask, for one: "Show me orders.csv".

## Images and embedded files

A Markdown file shows its images, and the data files it embeds, from anywhere in its git repository. Without a repository, they have to be in its folder or below.

In Claude Desktop they don't load by themselves, as the chat may ask you before each read. Click the button in the toolbar, such as **Load 9 images and files**, and all are read at once. To change an embedded file, ask for that file itself.

## Changing values

Turn on **Edit** (the pencil) and change what you like: [which files can be changed, and how](viewer.md).

- **Nothing reaches the file until you save.** The toolbar counts your changes, with **Save** and **Discard** beside the count. Turning Edit off saves too.
- **The chat may ask before it saves.** It asks once, however many values you changed, and shows each with its line. Orca's **Allow for this session** counts only once.
- **If another program changed the file meanwhile,** both changes are kept. Where both changed the same line, nothing is saved and you are told which line.

> [!WARNING]
> Closing the chat drops changes you haven't saved.

After a long pause, the chat app may have stopped the agent. The page then says so, and works again once you send a message.
