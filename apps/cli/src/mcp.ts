// Serves a chat app over MCP (`arbitrary-ui mcp`): a tool that shows a data file in the chat, the page it shows in
// (MCP Apps), and the tools that page reads and saves the file with. It talks over stdin and stdout, to the program
// that started it alone.
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { stringify } from '@arbitrary-ui/core/infer/json';
import {
	FILE_PART_URI,
	LINK_URI,
	PAGE_URI,
	PART_URI,
	READ_TOOL,
	WITH_ANSWER,
	WRITE_TOOL
} from '@arbitrary-ui/chat/protocol';
import {
	CLIENT_CAPABILITIES_META_KEY,
	McpServer,
	ResourceTemplate,
	type ClientCapabilities,
	type ServerContext
} from '@modelcontextprotocol/server';
import * as z from 'zod';
import { ShownFiles } from './shown-files';

/** Names the extension of the protocol that shows pages in a chat, and the type of such a page. */
const APPS = 'io.modelcontextprotocol/ui';
const PAGE_TYPE = 'text/html;profile=mcp-app';

/** Names what Orca sets for the programs of its chats, which show pages though Claude Code there doesn't say so. */
const ORCA_CHAT = 'ORCA_CHAT_SCRATCH_DIR';

const answer = (value: unknown) => ({
	content: [
		{
			type: 'text' as const,
			text: typeof value === 'string' ? value : stringify(value)
		}
	]
});
const refused = (e: unknown) => ({ ...answer(messageOf(e)), isError: true });

/** Reads a path written in an address (protocol.ts). */
const pathIn = (part: string | string[]) =>
	Buffer.from(String(part), 'base64url').toString();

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

const NAMES = { from: z.string(), to: z.string() };
const RENAMED = z.discriminatedUnion('kind', [
	z.object({
		kind: z.literal('column'),
		table: z.array(z.union([z.string(), z.number()])),
		names: z.array(z.string()),
		others: z.boolean(),
		taken: z.boolean(),
		...NAMES
	}),
	z.object({ kind: z.literal('block'), ...NAMES })
]);

/**
 * Builds the server. `page` gives the page's HTML. An app that doesn't show pages gets the same tools, as one may not
 * say that it does; the agent is then told what to do where nothing shows.
 */
export function mcpServer(
	version: string,
	page: () => string,
	files = new ShownFiles(),
	env: NodeJS.ProcessEnv = process.env
): McpServer {
	const server = new McpServer(
		{ name: 'arbitrary-ui', version },
		{ capabilities: { extensions: { [APPS]: {} } } }
	);
	/** Tells whether the app shows pages: it says so with each call, or by the protocol before 2026-07-28 at the start. */
	const showsPages = ({ mcpReq }: ServerContext) => {
		// Its type leaves the key out.
		const each = mcpReq.envelope as
			| Record<string, ClientCapabilities | undefined>
			| undefined;
		const said =
			each?.[CLIENT_CAPABILITIES_META_KEY]
			?? server.server.getClientCapabilities();
		return !!said?.extensions?.[APPS] || !!env[ORCA_CHAT];
	};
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
		async ({ path }, context) => {
			try {
				const { view, first } = await files.open(path);
				return {
					...answer(
						showsPages(context)
							? `${first.name} was handed to the chat app to show. An app that can't draw it, on a phone for example, shows nothing, so say what matters in your answer too. (view ${view})`
							: `This app did not say that it shows pages, so the user probably sees nothing, as in a terminal. Show the file as a page in the browser instead: arbitrary-ui export "${first.path}" --open (view ${view})`
					),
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
	server.registerResource(
		'Part of a file the shown one names',
		new ResourceTemplate(FILE_PART_URI, { list: undefined }),
		{ mimeType: 'application/json', description: 'For the page of show_file.' },
		async (uri, { view, file, part, of }) => ({
			contents: [
				{
					uri: uri.href,
					mimeType: 'application/json',
					text: stringify(
						await files.filePart({
							view: String(view),
							file: pathIn(file),
							part: Number(part),
							of: String(of)
						})
					)
				}
			]
		})
	);
	server.registerResource(
		'File a link leads to',
		new ResourceTemplate(LINK_URI, { list: undefined }),
		{ mimeType: 'application/json', description: 'For the page of show_file.' },
		async (uri, { view, href }) => ({
			contents: [
				{
					uri: uri.href,
					mimeType: 'application/json',
					text: stringify(await files.openLink(String(view), pathIn(href)))
				}
			]
		})
	);
	// Claude Desktop serves a page no resource but those the tools name.
	server.registerTool(
		READ_TOOL,
		{
			title: 'Read the file shown',
			description:
				'For the page of show_file: reads the file again, the images and files it names, or one a link in it leads to.',
			inputSchema: z.object({
				view: z.string(),
				files: z.array(z.string()).optional(),
				link: z.string().optional(),
				part: z.number().int().min(0).default(0),
				of: z.string().optional(),
				have: z.string().optional(),
				whole: z.boolean().optional()
			}),
			annotations: { readOnlyHint: true, openWorldHint: false },
			_meta: ofPage(false)
		},
		async ({ files: named, link, ...asked }) => {
			if (named) return answer(await files.filesNamed(asked.view, named));
			return answer(
				link === undefined
					? await files.part(asked)
					: await files.openLink(asked.view, link, true)
			);
		}
	);
	server.registerTool(
		WRITE_TOOL,
		{
			title: 'Save what the user changed',
			description:
				'For the page of show_file: writes the changes the user made in it to the file, all or none. A column renamed there is renamed in the aui file beside it too.',
			inputSchema: z.object({
				file: z.string(),
				changes: z.string(),
				edits: z.array(EDIT).min(1),
				renames: z.array(RENAMED).default([]),
				every: z.boolean().optional(),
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
