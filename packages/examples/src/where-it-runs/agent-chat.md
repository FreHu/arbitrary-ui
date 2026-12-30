# An agent's chat

Ask an agent to show you a data file, and it opens in the conversation: a table to sort, filter and search, with values you can change.

## What it adds

- **The file where you talk about it**, with no window to switch to.
- **Your changes in the file**: turn on Edit, change values, and **Save** writes them all at once. The agent is told what you changed.
- **No content for the agent**: it names the file, and the page alone gets what is in it. The agent can still open the file itself.

## Getting it

It works in chat apps that show MCP Apps from a program on your machine: Claude chats in Orca, and Claude Desktop. For Claude Code, Orca and the Code tab of Claude Desktop:

```sh
claude mcp add --scope user arbitrary-ui -- npx -y arbitrary-ui mcp
```

## More

Other chat apps, and what happens as you save: [docs/chat.md](https://github.com/FreHu/arbitrary-ui/blob/main/docs/chat.md).
