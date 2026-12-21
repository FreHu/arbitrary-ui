/**
 * Writes the built-in examples to packages/examples/src/NN-category/ as NN-name.json (+ .aui.json,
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
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { auiFile } from './examples/aui-file.ts';
import {
	FOLDER_AUI,
	formatAui,
	isAuiFile,
	isDataFile,
	parseResponse,
	schemaFromData,
	sidecarNames
} from './examples/core.ts';
import {
	accessLog,
	errorLog,
	LOG_LEVEL,
	ACCOUNTING_COMMON_SCHEMA,
	apiResponsesCompared,
	payrollRuns,
	reorderedConfig,
	bankStatementCsv,
	requestTimingsCsv,
	characterNetwork,
	deepNesting,
	EXPORTED_ORDERS,
	flights,
	graphqlShop,
	type AuiOptions,
	invoices,
	INVOICES_SCHEMA,
	jsonLinesLog,
	junitReport,
	KUBERNETES_MANIFESTS,
	PYTHON_PROJECT,
	LEGACY_ORDERS_SCHEMA,
	legacyOrders,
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
	shipmentPage,
	SHIPPING_API_SCHEMA,
	shopExportCsv,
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
	formatsPage,
	moreChartsTutorial,
	shapingATable,
	formulasTutorial,
	valuesTutorial,
	welcome,
	whatToolsGetWrong
} from './examples/pages.ts';
import { messyData } from './examples/messy-data.ts';
import { whereItRuns } from './examples/where-it-runs.ts';

const OUT = join(import.meta.dirname, '..', 'packages', 'examples', 'src');

/** Lists examples too big for the repository; written locally and gitignored. */
const HUGE = ['fixtures/huge-table.json'];

const examples: Example[] = [
	// The first thing a visitor sees: the app explained by a document it lays out.
	welcome(),
	...whereItRuns(),
	shapingATable(),
	formulasTutorial(),
	chartsTutorial(),
	whatToolsGetWrong(),
	apiResponseTutorial(),
	valuesTutorial(),
	moreChartsTutorial(),
	formatsPage(),
	{
		file: 'tables/orders',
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
		file: 'tables/orders-with-nested-objects',
		data: nestedOrders(30).map((order) => {
			const shown: Partial<typeof order> = { ...order };
			delete shown.notes;
			return shown;
		})
	},
	{
		file: 'options-and-schemas/totals-across-currencies',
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
		auiOptions: {
			$: { pageSize: 15 },
			amount: { aggregate: 'sum', convert: { to: 'EUR', rate: 'exchangeRate' } }
		}
	},
	{
		file: 'options-and-schemas/orders-with-options-and-css',
		data: orders(40),
		auiOptions: {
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
		// The options' shorter headings in every language, over the shared labels' longer ones.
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
	{ file: 'tables/2000-orders', data: orders(2000) },
	{ file: 'fixtures/huge-table', data: orders(100_000) },
	{ file: 'fixtures/problem-child', text: problemText },
	{
		// i18n bundle: en is complete, fr misses a few keys, de misses more and has one en lacks.
		file: 'comparisons/translations',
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
		file: 'fixtures/environment-config',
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
		file: 'comparisons/price-list-changes',
		files: (() => {
			const { september, october } = priceLists();
			return {
				'price-list.2026-09.csv': september,
				'price-list.2026-10.csv': october,
				'aui.json': auiFile({}, THING_NAME)
			};
		})()
	},
	{
		// Two versions of one API: v2 adds an endpoint, a parameter in front, and changes a response.
		file: 'comparisons/api-versions',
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
		// Two files sharing field names, worded in three languages by their folder's aui.json.
		file: 'options-and-schemas/labels-in-three-languages',
		files: ordersAndInvoices()
	},
	{
		// One request made twice: the options beside the responses leave out what always differs,
		// so only the changed delivery date counts.
		file: 'comparisons/api-responses-and-their-noise',
		files: apiResponsesCompared()
	},
	{
		// The same request made twice, no rules yet: the comparison offers to leave out what always
		// differs, and a field's menu the rules that would let its differences pass.
		file: 'fixtures/api-responses-without-rules',
		files: apiResponsesCompared(false)
	},
	{
		// Two months of payroll: a raise marked as expected, one that didn't happen, a bonus nobody
		// explained, a leaver and a new hire with notes.
		file: 'comparisons/expected-changes',
		files: payrollRuns()
	},
	{
		// A config whose keys moved: only the changed connection string is a difference.
		file: 'comparisons/order-does-not-count',
		files: reorderedConfig()
	},
	{
		// .NET layering: the base file holds defaults, each environment overrides a few keys.
		file: 'comparisons/config-per-environment',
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
	// 120 columns, wider than any screen; two order IDs repeat.
	{ file: 'fixtures/wide-export', data: wideExport() },
	// Terse keys and one-letter codes, named by the JSON Schema beside them (`name.schema.json`).
	{
		file: 'options-and-schemas/codes-named-by-a-schema',
		data: legacyOrders(),
		schema: LEGACY_ORDERS_SCHEMA
	},
	// The schema beside it written from the data (`arbitrary-ui infer-schema`): enums, formats and
	// required fields with what each rests on; its three mistakes stay outside it, flagged.
	{
		file: 'options-and-schemas/a-schema-written-from-the-data',
		data: EXPORTED_ORDERS,
		schema: schemaFromData(EXPORTED_ORDERS).schema
	},
	// Schemas split as generated ones are: two exports' schemas refer to one shared file of types.
	{
		file: 'options-and-schemas/invoices-with-shared-schema',
		data: invoices(),
		schema: INVOICES_SCHEMA,
		schemaFiles: { 'common.schema.json': ACCOUNTING_COMMON_SCHEMA }
	},
	// An API response whose schema is one $ref into the API's definitions, kept OpenAPI's way.
	{
		file: 'api-responses/api-response-with-components',
		data: shipmentPage(),
		schema: {
			$ref: 'shipping-api.schema.json#/components/schemas/ShipmentPage'
		},
		schemaFiles: { 'shipping-api.schema.json': SHIPPING_API_SCHEMA }
	},
	// A payment's method is a card, a bank transfer or PayPal, each with its own fields: tabs show which.
	{
		file: 'options-and-schemas/payments-by-method',
		data: paymentsByMethod(),
		schema: PAYMENTS_SCHEMA
	},
	// Each event type has its own fields; the sample event's tabs show without opening anything.
	{
		file: 'api-responses/webhook-deliveries',
		data: webhookDeliveries(),
		schema: WEBHOOK_SCHEMA
	},
	// A spreadsheet export read natively: types per column, JSON cells opened, and the tags packed
	// into a cell read as a list at the separator its aui file names.
	{
		file: 'tables/csv-export',
		raw: { ext: 'csv', text: shopExportCsv() },
		auiOptions: { Tags: { separator: ';' } },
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
		file: 'tables/bank-statement',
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
	// Measurements pasted as they come, no options: request timings with a long tail, where the mean,
	// median and p99 tell different stories, and timeouts that leave a duration empty.
	{
		file: 'charts-and-graphs/request-timings',
		raw: { ext: 'csv', text: requestTimingsCsv() },
		labels: {
			time: { cs: 'Čas', sk: 'Čas', uk: 'Час' },
			method: { cs: 'Metoda', sk: 'Metóda', uk: 'Метод' },
			endpoint: { cs: 'Adresa', sk: 'Adresa', uk: 'Адреса' },
			status: { cs: 'Stav', sk: 'Stav', uk: 'Статус' },
			duration_ms: {
				en: 'Duration',
				cs: 'Doba odezvy',
				sk: 'Doba odozvy',
				uk: 'Час відповіді'
			},
			response_bytes: {
				en: 'Response size',
				cs: 'Velikost odpovědi',
				sk: 'Veľkosť odpovede',
				uk: 'Розмір відповіді'
			}
		}
	},
	// Logs as they're written: a structured log and a web server's, rows with levels, times and messages.
	{
		file: 'logs-and-formats/json-lines',
		raw: { ext: 'log', text: jsonLinesLog() }
	},
	{
		file: 'logs-and-formats/access-log',
		raw: { ext: 'log', text: accessLog() }
	},
	// Four weeks of errors from two time zones, opened on when in the week they happen.
	{
		file: 'logs-and-formats/when-errors-happen',
		raw: { ext: 'log', text: errorLog() },
		auiOptions: { $: { weekHours: 'time' } }
	},
	// XML in the shapes it most often holds data: a feed, and a report with attributes and nesting.
	{ file: 'logs-and-formats/rss-feed', raw: { ext: 'xml', text: rssFeed() } },
	{
		file: 'logs-and-formats/junit-report',
		raw: { ext: 'xml', text: junitReport() }
	},
	// Wider than the screen: the product columns and the total stay put while the months scroll past.
	{
		file: 'tables/wide-table-with-pinned-columns',
		data: monthlyUnits(),
		auiOptions: {
			sku: { pinned: 'start' },
			name: { pinned: 'start' },
			total: { pinned: 'end' }
		},
		labels: THING_NAME
	},
	// Database exports that tag each value with its type: read as the values, so dates format,
	// totals sort as numbers and big integers stay exact.
	{ file: 'tables/mongodb-export', data: mongoOrders() },
	// Tables in tables ten levels deep: a company down to the lines a commit changed.
	{
		file: 'api-responses/ten-levels-deep',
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
	// Networks in the JSON shapes graph tools write: drawn, colored by group, placed where they say.
	{ file: 'charts-and-graphs/a-network', data: characterNetwork() },
	{ file: 'fixtures/volunteer-network', data: volunteerNetwork() },
	{ file: 'charts-and-graphs/metro-map', data: metroMap() },
	{ file: 'charts-and-graphs/research-network', data: researchNetwork() },
	// A table that is a network: flights between airports.
	{ file: 'charts-and-graphs/a-table-as-a-network', data: flights() },
	{
		file: 'logs-and-formats/kubernetes-manifests',
		raw: { ext: 'yaml', text: KUBERNETES_MANIFESTS }
	},
	// A Python project's settings, as TOML: tables, arrays of tables, dates.
	{
		file: 'logs-and-formats/python-project',
		raw: { ext: 'toml', text: PYTHON_PROJECT }
	},
	// The GraphQL response with only its products shown (`select`); other options keep the
	// response's own paths.
	{
		file: 'api-responses/showing-one-part-of-a-response',
		data: graphqlShop(),
		auiOptions: {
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
		if (block.auiOptions)
			await write(
				join(dir, sidecarNames(name).aui),
				formatAui(block.auiOptions)
			);
	}
}

/** Writes the files a page embeds to the folder named as it, JSON and YAML formatted, other formats as built. */
async function writeBeside(dir: string, files: Record<string, BlockFile>) {
	mkdirSync(dir, { recursive: true });
	for (const [name, file] of Object.entries(files)) {
		const path = join(dir, name);
		if (/\.(json|ya?ml)$/.test(name)) await write(path, file.text);
		else writeFileSync(path, file.text);
	}
}

for (const e of examples) {
	const base = join(OUT, e.file);
	if (e.blocks) await writeBlocks(basename(e.file), e.blocks);
	if (e.beside) await writeBeside(base, e.beside);
	if (e.files) {
		mkdirSync(base, { recursive: true });
		for (const [name, data] of Object.entries(e.files))
			// Text (a CSV) as built; Prettier has no formatter for it.
			if (typeof data === 'string') writeFileSync(join(base, name), data);
			else if (isAuiFile(name))
				await write(join(base, name), formatAui(data as AuiOptions));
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
	const side = sidecarNames(`${base}.${e.raw?.ext ?? 'json'}`);
	if (e.auiOptions || e.labels)
		await write(
			side.aui,
			formatAui(auiFile(e.auiOptions as AuiOptions, e.labels))
		);
	if (e.css) await write(side.css, e.css);
	if (e.schema) await write(side.schema, JSON.stringify(e.schema));
	for (const [name, s] of Object.entries(e.schemaFiles ?? {}))
		await write(join(dirname(base), name), JSON.stringify(s));
	console.log(`wrote ${e.file}`);
}

/** Holds the fields' wording in other languages that every category may share, written by hand. */
const SHARED_LABELS = JSON.parse(
	readFileSync(
		join(import.meta.dirname, 'examples', 'shared-labels.json'),
		'utf8'
	)
) as AuiOptions;

/** Collects every object key in `value`, at any depth. */
function keysIn(value: unknown, into = new Set<string>()): Set<string> {
	if (Array.isArray(value)) for (const v of value) keysIn(v, into);
	else if (value && typeof value === 'object')
		for (const [k, v] of Object.entries(value)) {
			into.add(k);
			keysIn(v, into);
		}
	return into;
}

const MARKDOWN = /\.(md|markdown)$/i;

/** Lists the data files that hold `name`'s fields: itself, or for a markdown page its block files. */
function filesWithFields(dir: string, name: string): string[] {
	if (!isDataFile(name)) return [];
	// Reading a markdown page would load code coloring; its data is in its block files.
	if (!MARKDOWN.test(name)) return [join(dir, name)];
	const blocks = join(BLOCKS, name.replace(/\.[^.]+$/, ''));
	if (!existsSync(blocks)) return [];
	return readdirSync(blocks)
		.filter((b) => isDataFile(b) && !MARKDOWN.test(b))
		.map((b) => join(blocks, b));
}

/** Reads a data file as the app does; messy data that doesn't read holds no fields to word. */
function fieldsOf(path: string): unknown {
	try {
		return parseResponse(readFileSync(path, 'utf8'), basename(path)).value;
	} catch {
		return undefined;
	}
}

// Each category's aui.json words the shared fields its own data files hold, and no others: a folder's
// aui.json applies to its own folder only, so no file above the categories can word them all.
for (const category of readdirSync(OUT, { withFileTypes: true })) {
	if (!category.isDirectory() || category.name === 'blocks') continue;
	const dir = join(OUT, category.name);
	const fields = new Set<string>();
	for (const f of readdirSync(dir, { withFileTypes: true }))
		if (f.isFile() && !HUGE.includes(`${category.name}/${f.name}`))
			for (const path of filesWithFields(dir, f.name))
				keysIn(fieldsOf(path), fields);
	const words = Object.fromEntries(
		Object.entries(SHARED_LABELS).filter(([field]) => fields.has(field))
	);
	const path = join(dir, FOLDER_AUI);
	if (!Object.keys(words).length) {
		rmSync(path, { force: true });
		continue;
	}
	await write(path, formatAui(words));
	console.log(`wrote ${category.name}/${FOLDER_AUI}`);
}

// A file a page embeds sits in a folder of its own, which its category's aui.json doesn't reach: its
// own aui file words the shared fields it holds, under its options.
for (const e of examples)
	for (const [name, file] of Object.entries(e.beside ?? {})) {
		const path = join(OUT, e.file, name);
		const fields = keysIn(fieldsOf(path));
		const words = Object.fromEntries(
			Object.entries(SHARED_LABELS).filter(([field]) => fields.has(field))
		);
		if (!file.auiOptions && !Object.keys(words).length) continue;
		await write(
			sidecarNames(path).aui,
			formatAui(
				Object.fromEntries(
					[
						...new Set([
							...Object.keys(words),
							...Object.keys(file.auiOptions ?? {})
						])
					].map((k) => [
						k,
						{ ...(words[k] as object), ...(file.auiOptions?.[k] as object) }
					])
				) as AuiOptions
			)
		);
		console.log(`wrote ${e.file}/${sidecarNames(name).aui}`);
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
