// Generates the pages on JSON Schemas: what one beside the data adds, and one written from the data.
// Each section embeds a real file with its schema beside it, so the schema applies as it does to the
// file opened alone, and shows the part of the schema that decides what you see.
import { schemaFromData } from './core.ts';
import { type Example } from './example.ts';
import {
	ACCOUNTING_COMMON_SCHEMA,
	EXPORTED_ORDERS,
	invoices,
	INVOICES_SCHEMA,
	legacyOrders,
	LEGACY_ORDERS_SCHEMA,
	paymentsByMethod,
	PAYMENTS_SCHEMA,
	shipmentPage,
	SHIPPING_API_SCHEMA
} from './data.ts';
import { json, markdownPage } from './markdown-page.ts';

/** Writes a value as a file beside a page writes it: JSON, tab-indented. */
const file = (value: unknown) => ({
	text: `${JSON.stringify(value, null, '\t')}\n`
});

/** Shows a part of a schema as the schema file writes it, not as data laid out. */
const excerpt = (value: unknown, name: string) => ({
	...json(value, name),
	auiOptions: { view: 'code' }
});

/**
 * Generates the page on what a JSON Schema beside the data adds: names for terse keys and codes, types
 * shared across files, values it refuses, and fields of several shapes.
 */
export function whatAJsonSchemaAdds(): Example {
	const legacy = LEGACY_ORDERS_SCHEMA.$defs.order.properties;
	const page = markdownPage([
		`# What a JSON Schema adds

A JSON Schema says what each field of the data may hold. Put it beside the data as \`name.schema.json\`, or name it in the data's own \`"$schema"\`, and the page reads it: names for what the data abbreviates, and a mark on each value it doesn't allow. Each file below has its schema beside it.

## Names for terse keys and codes

The export writes \`ord_no\` and \`st: "P"\`. The schema's \`title\` and \`oneOf\` name them, so the table reads Order number and Paid. Hover a heading or a value for what the file holds.`,
		`[Orders](what-a-json-schema-adds/orders.json "embed")`,
		`The part of the schema that names the status and the channel:`,
		excerpt({ st: legacy.st, chan: legacy.chan }, 'names'),
		`## Types shared across files

Generated schemas split common types into a file of their own. A \`$ref\` to \`common.schema.json#/$defs/party\` brings that type's titles along, and so does every other export that refers to it.`,
		`[Invoices](what-a-json-schema-adds/invoices.json "embed")`,
		excerpt(
			{
				buy: INVOICES_SCHEMA.items.properties.buy,
				st: INVOICES_SCHEMA.items.properties.st
			},
			'shared-types'
		),
		`OpenAPI keeps its types under \`components\`. A response's schema can be one \`$ref\` into the API's own document:`,
		`[Shipments](what-a-json-schema-adds/shipments.json "embed")`,
		excerpt(
			{ $ref: 'shipping-api.schema.json#/components/schemas/ShipmentPage' },
			'openapi'
		),
		`## Values the schema refuses

Each payment is paid by card, bank transfer or PayPal, and the schema allows those three. One was taken in cash, PAY-5018: its value is marked, and the mark says which rule it breaks.`,
		`[Payments](what-a-json-schema-adds/payments.json "embed")`,
		excerpt({ method: PAYMENTS_SCHEMA.items.properties.method }, 'refused'),
		`## One field, several shapes

A \`oneOf\` whose forms have fields of their own shows each form as a tab: the **Webhook deliveries** example's events, each type with its own fields.`
	]);
	return {
		file: 'options-and-schemas/what-a-json-schema-adds',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		auiOptions: page.auiOptions,
		beside: {
			'orders.json': file(legacyOrders()),
			'orders.schema.json': file(LEGACY_ORDERS_SCHEMA),
			'invoices.json': file(invoices()),
			'invoices.schema.json': file(INVOICES_SCHEMA),
			'common.schema.json': file(ACCOUNTING_COMMON_SCHEMA),
			'shipments.json': file(shipmentPage()),
			'shipments.schema.json': file({
				$ref: 'shipping-api.schema.json#/components/schemas/ShipmentPage'
			}),
			'shipping-api.schema.json': file(SHIPPING_API_SCHEMA),
			'payments.json': file(paymentsByMethod()),
			'payments.schema.json': file(PAYMENTS_SCHEMA)
		}
	};
}

/** Lists the orders the short file holds: a few as they should be, then the three with a mistake. */
const SHORT = [0, 1, 2, 3, 4, 211, 534, 987];

/**
 * Generates the page on a schema written from the data: the command that writes one, what it wrote
 * for two fields and why, and a few of the orders it was written from, the mistakes among them flagged.
 */
export function aSchemaWrittenFromTheData(): Example {
	const { schema } = schemaFromData(EXPORTED_ORDERS) as unknown as {
		schema: {
			items: {
				properties: Record<string, { properties?: Record<string, unknown> }>;
			};
		};
	};
	const fields = schema.items.properties;
	const page = markdownPage([
		`# A schema written from the data

A JSON Schema says what each field may hold. You don't have to write one: **Make from the data** in the Editor's **Schema** tab, or the command line, writes it from what the data does:

\`\`\`sh
npx arbitrary-ui infer-schema orders.json -o orders.schema.json
\`\`\`

It read 1,200 orders. Each restriction carries a \`$comment\` that says what it rests on: how many values fit, and the few that don't.`,
		excerpt(
			{ status: fields.status, email: fields.customer.properties?.email },
			'schema'
		),
		`A few of those orders, the schema beside them. Their three mistakes stay outside it, each flagged: a status no other order has, a customer without an email, an amount left empty. Pointing at a flag says which rule it breaks.`,
		`[Orders](a-schema-written-from-the-data/orders.json "embed")`
	]);
	return {
		file: 'options-and-schemas/a-schema-written-from-the-data',
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		auiOptions: page.auiOptions,
		beside: {
			'orders.json': file(SHORT.map((i) => EXPORTED_ORDERS[i])),
			'orders.schema.json': file(schema)
		}
	};
}
