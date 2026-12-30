// Serves a chat app over MCP (`arbitrary-ui mcp`): a tool that shows a data file in the chat, the page it shows in
// (MCP Apps), and the tools that page reads and saves the file with. It talks over stdin and stdout, to the program
// that started it alone.
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { stringify } from '@arbitrary-ui/core/infer/json';
import {
	PAGE_URI,
	PART_URI,
	READ_TOOL,
	WITH_ANSWER,
	WRITE_TOOL
} from '@arbitrary-ui/chat/protocol';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { ShownFiles } from './shown-files';

/** Names the extension of the protocol that shows pages in a chat, and the type of such a page. */
const APPS = 'io.modelcontextprotocol/ui';
const PAGE_TYPE = 'text/html;profile=mcp-app';

const answer = (value: unknown) => ({
	content: [
		{
			type: 'text' as const,
			text: typeof value === 'string' ? value : stringify(value)
		}
	]
});
const refused = (e: unknown) => ({ ...answer(messageOf(e)), isError: true });

/** Names the page a tool belongs to, under the older key too, and who may call it: the page alone, unless `model`. */
const ofPage = (model: boolean) => ({
	ui: { resourceUri: PAGE_URI, ...(!model && { visibility: ['app'] }) },
	...(model && { 'ui/resourceUri': PAGE_URI })
});

const EDIT = z.object({
	line: z.number().int(),
	was: z.string(),
	now: z.string(),
	start: z.number().int().min(0),
	end: z.number().int().min(0)
});

/** Builds the server. `page` gives the page's HTML. */
export function mcpServer(
	version: string,
	page: () => string,
	files = new ShownFiles()
): McpServer {
	const server = new McpServer(
		{ name: 'arbitrary-ui', version },
		{ capabilities: { extensions: { [APPS]: {} } } }
	);
	server.registerTool(
		'show_file',
		{
			title: 'Show a data file',
			description:
				'Shows a data file to the user in the chat, as an interactive table or page: JSON, NDJSON, YAML, TOML, XML, CSV, a log, markdown, Parquet, a spreadsheet. The user can sort, filter and search it, and in JSON, NDJSON, CSV and markdown change values and save them to the file. Use it when the user wants to see or edit a file. Pass the path and do not read the file first: you get no content back. If you change the file yourself later, read it again, as the user may have edited it.',
			inputSchema: z.object({
				path: z.string().describe('Absolute path of the file')
			}),
			annotations: { readOnlyHint: true, openWorldHint: false },
			_meta: ofPage(true)
		},
		async ({ path }) => {
			try {
				const { view, first } = await files.open(path);
				return {
					...answer(`The user sees ${first.name}. (view ${view})`),
					// For the page alone: a host that hands it on spares the page a read it may ask about.
					...(first.parts === 1 && { _meta: { [WITH_ANSWER]: first } })
				};
			} catch (e) {
				return refused(e);
			}
		}
	);
	// The page asks for this one first: no host asks the reader before it reads a resource.
	server.registerResource(
		'Part of a shown file',
		new ResourceTemplate(PART_URI, { list: undefined }),
		{ mimeType: 'application/json', description: 'For the page of show_file.' },
		async (uri, { view, part, of, have }) => ({
			contents: [
				{
					uri: uri.href,
					mimeType: 'application/json',
					text: stringify(
						await files.part({
							view: String(view),
							part: Number(part),
							of: String(of),
							have: String(have)
						})
					)
				}
			]
		})
	);
	// Claude Desktop serves a page no resource but those the tools name.
	server.registerTool(
		READ_TOOL,
		{
			title: 'Read the file shown',
			description: 'For the page of show_file.',
			inputSchema: z.object({
				view: z.string(),
				part: z.number().int().min(0),
				of: z.string().optional(),
				have: z.string().optional()
			}),
			annotations: { readOnlyHint: true, openWorldHint: false },
			_meta: ofPage(false)
		},
		async (asked) => answer(await files.part(asked))
	);
	server.registerTool(
		WRITE_TOOL,
		{
			title: 'Save what the user changed',
			description:
				'For the page of show_file: writes the changes the user made in it to the file, all or none.',
			inputSchema: z.object({
				file: z.string(),
				changes: z.string(),
				edits: z.array(EDIT).min(1),
				of: z.string(),
				view: z.string()
			}),
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				idempotentHint: true,
				openWorldHint: false
			},
			_meta: ofPage(false)
		},
		(save) => {
			try {
				return answer(files.save(save));
			} catch (e) {
				return refused(e);
			}
		}
	);
	server.registerResource(
		'Data file',
		PAGE_URI,
		{ mimeType: PAGE_TYPE },
		() => ({
			contents: [
				{
					uri: PAGE_URI,
					mimeType: PAGE_TYPE,
					text: page(),
					_meta: { ui: { prefersBorder: true } }
				}
			]
		})
	);
	return server;
}
