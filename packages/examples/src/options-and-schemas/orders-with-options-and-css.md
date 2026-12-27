# Options and CSS on one table

Two files beside the data shape this table. The aui file picks the columns, the page size, the short headings, the decimals and the status colors. The CSS file changes how it looks.

```json #orders
[
	{
		"id": 100000,
		"orderNumber": "ORD-202600001",
		"customer": "Ann Berg",
		"city": "Vienna",
		"status": "cancelled",
		"items": 1,
		"amount": 1830.91,
		"currency": "EUR",
		"createdAt": "2026-01-15T20:52:28.608Z",
		"express": true
	},
	{
		"id": 100001,
		"orderNumber": "ORD-202600002",
		"customer": "Jan Horvat",
		"city": "Vienna",
		"status": "shipped",
		"items": 3,
		"amount": 915.17,
		"currency": "CZK",
		"createdAt": "2026-08-07T08:20:20.809Z",
		"express": false
	},
	{
		"id": 100002,
		"orderNumber": "ORD-202600003",
		"customer": "Bob Silva",
		"city": "Brno",
		"status": "shipped",
		"items": 1,
		"amount": 1403.02,
		"currency": "USD",
		"createdAt": "2026-04-11T06:31:08.263Z",
		"express": true
	},
	{
		"id": 100003,
		"orderNumber": "ORD-202600004",
		"customer": "Jan Novak",
		"city": "Brno",
		"status": "shipped",
		"items": 1,
		"amount": 32.5,
		"currency": "CZK",
		"createdAt": "2026-08-05T09:24:34.186Z",
		"express": true
	},
	{
		"id": 100004,
		"orderNumber": "ORD-202600005",
		"customer": "Dan Berg",
		"city": "Prague",
		"status": "paid",
		"items": 2,
		"amount": 244.55,
		"currency": "EUR",
		"createdAt": "2026-07-19T06:32:30.362Z",
		"express": false
	},
	{
		"id": 100005,
		"orderNumber": "ORD-202600006",
		"customer": "Ann Silva",
		"city": "Vienna",
		"status": "delivered",
		"items": 9,
		"amount": 587,
		"currency": "EUR",
		"createdAt": "2026-03-13T00:52:58.594Z",
		"express": false
	},
	{
		"id": 100006,
		"orderNumber": "ORD-202600007",
		"customer": "Cleo Smith",
		"city": "Prague",
		"status": "shipped",
		"items": 1,
		"amount": 0.01,
		"currency": "CZK",
		"createdAt": "2026-08-01T19:28:12.441Z",
		"express": true
	},
	{
		"id": 100007,
		"orderNumber": "ORD-202600008",
		"customer": "Cleo Kowalski",
		"city": "Bratislava",
		"status": "delivered",
		"items": 2,
		"amount": 1018.78,
		"currency": "USD",
		"createdAt": "2026-05-22T00:19:37.441Z",
		"express": false
	},
	{
		"id": 100008,
		"orderNumber": "ORD-202600009",
		"customer": "Filip Horvat",
		"city": "Prague",
		"status": "refunded",
		"items": 1,
		"amount": 192.23,
		"currency": "USD",
		"createdAt": "2026-07-20T03:55:49.370Z",
		"express": true
	},
	{
		"id": 100009,
		"orderNumber": "ORD-202600010",
		"customer": "Ann Novak",
		"city": "Bratislava",
		"status": "pending",
		"items": 1,
		"amount": 648.43,
		"currency": "CZK",
		"createdAt": "2026-04-27T20:28:38.220Z",
		"express": false
	},
	{
		"id": 100010,
		"orderNumber": "ORD-202600011",
		"customer": "Bob Novak",
		"city": "Bratislava",
		"status": "delivered",
		"items": 5,
		"amount": 1224,
		"currency": "EUR",
		"createdAt": "2026-03-17T04:54:09.606Z",
		"express": false
	},
	{
		"id": 100011,
		"orderNumber": "ORD-202600012",
		"customer": "Bob Novak",
		"city": "Brno",
		"status": "shipped",
		"items": 6,
		"amount": 1855.31,
		"currency": "CZK",
		"createdAt": "2026-03-06T20:21:42.946Z",
		"express": false
	},
	{
		"id": 100012,
		"orderNumber": "ORD-202600013",
		"customer": "Cleo Novak",
		"city": "Warsaw",
		"status": "pending",
		"items": 3,
		"amount": 1815.36,
		"currency": "EUR",
		"createdAt": "2026-07-29T03:35:08.723Z",
		"express": false
	},
	{
		"id": 100013,
		"orderNumber": "ORD-202600014",
		"customer": "Jan Berg",
		"city": "Prague",
		"status": "delivered",
		"items": 7,
		"amount": 1647.91,
		"currency": "USD",
		"createdAt": "2026-09-24T14:46:05.548Z",
		"express": true
	},
	{
		"id": 100014,
		"orderNumber": "ORD-202600015",
		"customer": "Hugo Novak",
		"city": "Oslo",
		"status": "delivered",
		"items": 8,
		"amount": 1739.23,
		"currency": "CZK",
		"createdAt": "2026-06-07T10:58:25.828Z",
		"express": false
	},
	{
		"id": 100015,
		"orderNumber": "ORD-202600016",
		"customer": "Ann Novak",
		"city": "Prague",
		"status": "delivered",
		"items": 6,
		"amount": 19.17,
		"currency": "EUR",
		"createdAt": "2026-05-18T13:37:09.343Z",
		"express": false
	},
	{
		"id": 100016,
		"orderNumber": "ORD-202600017",
		"customer": "Ann Müller",
		"city": "Brno",
		"status": "shipped",
		"items": 3,
		"amount": 8.51,
		"currency": "CZK",
		"createdAt": "2026-03-07T16:48:33.487Z",
		"express": false
	},
	{
		"id": 100017,
		"orderNumber": "ORD-202600018",
		"customer": "Ann Svoboda",
		"city": "Warsaw",
		"status": "shipped",
		"items": 1,
		"amount": 2079.81,
		"currency": "EUR",
		"createdAt": "2026-06-14T07:08:42.707Z",
		"express": true
	},
	{
		"id": 100018,
		"orderNumber": "ORD-202600019",
		"customer": "Greta Smith",
		"city": "Vienna",
		"status": "shipped",
		"items": 1,
		"amount": 293.84,
		"currency": "CZK",
		"createdAt": "2026-03-26T19:38:16.806Z",
		"express": true
	},
	{
		"id": 100019,
		"orderNumber": "ORD-202600020",
		"customer": "Filip Müller",
		"city": "Vienna",
		"status": "pending",
		"items": 3,
		"amount": 207.76,
		"currency": "EUR",
		"createdAt": "2026-09-25T05:32:36.078Z",
		"express": false
	},
	{
		"id": 100020,
		"orderNumber": "ORD-202600021",
		"customer": "Ann Novak",
		"city": "Brno",
		"status": "delivered",
		"items": 3,
		"amount": 2069.73,
		"currency": "EUR",
		"createdAt": "2026-09-15T16:15:22.262Z",
		"express": true
	},
	{
		"id": 100021,
		"orderNumber": "ORD-202600022",
		"customer": "Jan Novak",
		"city": "Brno",
		"status": "cancelled",
		"items": 1,
		"amount": 46.19,
		"currency": "USD",
		"createdAt": "2026-02-08T11:08:08.410Z",
		"express": false
	},
	{
		"id": 100022,
		"orderNumber": "ORD-202600023",
		"customer": "Ann Müller",
		"city": "Prague",
		"status": "paid",
		"items": 8,
		"amount": 476.57,
		"currency": "EUR",
		"createdAt": "2026-09-01T19:54:01.933Z",
		"express": false
	},
	{
		"id": 100023,
		"orderNumber": "ORD-202600024",
		"customer": "Ann Smith",
		"city": "Warsaw",
		"status": "delivered",
		"items": 2,
		"amount": 809.84,
		"currency": "USD",
		"createdAt": "2026-09-30T22:50:36.209Z",
		"express": false
	},
	{
		"id": 100024,
		"orderNumber": "ORD-202600025",
		"customer": "Ann Novak",
		"city": "Prague",
		"status": "cancelled",
		"items": 4,
		"amount": 1639.92,
		"currency": "CZK",
		"createdAt": "2026-07-25T06:05:43.744Z",
		"express": true
	},
	{
		"id": 100025,
		"orderNumber": "ORD-202600026",
		"customer": "Dan Novak",
		"city": "Prague",
		"status": "refunded",
		"items": 3,
		"amount": 338.46,
		"currency": "USD",
		"createdAt": "2026-08-20T15:06:43.264Z",
		"express": false
	},
	{
		"id": 100026,
		"orderNumber": "ORD-202600027",
		"customer": "Ann Smith",
		"city": "Bratislava",
		"status": "refunded",
		"items": 6,
		"amount": 205.29,
		"currency": "USD",
		"createdAt": "2026-01-01T05:08:03.352Z",
		"express": false
	},
	{
		"id": 100027,
		"orderNumber": "ORD-202600028",
		"customer": "Ann Müller",
		"city": "Bratislava",
		"status": "shipped",
		"items": 4,
		"amount": 1321.86,
		"currency": "USD",
		"createdAt": "2026-05-16T04:13:54.218Z",
		"express": true
	},
	{
		"id": 100028,
		"orderNumber": "ORD-202600029",
		"customer": "Ann Smith",
		"city": "Brno",
		"status": "paid",
		"items": 7,
		"amount": 417.33,
		"currency": "EUR",
		"createdAt": "2026-07-22T14:43:58.293Z",
		"express": false
	},
	{
		"id": 100029,
		"orderNumber": "ORD-202600030",
		"customer": "Dan Svoboda",
		"city": "Prague",
		"status": "refunded",
		"items": 6,
		"amount": 539.77,
		"currency": "EUR",
		"createdAt": "2026-04-05T10:18:40.082Z",
		"express": true
	},
	{
		"id": 100030,
		"orderNumber": "ORD-202600031",
		"customer": "Ann Smith",
		"city": "Prague",
		"status": "paid",
		"items": 1,
		"amount": 1755.08,
		"currency": "USD",
		"createdAt": "2026-07-17T23:27:30.025Z",
		"express": true
	},
	{
		"id": 100031,
		"orderNumber": "ORD-202600032",
		"customer": "Dan Silva",
		"city": "Prague",
		"status": "pending",
		"items": 2,
		"amount": 309.74,
		"currency": "EUR",
		"createdAt": "2026-08-14T10:58:28.829Z",
		"express": false
	},
	{
		"id": 100032,
		"orderNumber": "ORD-202600033",
		"customer": "Ann Smith",
		"city": "Brno",
		"status": "shipped",
		"items": 7,
		"amount": 245.8,
		"currency": "CZK",
		"createdAt": "2026-01-22T19:05:44.486Z",
		"express": false
	},
	{
		"id": 100033,
		"orderNumber": "ORD-202600034",
		"customer": "Bob Müller",
		"city": "Prague",
		"status": "delivered",
		"items": 2,
		"amount": 2057.44,
		"currency": "USD",
		"createdAt": "2026-03-23T11:09:59.197Z",
		"express": false
	},
	{
		"id": 100034,
		"orderNumber": "ORD-202600035",
		"customer": "Ann Novak",
		"city": "Berlin",
		"status": "refunded",
		"items": 7,
		"amount": 1462.9,
		"currency": "USD",
		"createdAt": "2026-02-09T02:10:46.791Z",
		"express": false
	},
	{
		"id": 100035,
		"orderNumber": "ORD-202600036",
		"customer": "Eva Smith",
		"city": "Prague",
		"status": "pending",
		"items": 8,
		"amount": 76.24,
		"currency": "EUR",
		"createdAt": "2026-03-09T14:15:20.813Z",
		"express": false
	},
	{
		"id": 100036,
		"orderNumber": "ORD-202600037",
		"customer": "Ann Novak",
		"city": "Prague",
		"status": "cancelled",
		"items": 1,
		"amount": 215.79,
		"currency": "CZK",
		"createdAt": "2026-05-14T01:28:50.692Z",
		"express": false
	},
	{
		"id": 100037,
		"orderNumber": "ORD-202600038",
		"customer": "Dan Svoboda",
		"city": "Prague",
		"status": "paid",
		"items": 5,
		"amount": 679.2,
		"currency": "EUR",
		"createdAt": "2026-02-05T16:57:08.775Z",
		"express": false
	},
	{
		"id": 100038,
		"orderNumber": "ORD-202600039",
		"customer": "Eva Novak",
		"city": "Brno",
		"status": "delivered",
		"items": 7,
		"amount": 1737.88,
		"currency": "EUR",
		"createdAt": "2026-03-15T03:17:48.433Z",
		"express": true
	},
	{
		"id": 100039,
		"orderNumber": "ORD-202600040",
		"customer": "Iris Novak",
		"city": "Prague",
		"status": "delivered",
		"items": 1,
		"amount": 948.32,
		"currency": "CZK",
		"createdAt": "2026-05-13T00:21:05.807Z",
		"express": false
	}
]
```

Because of the options, the page shows 15 rows, Qty instead of Items, Placed as the day alone, and the amounts without cents. Refunded orders are amber, and delivered and cancelled ones gray. The aui file beside the data holds them as:

```json #options
{
	"$": {
		"columns": [
			"orderNumber",
			"customer",
			"status",
			"items",
			"amount",
			"createdAt"
		],
		"pageSize": 15
	},
	"orderNumber": {
		"label": {
			"en": "Order",
			"cs": "Objednávka",
			"sk": "Objednávka",
			"uk": "Замовлення"
		}
	},
	"items": {
		"label": {
			"en": "Qty",
			"cs": "Ks",
			"sk": "Ks",
			"uk": "К-сть"
		}
	},
	"amount": {
		"decimals": 0
	},
	"createdAt": {
		"label": {
			"en": "Placed",
			"cs": "Objednáno",
			"sk": "Objednané",
			"uk": "Замовлено"
		},
		"dateFormat": "date"
	},
	"status": {
		"tones": {
			"refunded": "warn",
			"delivered": "neutral",
			"cancelled": "neutral"
		}
	}
}
```

Because of the CSS, the headings are uppercase, the amounts bold and every other row shaded. The CSS file beside the data:

```css
.au-th {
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
```

The CSS reaches every table on its page, so this page holds only the one.
