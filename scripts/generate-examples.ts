/**
 * Writes the built-in examples to packages/examples/src/NN-category/ as NN-name.json (+ .hints.json, .labels.json,
 * .css). Deterministic: re-running produces identical files. Run with `npm run examples`.
 *
 * The NN- prefixes order the categories and the examples in them, and are stripped from the
 * displayed names.
 * Files listed in HUGE are gitignored; a fresh clone gets them from this script.
 *
 * Then runs each package's own `scripts/generate-examples.ts`: a plugin's examples live in its package.
 */
import { execFileSync } from 'node:child_process';
import {
	existsSync,
	mkdirSync,
	readdirSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { formatHints, schemaFromData } from './examples/core.ts';
import {
	accessLog,
	ACCOUNTING_COMMON_SCHEMA,
	apiResponsesCompared,
	bankStatementCsv,
	characterNetwork,
	contacts,
	CREDIT_NOTES_SCHEMA,
	creditNotes,
	deepNesting,
	dynamoScan,
	EXPORTED_ORDERS,
	firestoreDocuments,
	flights,
	graphqlShop,
	type Hints,
	invoices,
	INVOICES_SCHEMA,
	javaLog,
	jsonLinesLog,
	junitReport,
	KUBERNETES_MANIFESTS,
	LEGACY_ORDERS_SCHEMA,
	legacyOrders,
	LOG_LEVEL,
	logfmtLog,
	mavenPom,
	metroMap,
	mongoOrders,
	monthlyUnits,
	nestedOrders,
	orders,
	ordersAndInvoices,
	PAYMENTS_SCHEMA,
	paymentsByMethod,
	priceLists,
	problemText,
	researchNetwork,
	rssFeed,
	SELLER_RATINGS_SCHEMA,
	sellerRatings,
	shipmentPage,
	SHIPPING_API_SCHEMA,
	shopExportCsv,
	sitemap,
	syslogLog,
	THING_NAME,
	volunteerNetwork,
	WEBHOOK_SCHEMA,
	webhookDeliveries,
	wideExport
} from './examples/data.ts';
import { type Example } from './examples/example.ts';
import { type BlockFile } from './examples/markdown-page.ts';
import {
	apiResponseTutorial,
	chartsTutorial,
	moreChartsTutorial,
	shapingATable,
	valuesTutorial,
	welcome,
	whatToolsGetWrong
} from './examples/pages.ts';
import { messyData } from './examples/messy-data.ts';

const OUT = join(import.meta.dirname, '..', 'packages', 'examples', 'src');

/** Lists examples too big for the repository; written locally and gitignored. */
const HUGE = ['01-tables/07-huge-table.json'];

const examples: Example[] = [
	// The first thing a visitor sees: the app explained by a document it lays out.
	welcome(),
	shapingATable(),
	chartsTutorial(),
	whatToolsGetWrong(),
	apiResponseTutorial(),
	valuesTutorial(),
	moreChartsTutorial(),
	{
		file: '01-tables/01-orders',
		data: orders(8).map((o, i) => ({
			...o,
			tags: [['gift', 'priority'], ['wholesale'], []][i % 3],
			shipping: {
				carrier: i % 2 ? 'DHL' : 'GLS',
				trackingUrl: `https://track.example.com/${o.id}`
			}
		}))
	},
	// Without the notes: a column of mostly empty lists, which only widened the table.
	{
		file: '01-tables/02-orders-with-nested-objects',
		data: nestedOrders(30).map((order) => {
			const shown: Partial<typeof order> = { ...order };
			delete shown.notes;
			return shown;
		})
	},
	// Columns that aren't in the file: `arbitrary-ui add-fields` writes them into a copy.
	{
		file: '01-tables/65-orders-with-added-columns',
		data: nestedOrders(30),
		hints: { $: { add: ['customer.name', 'lineItems[].total:sum'] } }
	},
	{
		file: '01-tables/03-orders-with-exchange-rates',
		data: orders(60).map((o) => ({
			...o,
			exchangeRate: (
				{
					EUR: 1,
					CZK: 0.0398,
					USD: 0.9213
				} as Record<string, number>
			)[o.currency]
		})),
		hints: {
			$: { pageSize: 15 },
			amount: { aggregate: 'sum', convert: { to: 'EUR', rate: 'exchangeRate' } }
		}
	},
	{
		file: '01-tables/04-orders-with-hints-and-css',
		data: orders(40),
		hints: {
			$: {
				columns: [
					'orderNumber',
					'customer',
					'status',
					'items',
					'amount',
					'createdAt'
				],
				pageSize: 15
			},
			orderNumber: { label: 'Order' },
			items: { label: 'Qty' },
			amount: { decimals: 0 },
			createdAt: { label: 'Placed', format: 'date' },
			status: { tones: { refunded: 'warn', delivered: 'neutral' } }
		},
		// The hints' shorter headings in every language, over the shared labels' longer ones.
		labels: {
			orderNumber: {
				cs: 'Objednávka',
				sk: 'Objednávka',
				uk: 'Замовлення'
			},
			items: {
				cs: 'Ks',
				sk: 'Ks',
				uk: 'К-сть'
			},
			createdAt: {
				cs: 'Objednáno',
				sk: 'Objednané',
				uk: 'Замовлено'
			}
		},
		css: `.au-th {
	text-transform: uppercase;
	letter-spacing: 0.06em;
	font-size: 11px;
}
.au-td[data-key='amount'] {
	font-weight: 600;
}
.au-row:nth-child(even) {
	background: color-mix(in oklab, currentColor 4%, transparent);
}
.au-chip[data-value='cancelled'] {
	text-decoration: line-through;
}
`
	},
	{ file: '01-tables/06-large-table', data: orders(2000) },
	{ file: '01-tables/07-huge-table', data: orders(100_000) },
	{ file: '12-messy-data/08-problem-child', text: problemText },
	{
		// i18n bundle: en is complete, fr misses a few keys, de misses more and has one en lacks.
		file: '04-comparisons/14-translations',
		data: {
			en: {
				common: {
					save: 'Save',
					cancel: 'Cancel',
					delete: 'Delete',
					confirm: 'Are you sure?',
					loading: 'Loading…'
				},
				nav: {
					home: 'Home',
					orders: 'Orders',
					customers: 'Customers',
					settings: 'Settings'
				},
				orders: {
					title: 'Orders',
					empty: 'No orders yet',
					count: '{count, plural, one {# order} other {# orders}}',
					status: {
						pending: 'Pending',
						shipped: 'Shipped',
						delivered: 'Delivered'
					}
				},
				errors: {
					network: 'Check your connection and try again.',
					notFound: 'We couldn’t find that page.',
					forbidden: 'You don’t have access to this.'
				}
			},
			fr: {
				common: {
					save: 'Enregistrer',
					cancel: 'Annuler',
					delete: 'Supprimer',
					confirm: 'Êtes-vous sûr ?',
					loading: 'Chargement…'
				},
				nav: {
					home: 'Accueil',
					orders: 'Commandes',
					settings: 'Paramètres'
				},
				orders: {
					title: 'Commandes',
					count: '{count, plural, one {# commande} other {# commandes}}',
					status: {
						pending: 'En attente',
						shipped: 'Expédiée',
						delivered: 'Livrée'
					}
				},
				errors: {
					network: 'Vérifiez votre connexion et réessayez.',
					notFound: 'Page introuvable.'
				}
			},
			de: {
				common: {
					save: 'Speichern',
					cancel: 'Abbrechen',
					loading: 'Wird geladen…'
				},
				nav: {
					home: 'Start',
					orders: 'Bestellungen',
					customers: 'Kunden'
				},
				orders: {
					title: 'Bestellungen',
					status: { pending: 'Ausstehend', shipped: 'Versandt' },
					export: 'Exportieren'
				},
				errors: { network: 'Prüfe deine Verbindung und versuche es erneut.' }
			}
		}
	},
	{
		// Per-environment config: mostly shared, a few settings drift, one exists only in prod.
		file: '04-comparisons/15-environment-config',
		data: Object.fromEntries(
			(['dev', 'staging', 'prod'] as const).map((env) => {
				const prod = env === 'prod';
				return [
					env,
					{
						api: {
							baseUrl: `https://${env === 'prod' ? 'api' : `api.${env}`}.example.com`,
							timeoutMs: 10000,
							retries: env === 'dev' ? 0 : 3
						},
						database: {
							host: `db-${env}.internal`,
							port: 5432,
							poolSize: env === 'dev' ? 5 : 20,
							ssl: env !== 'dev'
						},
						cache: { ttlSeconds: 300, maxEntries: 10000 },
						logging: {
							level: LOG_LEVEL[env],
							json: true
						},
						features: {
							newCheckout: env !== 'prod',
							darkMode: true,
							betaReports: env === 'dev',
							exportCsv: true
						},
						email: {
							provider: 'postmark',
							from: 'noreply@example.com',
							...(prod ? { bcc: 'audit@example.com' } : {})
						},
						rateLimit: { perMinute: 600, burst: 50 }
					}
				];
			})
		)
	},
	{
		// Two exports of a table: rows matched by SKU, not position; changed cells, added and removed rows.
		file: '04-comparisons/48-price-list-changes',
		files: (() => {
			const { september, october } = priceLists();
			return {
				'price-list.2026-09.csv': september,
				'price-list.2026-10.csv': october,
				'labels.json': THING_NAME
			};
		})()
	},
	{
		// Two versions of one API: v2 adds an endpoint, a parameter in front, and changes a response.
		file: '04-comparisons/16-api-versions',
		files: Object.fromEntries(
			([1, 2] as const).map((v) => {
				const v2 = v === 2;
				const page = {
					name: 'page',
					in: 'query',
					schema: { type: 'integer', minimum: 1 }
				};
				const size = {
					name: 'pageSize',
					in: 'query',
					schema: { type: 'integer', maximum: 100 }
				};
				const status = {
					name: 'status',
					in: 'query',
					schema: { type: 'string' }
				};
				const tenant = {
					name: 'X-Tenant',
					in: 'header',
					required: true,
					schema: { type: 'string' }
				};
				const id = {
					name: 'id',
					in: 'path',
					required: true,
					schema: { type: 'string' }
				};
				const ref = (name: string) => ({
					$ref: `#/components/schemas/${name}`
				});
				const ok = (name: string) => ({
					description: 'OK',
					content: { 'application/json': { schema: ref(name) } }
				});
				// v2 moves money into an object with its currency.
				const money = v2 ? ref('Money') : { type: 'number' };
				const schemas = {
					Order: {
						type: 'object',
						required: ['id', 'status', 'total'],
						properties: {
							id: { type: 'string' },
							status: {
								type: 'string',
								enum: ['pending', 'paid', 'shipped', 'cancelled']
							},
							total: money,
							placedAt: { type: 'string', format: 'date-time' }
						}
					},
					...(v2
						? {
								OrderPage: {
									type: 'object',
									properties: {
										items: { type: 'array', items: ref('Order') },
										nextCursor: { type: ['string', 'null'] }
									}
								},
								Money: {
									type: 'object',
									required: ['amount', 'currency'],
									properties: {
										amount: { type: 'number' },
										currency: { type: 'string', pattern: '^[A-Z]{3}$' }
									}
								},
								Refund: {
									type: 'object',
									properties: {
										id: { type: 'string' },
										orderId: { type: 'string' },
										amount: ref('Money'),
										reason: { type: 'string' }
									}
								}
							}
						: {
								OrderList: {
									type: 'object',
									properties: {
										items: { type: 'array', items: ref('Order') },
										total: { type: 'integer' }
									}
								}
							})
				};
				return [
					`orders-api.v${v}.json`,
					{
						openapi: '3.1.0',
						info: { title: 'Orders API', version: `${v}.0.0` },
						servers: [{ url: `https://api.example.com/v${v}` }],
						paths: {
							'/orders': {
								get: {
									tags: ['Orders'],
									summary: 'List orders',
									parameters: v2
										? [tenant, page, size, status]
										: [page, size, status],
									responses: { 200: ok(v2 ? 'OrderPage' : 'OrderList') }
								},
								post: {
									tags: ['Orders'],
									summary: v2 ? 'Create an order' : 'Create order',
									parameters: v2 ? [tenant] : [],
									responses: {
										201: ok('Order'),
										...(v2 ? { 409: { description: 'Duplicate' } } : {})
									}
								}
							},
							'/orders/{id}': {
								get: {
									tags: ['Orders'],
									summary: 'Get an order',
									parameters: [id],
									responses: {
										200: ok('Order'),
										404: { description: 'Not found' }
									}
								}
							},
							...(v2
								? {
										'/orders/{id}/refunds': {
											post: {
												tags: ['Refunds'],
												summary: 'Refund an order',
												parameters: [id, tenant],
												responses: { 201: ok('Refund') }
											}
										}
									}
								: {})
						},
						components: { schemas }
					}
				];
			})
		)
	},
	{
		// Two files sharing field names, worded in three languages by their folder's labels.json.
		file: '04-comparisons/66-orders-and-invoices-in-three-languages',
		files: ordersAndInvoices()
	},
	{
		// One request made twice: the hints beside the responses leave out what always differs,
		// so only the changed delivery date counts.
		file: '04-comparisons/71-api-responses-with-comparison-rules',
		files: apiResponsesCompared()
	},
	{
		// .NET layering: the base file holds defaults, each environment overrides a few keys.
		file: '04-comparisons/17-appsettings',
		files: {
			'appsettings.json': {
				Logging: {
					LogLevel: {
						Default: 'Information',
						'Microsoft.AspNetCore': 'Warning'
					}
				},
				AllowedHosts: '*',
				ConnectionStrings: {
					Default: 'Server=localhost;Database=shop;User=shop'
				},
				Redis: { Configuration: 'localhost:6379', InstanceName: 'shop:' },
				Features: { NewCheckout: false, ExportCsv: true }
			},
			'appsettings.Development.json': {
				Logging: { LogLevel: { Default: 'Debug' } },
				Features: { NewCheckout: true }
			},
			'appsettings.Production.json': {
				Logging: { LogLevel: { Default: 'Warning' } },
				AllowedHosts: 'shop.example.com',
				ConnectionStrings: {
					Default: 'Server=db.internal;Database=shop;User=shop;Ssl=true'
				},
				Redis: { Configuration: 'redis.internal:6379' },
				Sentry: {
					Dsn: 'https://key@sentry.example.com/4',
					TracesSampleRate: 0.1
				}
			}
		}
	},
	{
		// Identity-provider exports: the same clients and roles, listed in a different order.
		file: '04-comparisons/18-keycloak-realms',
		files: Object.fromEntries(
			(['dev', 'prod'] as const).map((env) => {
				const prod = env === 'prod';
				const host = prod ? 'shop.example.com' : 'dev.shop.example.com';
				const clients = [
					{
						clientId: 'shop-web',
						publicClient: true,
						redirectUris: [
							`https://${host}/*`,
							...(prod ? [] : ['http://localhost:5173/*'])
						],
						webOrigins: [`https://${host}`]
					},
					{
						clientId: 'shop-api',
						publicClient: false,
						serviceAccountsEnabled: true,
						attributes: { 'access.token.lifespan': prod ? '300' : '3600' }
					},
					{ clientId: 'admin-cli', publicClient: true }
				];
				const roles = [
					'admin',
					'support',
					'customer',
					...(prod ? [] : ['tester'])
				].map((name) => ({
					name,
					composite: name === 'admin'
				}));
				return [
					`realm-export.${env}.json`,
					{
						realm: 'shop',
						enabled: true,
						sslRequired: prod ? 'all' : 'external',
						registrationAllowed: !prod,
						accessTokenLifespan: prod ? 300 : 3600,
						// Exports don't keep a stable order, which is what makes them hard to compare.
						clients: prod ? [clients[2], clients[0], clients[1]] : clients,
						roles: { realm: prod ? roles.reverse() : roles },
						smtpServer: prod
							? {
									host: 'smtp.example.com',
									port: '587',
									starttls: 'true'
								}
							: {}
					}
				];
			})
		)
	},
	// 120 columns, wider than any screen; two order IDs repeat.
	{ file: '01-tables/25-wide-export', data: wideExport() },
	// Terse keys and one-letter codes, named by the JSON Schema beside them (`name.schema.json`).
	{
		file: '01-tables/41-orders-with-schema',
		data: legacyOrders(),
		schema: LEGACY_ORDERS_SCHEMA
	},
	// The schema beside it written from the data (`arbitrary-ui infer-schema`): enums, formats and
	// required fields with what each rests on; its three mistakes stay outside it, flagged.
	{
		file: '01-tables/64-orders-with-inferred-schema',
		data: EXPORTED_ORDERS,
		schema: schemaFromData(EXPORTED_ORDERS).schema
	},
	// Schemas split as generated ones are: two exports' schemas refer to one shared file of types.
	{
		file: '01-tables/58-invoices-with-shared-schema',
		data: invoices(),
		schema: INVOICES_SCHEMA,
		schemaFiles: { 'common.schema.json': ACCOUNTING_COMMON_SCHEMA }
	},
	{
		file: '01-tables/59-credit-notes-with-shared-schema',
		data: creditNotes(),
		schema: CREDIT_NOTES_SCHEMA,
		schemaFiles: { 'common.schema.json': ACCOUNTING_COMMON_SCHEMA }
	},
	// An API response whose schema is one $ref into the API's definitions, kept OpenAPI's way.
	{
		file: '02-objects/60-api-response-with-components',
		data: shipmentPage(),
		schema: {
			$ref: 'shipping-api.schema.json#/components/schemas/ShipmentPage'
		},
		schemaFiles: { 'shipping-api.schema.json': SHIPPING_API_SCHEMA }
	},
	// Ratings out of 5 that all run high: the schema's minimum and maximum set where the shading runs.
	{
		file: '01-tables/61-seller-ratings-with-schema',
		data: sellerRatings(),
		schema: SELLER_RATINGS_SCHEMA,
		hints: { rating: { scale: 'shade' }, onTime: { scale: 'bar' } }
	},
	// A payment's method is a card, a bank transfer or PayPal, each with its own fields: tabs show which.
	{
		file: '01-tables/69-payments-by-method',
		data: paymentsByMethod(),
		schema: PAYMENTS_SCHEMA
	},
	// Each event type has its own fields; the sample event's tabs show without opening anything.
	{
		file: '02-objects/70-webhook-deliveries',
		data: webhookDeliveries(),
		schema: WEBHOOK_SCHEMA
	},
	// A field few rows have starts hidden; the columns button's tooltip names it.
	{ file: '01-tables/62-contacts-with-rare-fax', data: contacts() },
	// Three rows: every one is in sight, so the toolbar holds only the switch to cards or code.
	{
		file: '01-tables/97-on-call-rota',
		data: [
			{
				from: '2026-12-07',
				to: '2026-12-14',
				primary: 'Mira Novak',
				backup: 'Tom Reyes',
				phone: '+1 202 555 0101'
			},
			{
				from: '2026-12-14',
				to: '2026-12-21',
				primary: 'Tom Reyes',
				backup: 'Priya Shah',
				phone: '+1 202 555 0102'
			},
			{
				from: '2026-12-21',
				to: '2026-12-28',
				primary: 'Priya Shah',
				backup: 'Mira Novak',
				phone: '+1 202 555 0103'
			}
		]
	},
	// A spreadsheet export read natively: types per column, packed tags as chips, JSON cells opened.
	{
		file: '01-tables/42-csv-export',
		raw: { ext: 'csv', text: shopExportCsv() },
		// A spreadsheet's headings, capitalized, aren't the shared labels' field names.
		labels: {
			Order: {
				cs: 'Objednávka',
				sk: 'Objednávka',
				uk: 'Замовлення'
			},
			Placed: {
				cs: 'Objednáno',
				sk: 'Objednané',
				uk: 'Замовлено'
			},
			Customer: {
				cs: 'Zákazník',
				sk: 'Zákazník',
				uk: 'Клієнт'
			},
			Email: {
				cs: 'E-mail',
				sk: 'E-mail',
				uk: 'Ел. пошта'
			},
			Zip: {
				cs: 'PSČ',
				sk: 'PSČ',
				uk: 'Індекс'
			},
			Total: {
				cs: 'Celkem',
				sk: 'Spolu',
				uk: 'Разом'
			},
			Currency: {
				cs: 'Měna',
				sk: 'Mena',
				uk: 'Валюта'
			},
			Paid: {
				cs: 'Zaplaceno',
				sk: 'Zaplatené',
				uk: 'Оплачено'
			},
			Tags: {
				cs: 'Štítky',
				sk: 'Štítky',
				uk: 'Теги'
			},
			Metadata: {
				cs: 'Metadata',
				sk: 'Metadáta',
				uk: 'Метадані'
			}
		}
	},
	// A bank's CSV export: the account's details before the transactions read as a record of them,
	// the transactions a table under it.
	{
		file: '01-tables/96-bank-statement',
		raw: { ext: 'csv', text: bankStatementCsv() },
		labels: {
			account: {
				cs: 'Účet',
				sk: 'Účet',
				uk: 'Рахунок'
			},
			iban: {
				en: 'IBAN',
				cs: 'IBAN',
				sk: 'IBAN',
				uk: 'IBAN'
			},
			currency: {
				cs: 'Měna',
				sk: 'Mena',
				uk: 'Валюта'
			},
			openingBalance: {
				cs: 'Počáteční zůstatek',
				sk: 'Počiatočný zostatok',
				uk: 'Початковий залишок'
			},
			closingBalance: {
				cs: 'Konečný zůstatek',
				sk: 'Konečný zostatok',
				uk: 'Кінцевий залишок'
			},
			periodStart: {
				cs: 'Od',
				sk: 'Od',
				uk: 'З'
			},
			periodEnd: {
				cs: 'Do',
				sk: 'Do',
				uk: 'По'
			},
			rows: {
				en: 'Transactions',
				cs: 'Pohyby',
				sk: 'Pohyby',
				uk: 'Операції'
			},
			Date: {
				cs: 'Datum',
				sk: 'Dátum',
				uk: 'Дата'
			},
			Amount: {
				cs: 'Částka',
				sk: 'Suma',
				uk: 'Сума'
			},
			Counterparty: {
				cs: 'Protistrana',
				sk: 'Protistrana',
				uk: 'Контрагент'
			},
			Message: {
				cs: 'Zpráva',
				sk: 'Správa',
				uk: 'Повідомлення'
			},
			Type: {
				cs: 'Typ',
				sk: 'Typ',
				uk: 'Тип'
			}
		}
	},
	// Logs as they're written, one example per format: rows with levels, times and messages.
	{
		file: '10-logs/43-json-lines',
		raw: { ext: 'log', text: jsonLinesLog() }
	},
	{ file: '10-logs/44-access-log', raw: { ext: 'log', text: accessLog() } },
	{ file: '10-logs/45-syslog', raw: { ext: 'log', text: syslogLog() } },
	{ file: '10-logs/46-java-app', raw: { ext: 'log', text: javaLog() } },
	{ file: '10-logs/47-logfmt', raw: { ext: 'log', text: logfmtLog() } },
	// XML in the shapes it most often holds data: a feed, a report with attributes and nesting, a
	// flat list, a nested build file with comments.
	{ file: '11-xml/73-rss-feed', raw: { ext: 'xml', text: rssFeed() } },
	{ file: '11-xml/74-junit-report', raw: { ext: 'xml', text: junitReport() } },
	{ file: '11-xml/75-sitemap', raw: { ext: 'xml', text: sitemap() } },
	{ file: '11-xml/76-maven-pom', raw: { ext: 'xml', text: mavenPom() } },
	// Wider than the screen: the product columns and the total stay put while the months scroll past.
	{
		file: '01-tables/33-pinned-columns',
		data: monthlyUnits(),
		hints: {
			sku: { pinned: 'left' },
			name: { pinned: 'left' },
			total: { pinned: 'right' }
		},
		labels: THING_NAME
	},
	// Database exports that tag each value with its type: read as the values, so dates format,
	// totals sort as numbers and big integers stay exact.
	{ file: '07-database-exports/34-mongodb-export', data: mongoOrders() },
	{ file: '07-database-exports/35-dynamodb-scan', data: dynamoScan() },
	{
		file: '07-database-exports/36-firestore-documents',
		data: firestoreDocuments()
	},
	// Tables in tables ten levels deep: a company down to the lines a commit changed.
	{
		file: '02-objects/49-ten-levels-deep',
		data: deepNesting(),
		labels: {
			...THING_NAME,
			founded: {
				cs: 'Rok založení',
				sk: 'Rok založenia',
				uk: 'Рік заснування'
			},
			departments: {
				cs: 'Oddělení',
				sk: 'Oddelenia',
				uk: 'Відділи'
			},
			head: {
				cs: 'Vedoucí',
				sk: 'Vedúci',
				uk: 'Керівник'
			},
			headcount: {
				cs: 'Počet lidí',
				sk: 'Počet ľudí',
				uk: 'Працівників'
			},
			projects: {
				cs: 'Projekty',
				sk: 'Projekty',
				uk: 'Проєкти'
			},
			code: {
				cs: 'Kód',
				sk: 'Kód',
				uk: 'Код'
			},
			budget: {
				cs: 'Rozpočet',
				sk: 'Rozpočet',
				uk: 'Бюджет'
			},
			epics: {
				cs: 'Epiky',
				sk: 'Epiky',
				uk: 'Епіки'
			},
			owner: {
				cs: 'Vlastník',
				sk: 'Vlastník',
				uk: 'Відповідальний'
			},
			progress: {
				cs: 'Postup',
				sk: 'Postup',
				uk: 'Прогрес'
			},
			sprints: {
				cs: 'Sprinty',
				sk: 'Šprinty',
				uk: 'Спринти'
			},
			goal: {
				cs: 'Cíl',
				sk: 'Cieľ',
				uk: 'Мета'
			},
			tasks: {
				cs: 'Úkoly',
				sk: 'Úlohy',
				uk: 'Завдання'
			},
			key: {
				cs: 'Klíč',
				sk: 'Kľúč',
				uk: 'Ключ'
			},
			title: {
				cs: 'Název',
				sk: 'Názov',
				uk: 'Назва'
			},
			assignee: {
				cs: 'Řešitel',
				sk: 'Riešiteľ',
				uk: 'Виконавець'
			},
			points: {
				cs: 'Body',
				sk: 'Body',
				uk: 'Бали'
			},
			subtasks: {
				cs: 'Dílčí úkoly',
				sk: 'Podúlohy',
				uk: 'Підзавдання'
			},
			done: {
				cs: 'Hotovo',
				sk: 'Hotové',
				uk: 'Виконано'
			},
			commits: {
				cs: 'Commity',
				sk: 'Commity',
				uk: 'Коміти'
			},
			author: {
				cs: 'Autor',
				sk: 'Autor',
				uk: 'Автор'
			},
			committedAt: {
				cs: 'Čas commitu',
				sk: 'Čas commitu',
				uk: 'Час коміту'
			},
			message: {
				cs: 'Zpráva',
				sk: 'Správa',
				uk: 'Повідомлення'
			},
			files: {
				cs: 'Soubory',
				sk: 'Súbory',
				uk: 'Файли'
			},
			path: {
				cs: 'Cesta',
				sk: 'Cesta',
				uk: 'Шлях'
			},
			additions: {
				cs: 'Přidáno',
				sk: 'Pridané',
				uk: 'Додано'
			},
			deletions: {
				cs: 'Odebráno',
				sk: 'Odobrané',
				uk: 'Видалено'
			},
			// A diff's lines, not an order's.
			lines: {
				cs: 'Řádky',
				sk: 'Riadky',
				uk: 'Рядки'
			},
			line: {
				cs: 'Řádek',
				sk: 'Riadok',
				uk: 'Рядок'
			},
			op: {
				cs: 'Změna',
				sk: 'Zmena',
				uk: 'Зміна'
			},
			text: {
				cs: 'Text',
				sk: 'Text',
				uk: 'Текст'
			}
		}
	},
	// Networks in the JSON shapes graph tools write: drawn, coloured by group, placed where they say.
	{ file: '08-graphs/51-character-network', data: characterNetwork() },
	{ file: '08-graphs/52-volunteer-network', data: volunteerNetwork() },
	{ file: '08-graphs/53-metro-map', data: metroMap() },
	{ file: '08-graphs/54-research-network', data: researchNetwork() },
	// A table that is a network: flights between airports.
	{ file: '08-graphs/55-flights', data: flights() },
	{
		file: '02-objects/57-kubernetes-manifests',
		raw: { ext: 'yaml', text: KUBERNETES_MANIFESTS }
	},
	// The GraphQL response with only its products shown (`select`); other hints keep the
	// response's own paths.
	{
		file: '02-objects/68-one-part-of-a-response',
		data: graphqlShop(),
		hints: {
			$: { select: '$.data.search.nodes', heading: 'Products' },
			'$.data.search.nodes[].id': { hidden: true },
			'$.data.search.nodes[].__typename': { hidden: true }
		}
	},
	...messyData()
];

/** Writes a file formatted by the repo's Prettier config, so regenerating doesn't fight `npm run format`. */
async function write(path: string, text: string) {
	const options = await resolveConfig(path);
	writeFileSync(path, await format(text, { ...options, filepath: path }));
}

/** Holds the files markdown pages' blocks are made from; written whole each run, so a removed block leaves none behind. */
const BLOCKS = join(OUT, 'blocks');

rmSync(BLOCKS, { recursive: true, force: true });

/** Writes a page's blocks to `blocks/<page>/`: JSON and YAML formatted, other formats as built. */
async function writeBlocks(page: string, blocks: Record<string, BlockFile>) {
	const dir = join(BLOCKS, page);
	mkdirSync(dir, { recursive: true });
	for (const [name, block] of Object.entries(blocks)) {
		const path = join(dir, name);
		if (/\.(json|ya?ml)$/.test(name)) await write(path, block.text);
		else writeFileSync(path, block.text);
		if (block.hints)
			await write(
				join(dir, name.replace(/\.[^.]+$/, '.hints.json')),
				formatHints(block.hints)
			);
	}
}

for (const e of examples) {
	const base = join(OUT, e.file);
	if (e.blocks) await writeBlocks(basename(e.file), e.blocks);
	if (e.files) {
		mkdirSync(base, { recursive: true });
		for (const [name, data] of Object.entries(e.files))
			// Text (a CSV) as built; Prettier has no formatter for it.
			if (typeof data === 'string') writeFileSync(join(base, name), data);
			else if (name.endsWith('.hints.json'))
				await write(join(base, name), formatHints(data as Hints));
			else await write(join(base, name), JSON.stringify(data));
		console.log(`wrote ${e.file}/`);
		continue;
	}
	mkdirSync(dirname(base), { recursive: true });
	// Huge files skip formatting: indentation would add megabytes for nothing.
	if (HUGE.includes(`${e.file}.json`))
		writeFileSync(`${base}.json`, JSON.stringify(e.data));
	// Markdown formatted as `npm run format` would; Prettier has no CSV formatter: written as built.
	else if (e.raw?.ext === 'md') await write(`${base}.md`, e.raw.text);
	else if (e.raw) writeFileSync(`${base}.${e.raw.ext}`, e.raw.text);
	else await write(`${base}.json`, e.text ?? JSON.stringify(e.data));
	if (e.hints) await write(`${base}.hints.json`, formatHints(e.hints as Hints));
	if (e.labels) await write(`${base}.labels.json`, JSON.stringify(e.labels));
	if (e.css) await write(`${base}.css`, e.css);
	if (e.schema) await write(`${base}.schema.json`, JSON.stringify(e.schema));
	for (const [name, s] of Object.entries(e.schemaFiles ?? {}))
		await write(join(dirname(base), name), JSON.stringify(s));
	console.log(`wrote ${e.file}`);
}

// A plugin's examples, by its own generator.
for (const pkg of readdirSync(join(import.meta.dirname, '..', 'packages'))) {
	const script = join(
		import.meta.dirname,
		'..',
		'packages',
		pkg,
		'scripts',
		'generate-examples.ts'
	);
	if (existsSync(script))
		execFileSync(process.execPath, [script], { stdio: 'inherit' });
}
