# How values show

Data rarely says what its values are. A number may be a date, a size or a price; a string may hold JSON, a token or an image. The page reads each value from its field's name and its form, and shows it as what it is. Each block below is data as it comes; hover a value to see it as written in the data.

## A record

One user's profile. The avatar shows, the home page and e-mail are links, the address opens on a map, `lastLoginAt` is a moment though it is a plain number, and the color is a swatch.

```json #profile
{
	"id": 4821,
	"username": "cleo.berg",
	"displayName": "Cleo Berg",
	"email": "cleo@example.com",
	"avatar": "https://i.pravatar.cc/120?img=47",
	"homepage": "https://cleo.example.com",
	"role": "admin",
	"status": "active",
	"verified": true,
	"createdAt": "2023-04-12T09:15:00Z",
	"lastLoginAt": 1760340000,
	"favoriteColor": "#7c3aed",
	"roles": ["admin", "billing", "support"],
	"address": {
		"street": "Vinohradská 12",
		"city": "Prague",
		"zip": "12000",
		"country": "CZ",
		"lat": 50.0755381,
		"lng": 14.4378005
	},
	"settings": {
		"theme": "dark",
		"language": "cs",
		"notifications": {
			"email": true,
			"sms": false,
			"push": true
		},
		"quietHours": {
			"from": "22:00",
			"to": "07:00"
		}
	},
	"bio": "Runs the support desk.\nLikes long hikes and short meetings.",
	"subscription": {
		"plan": "pro",
		"priceMonthly": 19,
		"currency": "EUR",
		"renewsOn": "2026-11-01"
	}
}
```

## Numbers in disguise

Milliseconds since 1970 under a key that says so, durations, sizes, IDs, a pair of coordinates. A gain and a loss in one column shade either side of zero.

```json #numbers
{
	"meetingDurationMillis": 1200000,
	"availabilities": [
		{
			"startMillisUTC": 1792400400000,
			"endMillisUTC": 1792401600000
		},
		{
			"startMillisUTC": 1792402200000,
			"endMillisUTC": 1792403400000
		},
		{
			"startMillisUTC": 1792404000000,
			"endMillisUTC": 1792405200000
		},
		{
			"startMillisUTC": 1792405800000,
			"endMillisUTC": 1792407000000
		},
		{
			"startMillisUTC": 1792407600000,
			"endMillisUTC": 1792408800000
		},
		{
			"startMillisUTC": 1792409400000,
			"endMillisUTC": 1792410600000
		},
		{
			"startMillisUTC": 1792411200000,
			"endMillisUTC": 1792412400000
		},
		{
			"startMillisUTC": 1792413000000,
			"endMillisUTC": 1792414200000
		}
	],
	"slotSizes": [
		[320, 50],
		[300, 250],
		[336, 280],
		[728, 90],
		[970, 250],
		[300, 600]
	],
	"user": {
		"email": "de@example.com",
		"roleIds": [6],
		"hasAvatar": false
	},
	"cities": [
		{
			"city": "Prague",
			"profit": 1200,
			"visits": 10
		},
		{
			"city": "Brno",
			"profit": -340,
			"visits": 40
		},
		{
			"city": "Vienna",
			"profit": 80,
			"visits": 25
		},
		{
			"city": "Berlin",
			"profit": -1500,
			"visits": 5
		},
		{
			"city": "Oslo",
			"profit": 0,
			"visits": 60
		},
		{
			"city": "Lisbon",
			"profit": 640,
			"visits": 33
		},
		{
			"city": "Warsaw",
			"profit": 2300,
			"visits": 18
		}
	]
}
```

## Strings that hold something else

A JSON web token opens into its header and claims, with when it expires. Base64 that holds JSON is decoded, an image in base64 or a data address shows, and CSS, SQL and HTML are colored as code.

```json #strings
{
	"session": {
		"accessToken": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6InNob3AtMjAyNiJ9.eyJzdWIiOiJjOWYxZTIiLCJuYW1lIjoiQW5uIE5vdsOhayIsImVtYWlsIjoiYW5uQGV4YW1wbGUuY29tIiwiaWF0IjoxNzkyMTk1MjAwLCJleHAiOjE3OTIxOTg4MDAsInNjb3BlIjoib3BlbmlkIGVtYWlsIHByb2ZpbGUiLCJyZWFsbV9hY2Nlc3MiOnsicm9sZXMiOlsiY3VzdG9tZXIiXX19.c2lnbmF0dXJlLW5vdC1jaGVja2Vk",
		"tokenType": "Bearer",
		"expiresIn": 300,
		"state": "eyJyZXR1cm5UbyI6Ii9vcmRlcnMiLCJub25jZSI6IngxeTIifQ=="
	},
	"branding": {
		"logo": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMjAiIGhlaWdodD0iNjAiPjxyZWN0IHdpZHRoPSIxMjAiIGhlaWdodD0iNjAiIHJ4PSI4IiBmaWxsPSIjMzk4N2U1Ii8+PHRleHQgeD0iNjAiIHk9IjM4IiBmb250LWZhbWlseT0ic2Fucy1zZXJpZiIgZm9udC1zaXplPSIyMiIgZmlsbD0iI2ZmZiIgdGV4dC1hbmNob3I9Im1pZGRsZSI+bG9nbzwvdGV4dD48L3N2Zz4=",
		"favicon": "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP4z8DwHwyBNAMDAwMAQ+ID/TbTWNsAAAAASUVORK5CYII=",
		"themeCss": ".hs-button{font-family:\"Helvetica Neue\",Helvetica,Arial,sans-serif;margin:0;cursor:pointer;display:inline-block;font-weight:700;line-height:12px;text-align:center;background-color:#ff7a59;border-color:#ff7a59;color:#fff;border-radius:3px;padding:12px 24px}.hs-button:hover,.hs-button:focus{background-color:#ff8f73}@media (max-width:400px){.hs-form-field{width:100%}}"
	},
	"report": {
		"query": "SELECT o.id, o.total, c.email FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE o.created_at >= '2026-01-01' AND c.country = 'SK' ORDER BY o.total DESC LIMIT 50",
		"emailTemplate": "<div class=\"mail\"><h1>Your order shipped</h1><p>Hi {name}, your order <strong>{orderNumber}</strong> is on its way.</p><a href=\"{trackingUrl}\">Track it</a></div>"
	},
	"product": {
		"id": "gid://shopify/Product/7421006350130",
		"price": {
			"amount": "24.90",
			"currencyCode": "EUR"
		}
	}
}
```

A webhook log stores each payload as a string of JSON. It opens in place, as the object it is.

```json #json-in-strings
{
	"webhook": "order.updated",
	"deliveries": [
		{
			"id": "evt_01",
			"status": "success",
			"responseCode": 200,
			"durationMs": 184,
			"payload": "{\"orderId\":100231,\"status\":\"shipped\",\"amount\":129.9,\"currency\":\"EUR\"}"
		},
		{
			"id": "evt_02",
			"status": "failed",
			"responseCode": 503,
			"durationMs": 30012,
			"payload": "{\"orderId\":100232,\"status\":\"cancelled\",\"amount\":0,\"currency\":\"EUR\"}",
			"error": "Upstream timed out"
		}
	],
	"config": "{\"retries\":3,\"backoff\":\"exponential\",\"endpoints\":[\"https://hooks.example.com/a\"]}"
}
```

## A list of numbers is a series

Each stock's last thirty closing prices, as a list in one field. With `"view": "sparkline"` (or **Show as sparkline** in the column menu), a list of numbers draws as a sparkline with where it ended beside it; hover it for every value.

```json #series
[
	{
		"symbol": "NRDC",
		"name": "Nordic Cables",
		"price": 47.91,
		"change": 0.142,
		"last30Days": [
			41.94, 42.59, 42.87, 42.63, 42.73, 43.35, 43.16, 43.25, 43.31, 43.99,
			44.24, 44.43, 44.98, 44.59, 45.4, 45.94, 46.46, 47.31, 46.92, 46.82,
			47.07, 47.34, 47.68, 47.31, 47.73, 48.01, 48.09, 48.42, 48.04, 47.91
		]
	},
	{
		"symbol": "ALPS",
		"name": "Alpine Solar",
		"price": 105.85,
		"change": -0.088,
		"last30Days": [
			116.11, 113.16, 115.2, 112.01, 111.5, 111.68, 108.53, 106.63, 103.62,
			102.06, 103.15, 104.19, 103.35, 103.05, 103.33, 101.01, 101, 99.93,
			101.58, 100.3, 100.59, 101.16, 102.61, 104.42, 106.39, 106.75, 103.98,
			103.56, 105.5, 105.85
		]
	},
	{
		"symbol": "BRWN",
		"name": "Brno Wind",
		"price": 24.26,
		"change": 0.034,
		"last30Days": [
			23.47, 23.56, 23.41, 23.44, 23.29, 23.52, 23.61, 23.75, 23.72, 23.64,
			23.47, 23.72, 23.53, 23.44, 23.6, 23.86, 23.69, 23.79, 23.67, 23.56,
			23.62, 23.69, 23.62, 23.86, 23.76, 23.7, 23.89, 23.83, 24.01, 24.26
		]
	},
	{
		"symbol": "TATR",
		"name": "Tatra Logistics",
		"price": 330.37,
		"change": 0.06,
		"last30Days": [
			311.64, 312.83, 312.01, 313.43, 313.63, 316.7, 317.79, 316.08, 317.36,
			317.83, 316.7, 319.56, 320.75, 319.93, 321.07, 321.55, 322.51, 323.31,
			325.16, 325.09, 323.28, 322.7, 323.25, 325.55, 327.79, 328.32, 330.71,
			331.19, 329.68, 330.37
		]
	},
	{
		"symbol": "DANU",
		"name": "Danube Foods",
		"price": 66.17,
		"change": -0.013,
		"last30Days": [
			67.06, 66.3, 66.71, 67.19, 67.89, 67.26, 66.81, 66.61, 66.62, 66.8, 67.17,
			66.71, 66.9, 66.46, 66.57, 66.63, 67.05, 66.32, 66.5, 66.87, 66.65, 66.95,
			67.07, 67.54, 67.91, 67.19, 66.97, 66.49, 66.61, 66.17
		]
	},
	{
		"symbol": "MORA",
		"name": "Morava Chips",
		"price": 20.64,
		"change": 0.353,
		"last30Days": [
			15.26, 15.29, 15.99, 16.08, 16.27, 16.79, 16.86, 17.25, 16.99, 17.86,
			18.33, 17.88, 18.66, 18.29, 19.22, 19.49, 20.45, 20.52, 20, 19.63, 19.32,
			19.43, 19.11, 19.88, 20.7, 20.94, 20.55, 20.55, 19.99, 20.64
		]
	},
	{
		"symbol": "VLTV",
		"name": "Vltava Bank",
		"price": 86.5,
		"change": -0.014,
		"last30Days": [
			87.75, 88.06, 87.87, 88.26, 88.22, 88.71, 88.36, 88.65, 88.51, 88.29,
			88.73, 88.38, 87.97, 87.79, 87.72, 87.73, 88.14, 87.72, 87.59, 87.84,
			87.93, 88.46, 88.12, 87.77, 87.47, 87.41, 86.89, 86.47, 86.6, 86.5
		]
	},
	{
		"symbol": "KRKN",
		"name": "Krkonoše Pharma",
		"price": 117.79,
		"change": -0.216,
		"last30Days": [
			150.21, 146.19, 142.85, 140.36, 137.66, 137.79, 137.79, 134.44, 131.81,
			130.13, 126.5, 127.54, 127.33, 127.24, 125.86, 125.1, 123.61, 122.6,
			123.25, 122.34, 120.86, 119.63, 119.8, 118.97, 120.21, 120.3, 117.29,
			118.26, 117.64, 117.79
		]
	}
]
```

## Every column a different reading

A shareholder register as a spreadsheet exports it: short hashes, notes written in Markdown over several lines, an amount whose currency changes from row to row, yen without decimals, and a column of JSON.

```csv #register
ID,Holder,Notes,Amount,Currency,Metadata
4d08b0e,Bob Berg,"## Bob Berg

- Class Preferred
- Voting: no
- KYC checked 2024-01-22",139977.98,USD,"{""holderEmail"":""bob.berg@example.com"",""class"":""Preferred"",""restricted"":false,""transfers"":[{""date"":""2022-05-01"",""from"":""Bob Svoboda"",""to"":""Bob Berg"",""shares"":3675,""legs"":[{""class"":""A"",""price"":177.13,""currency"":""USD""}]},{""date"":""2019-07-22"",""from"":""Eva Berg"",""to"":""Bob Berg"",""shares"":8350,""legs"":[{""class"":""A"",""price"":171.18,""currency"":""USD""},{""class"":""Preferred"",""price"":170.45,""currency"":""USD""}]}]}"
eed99a4,Ann Berg,"## Ann Berg

- Class A
- Voting: no
- KYC checked 2020-08-01",21110.99,EUR,"{""holderEmail"":""ann.berg@example.com"",""class"":""A"",""restricted"":false,""transfers"":[{""date"":""2020-01-20"",""from"":""Bob Müller"",""to"":""Ann Berg"",""shares"":6775,""legs"":[{""class"":""B"",""price"":128.78,""currency"":""EUR""}]},{""date"":""2021-03-16"",""from"":""Eva Smith"",""to"":""Ann Berg"",""shares"":7850,""legs"":[{""class"":""A"",""price"":127.16,""currency"":""EUR""}]},{""date"":""2020-04-24"",""from"":""Dan Novak"",""to"":""Ann Berg"",""shares"":9000,""legs"":[{""class"":""A"",""price"":114.84,""currency"":""EUR""},{""class"":""Preferred"",""price"":103.64,""currency"":""EUR""}]}]}"
d8a3686,Ann Novak,"> Pledged to *Raiffeisen* until 2027.

See `pledge-d8a3686.pdf`.",100472.87,USD,"{""holderEmail"":""ann.novak@example.com"",""class"":""A"",""restricted"":false,""transfers"":[{""date"":""2019-02-11"",""from"":""Cleo Berg"",""to"":""Ann Novak"",""shares"":1700,""legs"":[{""class"":""B"",""price"":26.3,""currency"":""USD""}]}]}"
7b0a2f4,Eva Horvat,,321690,USD,"{""holderEmail"":""eva.horvat@example.com"",""class"":""A"",""restricted"":false,""transfers"":[{""date"":""2021-06-19"",""from"":""Ann Novak"",""to"":""Eva Horvat"",""shares"":1475,""legs"":[{""class"":""A"",""price"":146.18,""currency"":""USD""},{""class"":""A"",""price"":159.53,""currency"":""USD""}]}]}"
3b392b8,Hugo Müller,,256225.74,EUR,"{""holderEmail"":""hugo.muller@example.com"",""class"":""B"",""restricted"":false,""transfers"":[{""date"":""2025-11-09"",""from"":""Iris Müller"",""to"":""Hugo Müller"",""shares"":9600,""legs"":[{""class"":""B"",""price"":147.75,""currency"":""EUR""}]},{""date"":""2024-01-28"",""from"":""Iris Smith"",""to"":""Hugo Müller"",""shares"":1725,""legs"":[{""class"":""A"",""price"":118.87,""currency"":""EUR""}]},{""date"":""2025-03-17"",""from"":""Jan Kowalski"",""to"":""Hugo Müller"",""shares"":8450,""legs"":[{""class"":""Preferred"",""price"":52.7,""currency"":""EUR""}]}]}"
8253c37,Cleo Kowalski,,418436.93,EUR,"{""holderEmail"":""cleo.kowalski@example.com"",""class"":""Preferred"",""restricted"":false,""transfers"":[{""date"":""2023-06-23"",""from"":""Ann Silva"",""to"":""Cleo Kowalski"",""shares"":2100,""legs"":[{""class"":""Preferred"",""price"":63.42,""currency"":""EUR""}]},{""date"":""2022-12-09"",""from"":""Bob Novak"",""to"":""Cleo Kowalski"",""shares"":1875,""legs"":[{""class"":""A"",""price"":120.66,""currency"":""EUR""}]},{""date"":""2025-04-27"",""from"":""Ann Novak"",""to"":""Cleo Kowalski"",""shares"":300,""legs"":[{""class"":""B"",""price"":158.32,""currency"":""EUR""},{""class"":""B"",""price"":53.71,""currency"":""EUR""}]}]}"
acaaf27,Jan Smith,"**A shares**, held directly.",46865.31,USD,"{""holderEmail"":""jan.smith@example.com"",""class"":""A"",""restricted"":false,""transfers"":[{""date"":""2019-05-01"",""from"":""Dan Smith"",""to"":""Jan Smith"",""shares"":6250,""legs"":[{""class"":""Preferred"",""price"":101.76,""currency"":""USD""}]},{""date"":""2023-12-06"",""from"":""Greta Silva"",""to"":""Jan Smith"",""shares"":9025,""legs"":[{""class"":""B"",""price"":161.61,""currency"":""USD""}]},{""date"":""2022-11-16"",""from"":""Dan Müller"",""to"":""Jan Smith"",""shares"":3350,""legs"":[{""class"":""A"",""price"":123.12,""currency"":""USD""},{""class"":""B"",""price"":165.99,""currency"":""USD""}]},{""date"":""2020-02-22"",""from"":""Ann Novak"",""to"":""Jan Smith"",""shares"":7200,""legs"":[{""class"":""A"",""price"":107.62,""currency"":""USD""},{""class"":""Preferred"",""price"":67.29,""currency"":""USD""}]}]}"
8e77cf2,Hugo Svoboda,"| Year | Dividend |
| ---- | -------: |
| 2023 | 0.15 USD |
| 2024 | 1.86 USD |
| 2025 | 0.9 USD |

_Paid to the registered address._",415787.33,USD,"{""holderEmail"":""hugo.svoboda@example.com"",""class"":""Preferred"",""restricted"":false,""transfers"":[{""date"":""2021-05-15"",""from"":""Cleo Horvat"",""to"":""Hugo Svoboda"",""shares"":2725,""legs"":[{""class"":""B"",""price"":179.91,""currency"":""USD""},{""class"":""B"",""price"":103.53,""currency"":""USD""}]},{""date"":""2025-12-07"",""from"":""Cleo Müller"",""to"":""Hugo Svoboda"",""shares"":9825,""legs"":[{""class"":""A"",""price"":149.73,""currency"":""USD""},{""class"":""Preferred"",""price"":158.45,""currency"":""USD""}]}]}"
ed2c6a7,Ann Novak,"| Year | Dividend |
| ---- | -------: |
| 2023 | 2.48 USD |
| 2024 | 2.92 USD |
| 2025 | 2.9 USD |

_Paid to the registered address._",155817.48,USD,"{""holderEmail"":""ann.novak@example.com"",""class"":""A"",""restricted"":false,""transfers"":[{""date"":""2020-04-21"",""from"":""Filip Müller"",""to"":""Ann Novak"",""shares"":6625,""legs"":[{""class"":""Preferred"",""price"":88.8,""currency"":""USD""}]},{""date"":""2022-07-22"",""from"":""Ann Müller"",""to"":""Ann Novak"",""shares"":6175,""legs"":[{""class"":""B"",""price"":57.79,""currency"":""USD""},{""class"":""A"",""price"":127.31,""currency"":""USD""}]},{""date"":""2022-02-21"",""from"":""Ann Berg"",""to"":""Ann Novak"",""shares"":7300,""legs"":[{""class"":""A"",""price"":47.6,""currency"":""USD""},{""class"":""A"",""price"":45.53,""currency"":""USD""}]}]}"
760eac9,Ann Novak,"## Ann Novak

- Class A
- Voting: yes
- KYC checked 2024-06-04",604601,JPY,"{""holderEmail"":""ann.novak@example.com"",""class"":""A"",""restricted"":true,""transfers"":[{""date"":""2022-05-06"",""from"":""Iris Novak"",""to"":""Ann Novak"",""shares"":9050,""legs"":[{""class"":""A"",""price"":156.34,""currency"":""JPY""},{""class"":""A"",""price"":145.31,""currency"":""JPY""}]},{""date"":""2024-11-06"",""from"":""Bob Smith"",""to"":""Ann Novak"",""shares"":9925,""legs"":[{""class"":""A"",""price"":10.83,""currency"":""JPY""},{""class"":""A"",""price"":25.21,""currency"":""JPY""}]},{""date"":""2021-11-05"",""from"":""Eva Smith"",""to"":""Ann Novak"",""shares"":100,""legs"":[{""class"":""A"",""price"":119.96,""currency"":""JPY""}]}]}"
42522bb,Filip Svoboda,"**A shares**, held directly.",529559.39,USD,"{""holderEmail"":""filip.svoboda@example.com"",""class"":""A"",""restricted"":true,""transfers"":[{""date"":""2023-09-24"",""from"":""Bob Smith"",""to"":""Filip Svoboda"",""shares"":1075,""legs"":[{""class"":""A"",""price"":133.53,""currency"":""USD""},{""class"":""A"",""price"":119.29,""currency"":""USD""}]},{""date"":""2024-05-15"",""from"":""Cleo Silva"",""to"":""Filip Svoboda"",""shares"":2175,""legs"":[{""class"":""A"",""price"":166.37,""currency"":""USD""}]},{""date"":""2019-01-14"",""from"":""Dan Smith"",""to"":""Filip Svoboda"",""shares"":6225,""legs"":[{""class"":""Preferred"",""price"":122.54,""currency"":""USD""},{""class"":""Preferred"",""price"":47.49,""currency"":""USD""}]},{""date"":""2020-02-15"",""from"":""Ann Smith"",""to"":""Filip Svoboda"",""shares"":4275,""legs"":[{""class"":""A"",""price"":149.41,""currency"":""USD""},{""class"":""B"",""price"":78.19,""currency"":""USD""}]}]}"
2e26c72,Hugo Silva,"**A shares**, held directly.",192445.87,USD,"{""holderEmail"":""hugo.silva@example.com"",""class"":""A"",""restricted"":false,""transfers"":[{""date"":""2022-11-02"",""from"":""Filip Svoboda"",""to"":""Hugo Silva"",""shares"":2900,""legs"":[{""class"":""B"",""price"":5,""currency"":""USD""},{""class"":""B"",""price"":70.67,""currency"":""USD""}]},{""date"":""2023-03-17"",""from"":""Ann Silva"",""to"":""Hugo Silva"",""shares"":9075,""legs"":[{""class"":""A"",""price"":148.99,""currency"":""USD""}]},{""date"":""2024-12-22"",""from"":""Jan Novak"",""to"":""Hugo Silva"",""shares"":1650,""legs"":[{""class"":""B"",""price"":15.96,""currency"":""USD""}]},{""date"":""2025-10-09"",""from"":""Ann Novak"",""to"":""Hugo Silva"",""shares"":3175,""legs"":[{""class"":""A"",""price"":23.93,""currency"":""USD""},{""class"":""A"",""price"":15.5,""currency"":""USD""}]}]}"
```

## IP addresses

The clients of a server, IPv4 and IPv6 in one column, with a range blocked as a whole. The table opens sorted by address: `203.0.113.9` before `203.0.113.10`, and IPv6 after IPv4. An IPv4 address written inside an IPv6 one, `::ffff:192.0.2.1`, is an IPv6 address.

```csv #clients
client,requests,blocked
203.0.113.10,1284,false
2001:db8::a,310,false
198.51.100.0/24,9120,true
203.0.113.9,87,false
::ffff:192.0.2.1,12,false
2001:db8::9,45,false
192.0.2.144,2051,false
2001:db8:bad::/48,770,true
```

## Empty is three things

A CRM's customers, whose phone is empty in three ways: never asked (no field), cleared by support (`null`), left blank on a form (`""`). Each shows differently, and the Phone column's filter offers **Empty only** for each kind.

```json #empty
[
	{
		"id": "C-1000",
		"name": "Ann Horvat",
		"email": "ann.horvat@example.com",
		"city": "Brno",
		"signedUp": "2025-08-03"
	},
	{
		"id": "C-1001",
		"name": "Cleo Novak",
		"email": "cleo.novak@example.com",
		"phone": null,
		"city": "Brno",
		"signedUp": "2026-06-12"
	},
	{
		"id": "C-1002",
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "",
		"city": "Vienna",
		"signedUp": "2026-04-04"
	},
	{
		"id": "C-1003",
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 748 944 526",
		"city": "Brno",
		"signedUp": "2026-04-22"
	},
	{
		"id": "C-1004",
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "",
		"city": "Vienna",
		"signedUp": "2026-04-23"
	},
	{
		"id": "C-1005",
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 769 891 216",
		"city": "Prague",
		"signedUp": "2025-04-15"
	},
	{
		"id": "C-1006",
		"name": "Ann Silva",
		"email": "ann.silva@example.com",
		"city": "Oslo",
		"signedUp": "2025-11-07"
	},
	{
		"id": "C-1007",
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 657 217 931",
		"city": "Prague",
		"signedUp": "2025-05-26"
	},
	{
		"id": "C-1008",
		"name": "Iris Svoboda",
		"email": "iris.svoboda@example.com",
		"phone": "+420 613 323 957",
		"city": "Prague",
		"signedUp": "2025-07-15"
	},
	{
		"id": "C-1009",
		"name": "Cleo Novak",
		"email": "cleo.novak@example.com",
		"phone": "+420 634 627 334",
		"city": "Brno",
		"signedUp": "2025-02-19"
	},
	{
		"id": "C-1010",
		"name": "Hugo Smith",
		"email": "hugo.smith@example.com",
		"phone": "",
		"city": "Prague",
		"signedUp": "2025-01-06"
	},
	{
		"id": "C-1011",
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"city": "Berlin",
		"signedUp": "2026-02-25"
	},
	{
		"id": "C-1012",
		"name": "Eva Novak",
		"email": "eva.novak@example.com",
		"phone": "+420 791 834 273",
		"city": "Brno",
		"signedUp": "2026-05-03"
	},
	{
		"id": "C-1013",
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 661 470 185",
		"city": "Oslo",
		"signedUp": "2025-02-25"
	},
	{
		"id": "C-1014",
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 623 345 660",
		"city": "Prague",
		"signedUp": "2025-10-21"
	},
	{
		"id": "C-1015",
		"name": "Ann Horvat",
		"email": "ann.horvat@example.com",
		"phone": "+420 657 534 773",
		"city": "Vienna",
		"signedUp": "2025-06-28"
	},
	{
		"id": "C-1016",
		"name": "Ann Kowalski",
		"email": "ann.kowalski@example.com",
		"phone": null,
		"city": "Prague",
		"signedUp": "2025-08-18"
	},
	{
		"id": "C-1017",
		"name": "Hugo Berg",
		"email": "hugo.berg@example.com",
		"phone": "+420 759 355 894",
		"city": "Brno",
		"signedUp": "2025-10-07"
	},
	{
		"id": "C-1018",
		"name": "Ann Svoboda",
		"email": "ann.svoboda@example.com",
		"phone": "+420 665 661 482",
		"city": "Lisbon",
		"signedUp": "2025-10-09"
	},
	{
		"id": "C-1019",
		"name": "Filip Silva",
		"email": "filip.silva@example.com",
		"phone": null,
		"city": "Bratislava",
		"signedUp": "2026-07-07"
	},
	{
		"id": "C-1020",
		"name": "Ann Horvat",
		"email": "ann.horvat@example.com",
		"phone": "+420 636 681 101",
		"city": "Prague",
		"signedUp": "2025-09-17"
	},
	{
		"id": "C-1021",
		"name": "Ann Kowalski",
		"email": "ann.kowalski@example.com",
		"phone": "+420 751 683 618",
		"city": "Prague",
		"signedUp": "2025-05-15"
	},
	{
		"id": "C-1022",
		"name": "Eva Kowalski",
		"email": "eva.kowalski@example.com",
		"phone": null,
		"city": "Prague",
		"signedUp": "2026-03-11"
	},
	{
		"id": "C-1023",
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 744 251 678",
		"city": "Berlin",
		"signedUp": "2025-05-18"
	},
	{
		"id": "C-1024",
		"name": "Cleo Kowalski",
		"email": "cleo.kowalski@example.com",
		"phone": "+420 732 709 957",
		"city": "Prague",
		"signedUp": "2026-01-09"
	},
	{
		"id": "C-1025",
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 775 515 848",
		"city": "Brno",
		"signedUp": "2025-04-04"
	},
	{
		"id": "C-1026",
		"name": "Bob Smith",
		"email": "bob.smith@example.com",
		"phone": "+420 686 331 366",
		"city": "Prague",
		"signedUp": "2025-06-29"
	},
	{
		"id": "C-1027",
		"name": "Ann Kowalski",
		"email": "ann.kowalski@example.com",
		"city": "Bratislava",
		"signedUp": "2026-01-22"
	},
	{
		"id": "C-1028",
		"name": "Dan Horvat",
		"email": "dan.horvat@example.com",
		"phone": "+420 656 393 575",
		"city": "Prague",
		"signedUp": "2026-06-12"
	},
	{
		"id": "C-1029",
		"name": "Bob Svoboda",
		"email": "bob.svoboda@example.com",
		"phone": "+420 685 280 106",
		"city": "Prague",
		"signedUp": "2026-05-06"
	},
	{
		"id": "C-1030",
		"name": "Filip Smith",
		"email": "filip.smith@example.com",
		"phone": "+420 640 871 869",
		"city": "Brno",
		"signedUp": "2025-10-29"
	},
	{
		"id": "C-1031",
		"name": "Iris Svoboda",
		"email": "iris.svoboda@example.com",
		"phone": "+420 627 875 868",
		"city": "Prague",
		"signedUp": "2025-07-31"
	},
	{
		"id": "C-1032",
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 662 113 485",
		"city": "Warsaw",
		"signedUp": "2025-08-23"
	},
	{
		"id": "C-1033",
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 653 868 249",
		"city": "Prague",
		"signedUp": "2025-11-14"
	},
	{
		"id": "C-1034",
		"name": "Ann Berg",
		"email": "ann.berg@example.com",
		"phone": "+420 634 293 247",
		"city": "Lisbon",
		"signedUp": "2026-06-29"
	},
	{
		"id": "C-1035",
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 669 878 252",
		"city": "Prague",
		"signedUp": "2025-07-04"
	},
	{
		"id": "C-1036",
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"city": "Warsaw",
		"signedUp": "2026-01-07"
	},
	{
		"id": "C-1037",
		"name": "Bob Kowalski",
		"email": "bob.kowalski@example.com",
		"phone": "+420 763 935 165",
		"city": "Vienna",
		"signedUp": "2025-08-15"
	},
	{
		"id": "C-1038",
		"name": "Cleo Novak",
		"email": "cleo.novak@example.com",
		"phone": "",
		"city": "Bratislava",
		"signedUp": "2025-08-02"
	},
	{
		"id": "C-1039",
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": null,
		"city": "Prague",
		"signedUp": "2025-05-18"
	},
	{
		"id": "C-1040",
		"name": "Bob Müller",
		"email": "bob.muller@example.com",
		"phone": "+420 612 361 106",
		"city": "Brno",
		"signedUp": "2025-06-19"
	},
	{
		"id": "C-1041",
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 617 500 277",
		"city": "Brno",
		"signedUp": "2025-05-08"
	},
	{
		"id": "C-1042",
		"name": "Cleo Novak",
		"email": "cleo.novak@example.com",
		"phone": "+420 663 111 319",
		"city": "Warsaw",
		"signedUp": "2026-07-26"
	},
	{
		"id": "C-1043",
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": null,
		"city": "Brno",
		"signedUp": "2025-12-26"
	},
	{
		"id": "C-1044",
		"name": "Jan Novak",
		"email": "jan.novak@example.com",
		"phone": "+420 741 822 190",
		"city": "Lisbon",
		"signedUp": "2025-08-12"
	},
	{
		"id": "C-1045",
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"city": "Brno",
		"signedUp": "2026-01-26"
	},
	{
		"id": "C-1046",
		"name": "Ann Berg",
		"email": "ann.berg@example.com",
		"phone": "+420 600 904 219",
		"city": "Vienna",
		"signedUp": "2025-02-11"
	},
	{
		"id": "C-1047",
		"name": "Bob Svoboda",
		"email": "bob.svoboda@example.com",
		"phone": "",
		"city": "Lisbon",
		"signedUp": "2026-02-08"
	},
	{
		"id": "C-1048",
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 722 287 410",
		"city": "Prague",
		"signedUp": "2025-03-27"
	},
	{
		"id": "C-1049",
		"name": "Greta Novak",
		"email": "greta.novak@example.com",
		"phone": null,
		"city": "Brno",
		"signedUp": "2025-02-16"
	},
	{
		"id": "C-1050",
		"name": "Iris Novak",
		"email": "iris.novak@example.com",
		"phone": "+420 778 476 103",
		"city": "Brno",
		"signedUp": "2025-07-24"
	},
	{
		"id": "C-1051",
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 647 929 631",
		"city": "Brno",
		"signedUp": "2025-10-04"
	},
	{
		"id": "C-1052",
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 688 108 507",
		"city": "Vienna",
		"signedUp": "2025-03-08"
	},
	{
		"id": "C-1053",
		"name": "Bob Horvat",
		"email": "bob.horvat@example.com",
		"phone": "+420 789 642 188",
		"city": "Warsaw",
		"signedUp": "2026-01-21"
	},
	{
		"id": "C-1054",
		"name": "Cleo Kowalski",
		"email": "cleo.kowalski@example.com",
		"phone": "+420 686 409 929",
		"city": "Warsaw",
		"signedUp": "2026-02-07"
	},
	{
		"id": "C-1055",
		"name": "Cleo Müller",
		"email": "cleo.muller@example.com",
		"phone": "+420 706 516 647",
		"city": "Bratislava",
		"signedUp": "2026-03-24"
	},
	{
		"id": "C-1056",
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 785 749 408",
		"city": "Prague",
		"signedUp": "2025-02-08"
	},
	{
		"id": "C-1057",
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 744 477 850",
		"city": "Prague",
		"signedUp": "2025-06-03"
	},
	{
		"id": "C-1058",
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 632 501 241",
		"city": "Berlin",
		"signedUp": "2025-05-17"
	},
	{
		"id": "C-1059",
		"name": "Filip Müller",
		"email": "filip.muller@example.com",
		"phone": "",
		"city": "Brno",
		"signedUp": "2025-02-15"
	},
	{
		"id": "C-1060",
		"name": "Bob Smith",
		"email": "bob.smith@example.com",
		"phone": "+420 777 893 222",
		"city": "Prague",
		"signedUp": "2025-02-01"
	},
	{
		"id": "C-1061",
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 784 568 708",
		"city": "Prague",
		"signedUp": "2025-12-26"
	},
	{
		"id": "C-1062",
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"city": "Prague",
		"signedUp": "2025-09-25"
	},
	{
		"id": "C-1063",
		"name": "Filip Smith",
		"email": "filip.smith@example.com",
		"city": "Berlin",
		"signedUp": "2026-04-04"
	},
	{
		"id": "C-1064",
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": null,
		"city": "Prague",
		"signedUp": "2025-08-24"
	},
	{
		"id": "C-1065",
		"name": "Ann Silva",
		"email": "ann.silva@example.com",
		"phone": null,
		"city": "Brno",
		"signedUp": "2025-03-13"
	},
	{
		"id": "C-1066",
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 729 428 705",
		"city": "Prague",
		"signedUp": "2025-01-14"
	},
	{
		"id": "C-1067",
		"name": "Greta Smith",
		"email": "greta.smith@example.com",
		"phone": "",
		"city": "Berlin",
		"signedUp": "2026-06-17"
	},
	{
		"id": "C-1068",
		"name": "Ann Kowalski",
		"email": "ann.kowalski@example.com",
		"phone": "+420 774 775 935",
		"city": "Bratislava",
		"signedUp": "2026-02-05"
	},
	{
		"id": "C-1069",
		"name": "Bob Svoboda",
		"email": "bob.svoboda@example.com",
		"phone": "+420 612 599 213",
		"city": "Brno",
		"signedUp": "2025-01-16"
	},
	{
		"id": "C-1070",
		"name": "Hugo Smith",
		"email": "hugo.smith@example.com",
		"phone": "+420 770 829 554",
		"city": "Bratislava",
		"signedUp": "2026-07-10"
	},
	{
		"id": "C-1071",
		"name": "Dan Smith",
		"email": "dan.smith@example.com",
		"phone": "+420 747 535 827",
		"city": "Brno",
		"signedUp": "2025-06-23"
	},
	{
		"id": "C-1072",
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 784 643 266",
		"city": "Prague",
		"signedUp": "2026-03-11"
	},
	{
		"id": "C-1073",
		"name": "Hugo Smith",
		"email": "hugo.smith@example.com",
		"phone": "",
		"city": "Lisbon",
		"signedUp": "2025-06-27"
	},
	{
		"id": "C-1074",
		"name": "Eva Müller",
		"email": "eva.muller@example.com",
		"phone": "+420 624 722 787",
		"city": "Warsaw",
		"signedUp": "2025-08-18"
	},
	{
		"id": "C-1075",
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 612 423 631",
		"city": "Lisbon",
		"signedUp": "2025-12-15"
	},
	{
		"id": "C-1076",
		"name": "Bob Müller",
		"email": "bob.muller@example.com",
		"phone": "+420 697 274 873",
		"city": "Warsaw",
		"signedUp": "2026-02-10"
	},
	{
		"id": "C-1077",
		"name": "Bob Kowalski",
		"email": "bob.kowalski@example.com",
		"phone": "+420 624 835 446",
		"city": "Prague",
		"signedUp": "2026-02-07"
	},
	{
		"id": "C-1078",
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"city": "Brno",
		"signedUp": "2026-06-20"
	},
	{
		"id": "C-1079",
		"name": "Dan Smith",
		"email": "dan.smith@example.com",
		"phone": "+420 725 414 197",
		"city": "Vienna",
		"signedUp": "2025-03-24"
	}
]
```

A field only a few rows have, here a fax number, starts hidden, so it doesn't widen the table for a handful of cells. The columns button above the table says which, and shows it again.

```json #rare
[
	{
		"id": 1,
		"name": "Ann Berg",
		"email": "ann.berg@example.com",
		"phone": "+420 654 966 734",
		"company": "Svoboda Legal",
		"city": "Prague"
	},
	{
		"id": 2,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 785 276 261",
		"company": "Kowalski Tools",
		"city": "Prague"
	},
	{
		"id": 3,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 779 662 435",
		"company": "Berg & Silva",
		"city": "Oslo"
	},
	{
		"id": 4,
		"name": "Ann Kowalski",
		"email": "ann.kowalski@example.com",
		"phone": "+420 628 253 697",
		"company": "Novak Logistics",
		"city": "Warsaw"
	},
	{
		"id": 5,
		"name": "Ann Horvat",
		"email": "ann.horvat@example.com",
		"phone": "+420 725 852 745",
		"company": "Novak Logistics",
		"city": "Berlin"
	},
	{
		"id": 6,
		"name": "Dan Novak",
		"email": "dan.novak@example.com",
		"phone": "+420 657 390 573",
		"company": "Novak Logistics",
		"city": "Berlin"
	},
	{
		"id": 7,
		"name": "Filip Smith",
		"email": "filip.smith@example.com",
		"phone": "+420 612 521 125",
		"company": "Svoboda Legal",
		"city": "Prague"
	},
	{
		"id": 8,
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 796 536 349",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 9,
		"name": "Dan Novak",
		"email": "dan.novak@example.com",
		"phone": "+420 667 117 261",
		"company": "Horvat Print",
		"city": "Vienna"
	},
	{
		"id": 10,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 781 117 816",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 11,
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 642 476 277",
		"company": "Svoboda Legal",
		"city": "Prague"
	},
	{
		"id": 12,
		"name": "Filip Smith",
		"email": "filip.smith@example.com",
		"phone": "+420 779 665 903",
		"company": "Svoboda Legal",
		"city": "Prague"
	},
	{
		"id": 13,
		"name": "Cleo Müller",
		"email": "cleo.muller@example.com",
		"phone": "+420 621 859 834",
		"company": "Kowalski Tools",
		"city": "Prague"
	},
	{
		"id": 14,
		"name": "Cleo Müller",
		"email": "cleo.muller@example.com",
		"phone": "+420 797 249 884",
		"company": "Horvat Print",
		"city": "Brno"
	},
	{
		"id": 15,
		"name": "Bob Smith",
		"email": "bob.smith@example.com",
		"phone": "+420 637 578 143",
		"company": "Berg & Silva",
		"city": "Bratislava"
	},
	{
		"id": 16,
		"name": "Bob Kowalski",
		"email": "bob.kowalski@example.com",
		"phone": "+420 695 510 182",
		"company": "Novak Logistics",
		"city": "Berlin"
	},
	{
		"id": 17,
		"name": "Jan Smith",
		"email": "jan.smith@example.com",
		"phone": "+420 680 632 766",
		"company": "Horvat Print",
		"city": "Prague"
	},
	{
		"id": 18,
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 600 186 576",
		"company": "Svoboda Legal",
		"city": "Berlin"
	},
	{
		"id": 19,
		"name": "Iris Novak",
		"email": "iris.novak@example.com",
		"phone": "+420 716 834 227",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 20,
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 715 350 408",
		"company": "Berg & Silva",
		"city": "Lisbon"
	},
	{
		"id": 21,
		"name": "Iris Kowalski",
		"email": "iris.kowalski@example.com",
		"phone": "+420 692 548 513",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 22,
		"name": "Dan Horvat",
		"email": "dan.horvat@example.com",
		"phone": "+420 737 637 489",
		"company": "Berg & Silva",
		"city": "Brno"
	},
	{
		"id": 23,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 753 312 485",
		"company": "Svoboda Legal",
		"city": "Warsaw"
	},
	{
		"id": 24,
		"name": "Eva Novak",
		"email": "eva.novak@example.com",
		"phone": "+420 664 874 106",
		"company": "Horvat Print",
		"city": "Berlin"
	},
	{
		"id": 25,
		"name": "Dan Novak",
		"email": "dan.novak@example.com",
		"phone": "+420 655 778 880",
		"company": "Berg & Silva",
		"city": "Vienna"
	},
	{
		"id": 26,
		"name": "Bob Horvat",
		"email": "bob.horvat@example.com",
		"phone": "+420 611 916 224",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 27,
		"name": "Bob Kowalski",
		"email": "bob.kowalski@example.com",
		"phone": "+420 775 735 322",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 28,
		"name": "Eva Horvat",
		"email": "eva.horvat@example.com",
		"phone": "+420 619 475 401",
		"company": "Horvat Print",
		"city": "Prague"
	},
	{
		"id": 29,
		"name": "Cleo Smith",
		"email": "cleo.smith@example.com",
		"phone": "+420 724 549 324",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 30,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 673 749 184",
		"company": "Horvat Print",
		"city": "Warsaw",
		"fax": "+420 460 568 826"
	},
	{
		"id": 31,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 786 976 699",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 32,
		"name": "Dan Smith",
		"email": "dan.smith@example.com",
		"phone": "+420 781 621 197",
		"company": "Novak Logistics",
		"city": "Bratislava",
		"fax": "+420 532 356 214"
	},
	{
		"id": 33,
		"name": "Dan Müller",
		"email": "dan.muller@example.com",
		"phone": "+420 770 161 247",
		"company": "Novak Logistics",
		"city": "Vienna"
	},
	{
		"id": 34,
		"name": "Dan Novak",
		"email": "dan.novak@example.com",
		"phone": "+420 721 289 301",
		"company": "Novak Logistics",
		"city": "Warsaw"
	},
	{
		"id": 35,
		"name": "Cleo Müller",
		"email": "cleo.muller@example.com",
		"phone": "+420 716 339 646",
		"company": "Berg & Silva",
		"city": "Brno"
	},
	{
		"id": 36,
		"name": "Hugo Novak",
		"email": "hugo.novak@example.com",
		"phone": "+420 773 766 803",
		"company": "Kowalski Tools",
		"city": "Prague"
	},
	{
		"id": 37,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 668 884 318",
		"company": "Kowalski Tools",
		"city": "Oslo"
	},
	{
		"id": 38,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 653 258 600",
		"company": "Kowalski Tools",
		"city": "Prague"
	},
	{
		"id": 39,
		"name": "Cleo Smith",
		"email": "cleo.smith@example.com",
		"phone": "+420 685 369 501",
		"company": "Kowalski Tools",
		"city": "Prague"
	},
	{
		"id": 40,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 768 264 960",
		"company": "Novak Logistics",
		"city": "Oslo"
	},
	{
		"id": 41,
		"name": "Dan Smith",
		"email": "dan.smith@example.com",
		"phone": "+420 601 590 704",
		"company": "Svoboda Legal",
		"city": "Prague"
	},
	{
		"id": 42,
		"name": "Cleo Novak",
		"email": "cleo.novak@example.com",
		"phone": "+420 751 701 100",
		"company": "Horvat Print",
		"city": "Brno"
	},
	{
		"id": 43,
		"name": "Bob Silva",
		"email": "bob.silva@example.com",
		"phone": "+420 727 552 565",
		"company": "Berg & Silva",
		"city": "Brno"
	},
	{
		"id": 44,
		"name": "Bob Kowalski",
		"email": "bob.kowalski@example.com",
		"phone": "+420 775 178 440",
		"company": "Berg & Silva",
		"city": "Lisbon",
		"fax": "+420 541 831 893"
	},
	{
		"id": 45,
		"name": "Ann Svoboda",
		"email": "ann.svoboda@example.com",
		"phone": "+420 745 547 158",
		"company": "Kowalski Tools",
		"city": "Warsaw"
	},
	{
		"id": 46,
		"name": "Filip Smith",
		"email": "filip.smith@example.com",
		"phone": "+420 715 659 222",
		"company": "Horvat Print",
		"city": "Brno"
	},
	{
		"id": 47,
		"name": "Bob Müller",
		"email": "bob.muller@example.com",
		"phone": "+420 624 161 229",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 48,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 656 241 172",
		"company": "Svoboda Legal",
		"city": "Lisbon"
	},
	{
		"id": 49,
		"name": "Cleo Novak",
		"email": "cleo.novak@example.com",
		"phone": "+420 662 606 462",
		"company": "Svoboda Legal",
		"city": "Lisbon"
	},
	{
		"id": 50,
		"name": "Bob Silva",
		"email": "bob.silva@example.com",
		"phone": "+420 791 708 748",
		"company": "Novak Logistics",
		"city": "Warsaw"
	},
	{
		"id": 51,
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 689 575 829",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 52,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 667 350 944",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 53,
		"name": "Ann Kowalski",
		"email": "ann.kowalski@example.com",
		"phone": "+420 615 331 543",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 54,
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 695 628 940",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 55,
		"name": "Filip Müller",
		"email": "filip.muller@example.com",
		"phone": "+420 790 413 146",
		"company": "Berg & Silva",
		"city": "Bratislava"
	},
	{
		"id": 56,
		"name": "Ann Silva",
		"email": "ann.silva@example.com",
		"phone": "+420 712 384 583",
		"company": "Berg & Silva",
		"city": "Bratislava"
	},
	{
		"id": 57,
		"name": "Cleo Smith",
		"email": "cleo.smith@example.com",
		"phone": "+420 775 337 885",
		"company": "Novak Logistics",
		"city": "Oslo"
	},
	{
		"id": 58,
		"name": "Hugo Müller",
		"email": "hugo.muller@example.com",
		"phone": "+420 738 840 569",
		"company": "Kowalski Tools",
		"city": "Warsaw"
	},
	{
		"id": 59,
		"name": "Hugo Smith",
		"email": "hugo.smith@example.com",
		"phone": "+420 695 912 498",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 60,
		"name": "Dan Silva",
		"email": "dan.silva@example.com",
		"phone": "+420 745 713 920",
		"company": "Berg & Silva",
		"city": "Berlin"
	},
	{
		"id": 61,
		"name": "Hugo Horvat",
		"email": "hugo.horvat@example.com",
		"phone": "+420 608 237 691",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 62,
		"name": "Filip Novak",
		"email": "filip.novak@example.com",
		"phone": "+420 616 314 374",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 63,
		"name": "Cleo Kowalski",
		"email": "cleo.kowalski@example.com",
		"phone": "+420 663 513 224",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 64,
		"name": "Cleo Svoboda",
		"email": "cleo.svoboda@example.com",
		"phone": "+420 710 259 256",
		"company": "Kowalski Tools",
		"city": "Prague"
	},
	{
		"id": 65,
		"name": "Ann Svoboda",
		"email": "ann.svoboda@example.com",
		"phone": "+420 666 447 588",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 66,
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 621 172 268",
		"company": "Novak Logistics",
		"city": "Vienna"
	},
	{
		"id": 67,
		"name": "Filip Smith",
		"email": "filip.smith@example.com",
		"phone": "+420 643 258 886",
		"company": "Svoboda Legal",
		"city": "Brno"
	},
	{
		"id": 68,
		"name": "Filip Berg",
		"email": "filip.berg@example.com",
		"phone": "+420 742 995 562",
		"company": "Novak Logistics",
		"city": "Vienna"
	},
	{
		"id": 69,
		"name": "Bob Silva",
		"email": "bob.silva@example.com",
		"phone": "+420 796 384 818",
		"company": "Berg & Silva",
		"city": "Vienna"
	},
	{
		"id": 70,
		"name": "Filip Smith",
		"email": "filip.smith@example.com",
		"phone": "+420 631 989 230",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 71,
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 675 189 962",
		"company": "Kowalski Tools",
		"city": "Prague"
	},
	{
		"id": 72,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 767 745 279",
		"company": "Berg & Silva",
		"city": "Warsaw"
	},
	{
		"id": 73,
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 732 268 349",
		"company": "Kowalski Tools",
		"city": "Brno"
	},
	{
		"id": 74,
		"name": "Hugo Kowalski",
		"email": "hugo.kowalski@example.com",
		"phone": "+420 718 990 314",
		"company": "Horvat Print",
		"city": "Prague"
	},
	{
		"id": 75,
		"name": "Jan Novak",
		"email": "jan.novak@example.com",
		"phone": "+420 690 252 352",
		"company": "Berg & Silva",
		"city": "Brno"
	},
	{
		"id": 76,
		"name": "Jan Kowalski",
		"email": "jan.kowalski@example.com",
		"phone": "+420 700 387 619",
		"company": "Horvat Print",
		"city": "Vienna"
	},
	{
		"id": 77,
		"name": "Bob Svoboda",
		"email": "bob.svoboda@example.com",
		"phone": "+420 701 218 464",
		"company": "Horvat Print",
		"city": "Brno"
	},
	{
		"id": 78,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 742 552 640",
		"company": "Berg & Silva",
		"city": "Brno"
	},
	{
		"id": 79,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 710 292 379",
		"company": "Svoboda Legal",
		"city": "Brno"
	},
	{
		"id": 80,
		"name": "Greta Silva",
		"email": "greta.silva@example.com",
		"phone": "+420 647 249 163",
		"company": "Svoboda Legal",
		"city": "Prague"
	},
	{
		"id": 81,
		"name": "Ann Svoboda",
		"email": "ann.svoboda@example.com",
		"phone": "+420 619 257 271",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 82,
		"name": "Filip Horvat",
		"email": "filip.horvat@example.com",
		"phone": "+420 755 404 500",
		"company": "Kowalski Tools",
		"city": "Vienna"
	},
	{
		"id": 83,
		"name": "Jan Svoboda",
		"email": "jan.svoboda@example.com",
		"phone": "+420 647 958 181",
		"company": "Horvat Print",
		"city": "Brno"
	},
	{
		"id": 84,
		"name": "Hugo Svoboda",
		"email": "hugo.svoboda@example.com",
		"phone": "+420 706 109 265",
		"company": "Kowalski Tools",
		"city": "Prague"
	},
	{
		"id": 85,
		"name": "Dan Smith",
		"email": "dan.smith@example.com",
		"phone": "+420 694 309 295",
		"company": "Horvat Print",
		"city": "Vienna"
	},
	{
		"id": 86,
		"name": "Bob Smith",
		"email": "bob.smith@example.com",
		"phone": "+420 601 726 158",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 87,
		"name": "Filip Novak",
		"email": "filip.novak@example.com",
		"phone": "+420 703 999 322",
		"company": "Svoboda Legal",
		"city": "Prague"
	},
	{
		"id": 88,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 766 998 547",
		"company": "Horvat Print",
		"city": "Prague"
	},
	{
		"id": 89,
		"name": "Jan Berg",
		"email": "jan.berg@example.com",
		"phone": "+420 623 198 682",
		"company": "Berg & Silva",
		"city": "Warsaw"
	},
	{
		"id": 90,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 712 251 846",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 91,
		"name": "Cleo Kowalski",
		"email": "cleo.kowalski@example.com",
		"phone": "+420 771 865 982",
		"company": "Novak Logistics",
		"city": "Warsaw"
	},
	{
		"id": 92,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 703 700 701",
		"company": "Novak Logistics",
		"city": "Oslo"
	},
	{
		"id": 93,
		"name": "Ann Svoboda",
		"email": "ann.svoboda@example.com",
		"phone": "+420 796 552 300",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 94,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 712 761 267",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 95,
		"name": "Greta Müller",
		"email": "greta.muller@example.com",
		"phone": "+420 637 911 164",
		"company": "Novak Logistics",
		"city": "Lisbon"
	},
	{
		"id": 96,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 788 949 491",
		"company": "Kowalski Tools",
		"city": "Warsaw"
	},
	{
		"id": 97,
		"name": "Dan Silva",
		"email": "dan.silva@example.com",
		"phone": "+420 691 999 335",
		"company": "Horvat Print",
		"city": "Prague"
	},
	{
		"id": 98,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 615 791 694",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 99,
		"name": "Cleo Svoboda",
		"email": "cleo.svoboda@example.com",
		"phone": "+420 773 489 889",
		"company": "Svoboda Legal",
		"city": "Prague"
	},
	{
		"id": 100,
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 679 230 651",
		"company": "Novak Logistics",
		"city": "Oslo"
	},
	{
		"id": 101,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 678 169 695",
		"company": "Horvat Print",
		"city": "Lisbon"
	},
	{
		"id": 102,
		"name": "Dan Kowalski",
		"email": "dan.kowalski@example.com",
		"phone": "+420 627 128 872",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 103,
		"name": "Greta Berg",
		"email": "greta.berg@example.com",
		"phone": "+420 745 655 400",
		"company": "Berg & Silva",
		"city": "Brno"
	},
	{
		"id": 104,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 628 980 184",
		"company": "Berg & Silva",
		"city": "Warsaw"
	},
	{
		"id": 105,
		"name": "Ann Horvat",
		"email": "ann.horvat@example.com",
		"phone": "+420 618 193 907",
		"company": "Novak Logistics",
		"city": "Berlin"
	},
	{
		"id": 106,
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 742 711 513",
		"company": "Berg & Silva",
		"city": "Berlin"
	},
	{
		"id": 107,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 609 566 960",
		"company": "Novak Logistics",
		"city": "Vienna"
	},
	{
		"id": 108,
		"name": "Cleo Horvat",
		"email": "cleo.horvat@example.com",
		"phone": "+420 675 589 864",
		"company": "Horvat Print",
		"city": "Bratislava"
	},
	{
		"id": 109,
		"name": "Bob Berg",
		"email": "bob.berg@example.com",
		"phone": "+420 662 404 120",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 110,
		"name": "Dan Smith",
		"email": "dan.smith@example.com",
		"phone": "+420 747 328 303",
		"company": "Berg & Silva",
		"city": "Oslo"
	},
	{
		"id": 111,
		"name": "Eva Kowalski",
		"email": "eva.kowalski@example.com",
		"phone": "+420 712 182 852",
		"company": "Berg & Silva",
		"city": "Bratislava"
	},
	{
		"id": 112,
		"name": "Eva Novak",
		"email": "eva.novak@example.com",
		"phone": "+420 652 397 937",
		"company": "Novak Logistics",
		"city": "Warsaw"
	},
	{
		"id": 113,
		"name": "Ann Silva",
		"email": "ann.silva@example.com",
		"phone": "+420 652 936 702",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 114,
		"name": "Cleo Novak",
		"email": "cleo.novak@example.com",
		"phone": "+420 620 722 997",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 115,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 690 263 680",
		"company": "Svoboda Legal",
		"city": "Lisbon"
	},
	{
		"id": 116,
		"name": "Bob Smith",
		"email": "bob.smith@example.com",
		"phone": "+420 781 296 517",
		"company": "Horvat Print",
		"city": "Vienna"
	},
	{
		"id": 117,
		"name": "Cleo Silva",
		"email": "cleo.silva@example.com",
		"phone": "+420 719 927 142",
		"company": "Berg & Silva",
		"city": "Oslo"
	},
	{
		"id": 118,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 727 384 718",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 119,
		"name": "Bob Svoboda",
		"email": "bob.svoboda@example.com",
		"phone": "+420 672 570 668",
		"company": "Horvat Print",
		"city": "Prague"
	},
	{
		"id": 120,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 675 529 688",
		"company": "Horvat Print",
		"city": "Brno"
	},
	{
		"id": 121,
		"name": "Dan Novak",
		"email": "dan.novak@example.com",
		"phone": "+420 687 314 947",
		"company": "Kowalski Tools",
		"city": "Berlin"
	},
	{
		"id": 122,
		"name": "Iris Svoboda",
		"email": "iris.svoboda@example.com",
		"phone": "+420 627 859 363",
		"company": "Horvat Print",
		"city": "Brno"
	},
	{
		"id": 123,
		"name": "Ann Berg",
		"email": "ann.berg@example.com",
		"phone": "+420 674 768 659",
		"company": "Novak Logistics",
		"city": "Vienna",
		"fax": "+420 525 625 716"
	},
	{
		"id": 124,
		"name": "Filip Svoboda",
		"email": "filip.svoboda@example.com",
		"phone": "+420 752 590 731",
		"company": "Berg & Silva",
		"city": "Bratislava"
	},
	{
		"id": 125,
		"name": "Eva Kowalski",
		"email": "eva.kowalski@example.com",
		"phone": "+420 631 590 409",
		"company": "Svoboda Legal",
		"city": "Berlin"
	},
	{
		"id": 126,
		"name": "Bob Silva",
		"email": "bob.silva@example.com",
		"phone": "+420 691 737 541",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 127,
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 649 291 752",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 128,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 737 594 480",
		"company": "Svoboda Legal",
		"city": "Brno"
	},
	{
		"id": 129,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 710 592 171",
		"company": "Berg & Silva",
		"city": "Vienna"
	},
	{
		"id": 130,
		"name": "Bob Müller",
		"email": "bob.muller@example.com",
		"phone": "+420 653 291 284",
		"company": "Kowalski Tools",
		"city": "Vienna"
	},
	{
		"id": 131,
		"name": "Filip Svoboda",
		"email": "filip.svoboda@example.com",
		"phone": "+420 609 442 803",
		"company": "Svoboda Legal",
		"city": "Brno"
	},
	{
		"id": 132,
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 615 254 347",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 133,
		"name": "Greta Novak",
		"email": "greta.novak@example.com",
		"phone": "+420 757 348 297",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 134,
		"name": "Greta Kowalski",
		"email": "greta.kowalski@example.com",
		"phone": "+420 625 131 421",
		"company": "Novak Logistics",
		"city": "Oslo"
	},
	{
		"id": 135,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 797 409 413",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 136,
		"name": "Bob Silva",
		"email": "bob.silva@example.com",
		"phone": "+420 721 426 128",
		"company": "Novak Logistics",
		"city": "Berlin",
		"fax": "+420 433 725 181"
	},
	{
		"id": 137,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 691 879 946",
		"company": "Svoboda Legal",
		"city": "Brno"
	},
	{
		"id": 138,
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 742 176 266",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 139,
		"name": "Ann Kowalski",
		"email": "ann.kowalski@example.com",
		"phone": "+420 619 518 135",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 140,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 710 462 961",
		"company": "Horvat Print",
		"city": "Prague"
	},
	{
		"id": 141,
		"name": "Greta Silva",
		"email": "greta.silva@example.com",
		"phone": "+420 762 154 528",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 142,
		"name": "Ann Horvat",
		"email": "ann.horvat@example.com",
		"phone": "+420 751 969 966",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 143,
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 616 704 255",
		"company": "Novak Logistics",
		"city": "Oslo"
	},
	{
		"id": 144,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 654 522 652",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 145,
		"name": "Bob Kowalski",
		"email": "bob.kowalski@example.com",
		"phone": "+420 776 262 761",
		"company": "Novak Logistics",
		"city": "Berlin"
	},
	{
		"id": 146,
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 634 997 921",
		"company": "Horvat Print",
		"city": "Warsaw"
	},
	{
		"id": 147,
		"name": "Dan Horvat",
		"email": "dan.horvat@example.com",
		"phone": "+420 797 452 339",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 148,
		"name": "Hugo Novak",
		"email": "hugo.novak@example.com",
		"phone": "+420 600 179 340",
		"company": "Kowalski Tools",
		"city": "Prague"
	},
	{
		"id": 149,
		"name": "Ann Silva",
		"email": "ann.silva@example.com",
		"phone": "+420 655 185 261",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 150,
		"name": "Cleo Svoboda",
		"email": "cleo.svoboda@example.com",
		"phone": "+420 616 819 367",
		"company": "Berg & Silva",
		"city": "Brno"
	},
	{
		"id": 151,
		"name": "Jan Novak",
		"email": "jan.novak@example.com",
		"phone": "+420 615 215 107",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 152,
		"name": "Hugo Horvat",
		"email": "hugo.horvat@example.com",
		"phone": "+420 759 788 690",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 153,
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 686 493 301",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 154,
		"name": "Cleo Novak",
		"email": "cleo.novak@example.com",
		"phone": "+420 788 334 849",
		"company": "Novak Logistics",
		"city": "Berlin"
	},
	{
		"id": 155,
		"name": "Eva Svoboda",
		"email": "eva.svoboda@example.com",
		"phone": "+420 691 229 138",
		"company": "Berg & Silva",
		"city": "Vienna"
	},
	{
		"id": 156,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 603 340 976",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 157,
		"name": "Dan Novak",
		"email": "dan.novak@example.com",
		"phone": "+420 723 644 315",
		"company": "Horvat Print",
		"city": "Berlin"
	},
	{
		"id": 158,
		"name": "Eva Smith",
		"email": "eva.smith@example.com",
		"phone": "+420 708 578 719",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 159,
		"name": "Ann Horvat",
		"email": "ann.horvat@example.com",
		"phone": "+420 612 525 966",
		"company": "Novak Logistics",
		"city": "Bratislava"
	},
	{
		"id": 160,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 674 667 880",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 161,
		"name": "Cleo Silva",
		"email": "cleo.silva@example.com",
		"phone": "+420 784 786 591",
		"company": "Berg & Silva",
		"city": "Brno"
	},
	{
		"id": 162,
		"name": "Cleo Novak",
		"email": "cleo.novak@example.com",
		"phone": "+420 799 128 538",
		"company": "Horvat Print",
		"city": "Oslo"
	},
	{
		"id": 163,
		"name": "Eva Silva",
		"email": "eva.silva@example.com",
		"phone": "+420 728 919 387",
		"company": "Novak Logistics",
		"city": "Prague",
		"fax": "+420 577 164 895"
	},
	{
		"id": 164,
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 628 987 768",
		"company": "Novak Logistics",
		"city": "Lisbon"
	},
	{
		"id": 165,
		"name": "Greta Smith",
		"email": "greta.smith@example.com",
		"phone": "+420 612 132 824",
		"company": "Horvat Print",
		"city": "Prague"
	},
	{
		"id": 166,
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 735 937 601",
		"company": "Svoboda Legal",
		"city": "Berlin"
	},
	{
		"id": 167,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 659 780 799",
		"company": "Novak Logistics",
		"city": "Warsaw"
	},
	{
		"id": 168,
		"name": "Bob Novak",
		"email": "bob.novak@example.com",
		"phone": "+420 638 981 244",
		"company": "Novak Logistics",
		"city": "Bratislava"
	},
	{
		"id": 169,
		"name": "Cleo Novak",
		"email": "cleo.novak@example.com",
		"phone": "+420 692 683 907",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 170,
		"name": "Eva Kowalski",
		"email": "eva.kowalski@example.com",
		"phone": "+420 690 904 358",
		"company": "Berg & Silva",
		"city": "Bratislava"
	},
	{
		"id": 171,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 749 785 496",
		"company": "Horvat Print",
		"city": "Prague"
	},
	{
		"id": 172,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 743 407 116",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 173,
		"name": "Ann Kowalski",
		"email": "ann.kowalski@example.com",
		"phone": "+420 724 294 152",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 174,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 658 296 856",
		"company": "Kowalski Tools",
		"city": "Prague"
	},
	{
		"id": 175,
		"name": "Bob Svoboda",
		"email": "bob.svoboda@example.com",
		"phone": "+420 675 557 855",
		"company": "Berg & Silva",
		"city": "Brno"
	},
	{
		"id": 176,
		"name": "Eva Horvat",
		"email": "eva.horvat@example.com",
		"phone": "+420 623 957 741",
		"company": "Novak Logistics",
		"city": "Berlin"
	},
	{
		"id": 177,
		"name": "Bob Smith",
		"email": "bob.smith@example.com",
		"phone": "+420 744 845 437",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 178,
		"name": "Jan Smith",
		"email": "jan.smith@example.com",
		"phone": "+420 658 842 210",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 179,
		"name": "Cleo Smith",
		"email": "cleo.smith@example.com",
		"phone": "+420 662 435 837",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 180,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 736 346 239",
		"company": "Novak Logistics",
		"city": "Vienna"
	},
	{
		"id": 181,
		"name": "Eva Smith",
		"email": "eva.smith@example.com",
		"phone": "+420 667 687 957",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 182,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 687 291 596",
		"company": "Novak Logistics",
		"city": "Vienna"
	},
	{
		"id": 183,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 615 829 318",
		"company": "Berg & Silva",
		"city": "Prague"
	},
	{
		"id": 184,
		"name": "Bob Müller",
		"email": "bob.muller@example.com",
		"phone": "+420 718 406 796",
		"company": "Horvat Print",
		"city": "Prague"
	},
	{
		"id": 185,
		"name": "Ann Müller",
		"email": "ann.muller@example.com",
		"phone": "+420 688 938 918",
		"company": "Berg & Silva",
		"city": "Berlin"
	},
	{
		"id": 186,
		"name": "Eva Novak",
		"email": "eva.novak@example.com",
		"phone": "+420 720 511 157",
		"company": "Horvat Print",
		"city": "Berlin"
	},
	{
		"id": 187,
		"name": "Iris Smith",
		"email": "iris.smith@example.com",
		"phone": "+420 715 420 987",
		"company": "Kowalski Tools",
		"city": "Vienna"
	},
	{
		"id": 188,
		"name": "Ann Kowalski",
		"email": "ann.kowalski@example.com",
		"phone": "+420 784 793 560",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 189,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 676 991 442",
		"company": "Kowalski Tools",
		"city": "Brno"
	},
	{
		"id": 190,
		"name": "Greta Berg",
		"email": "greta.berg@example.com",
		"phone": "+420 711 293 200",
		"company": "Horvat Print",
		"city": "Brno"
	},
	{
		"id": 191,
		"name": "Filip Novak",
		"email": "filip.novak@example.com",
		"phone": "+420 623 659 947",
		"company": "Novak Logistics",
		"city": "Lisbon"
	},
	{
		"id": 192,
		"name": "Bob Svoboda",
		"email": "bob.svoboda@example.com",
		"phone": "+420 726 781 846",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 193,
		"name": "Ann Kowalski",
		"email": "ann.kowalski@example.com",
		"phone": "+420 782 306 565",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 194,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 790 745 694",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 195,
		"name": "Dan Novak",
		"email": "dan.novak@example.com",
		"phone": "+420 677 366 116",
		"company": "Novak Logistics",
		"city": "Vienna"
	},
	{
		"id": 196,
		"name": "Jan Kowalski",
		"email": "jan.kowalski@example.com",
		"phone": "+420 714 165 729",
		"company": "Novak Logistics",
		"city": "Prague"
	},
	{
		"id": 197,
		"name": "Filip Smith",
		"email": "filip.smith@example.com",
		"phone": "+420 633 213 535",
		"company": "Novak Logistics",
		"city": "Brno"
	},
	{
		"id": 198,
		"name": "Ann Novak",
		"email": "ann.novak@example.com",
		"phone": "+420 668 798 275",
		"company": "Novak Logistics",
		"city": "Vienna"
	},
	{
		"id": 199,
		"name": "Ann Smith",
		"email": "ann.smith@example.com",
		"phone": "+420 695 234 225",
		"company": "Novak Logistics",
		"city": "Vienna"
	},
	{
		"id": 200,
		"name": "Bob Müller",
		"email": "bob.muller@example.com",
		"phone": "+420 697 159 653",
		"company": "Horvat Print",
		"city": "Vienna"
	}
]
```

## What you can't see

Two rows that look the same. In the second, the login ends in a character of no width, the site's second letter is a Cyrillic letter that looks like a Latin a, and the attachment's name turns its own direction, so it ends in `.pdf` on screen and in `.exe` in the data. Each is marked where it sits; hover the mark for the character. Copying the value copies it as written in the data.

```json #look-alikes
[
	{
		"login": "admin",
		"site": "paypal.com",
		"attachment": "invoice.pdf"
	},
	{
		"login": "admin​",
		"site": "pаypal.com",
		"attachment": "invoice‮fdp.exe"
	}
]
```
