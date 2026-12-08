# Chart types

The **Charts** page in Getting started shows how a chart comes from a table: group it, pick what to add up, pick how to draw it. These are the drawings it has, each a block with the options that draw it. Every one of them is also a click away in the toolbar over a grouped table.

## Stacked bars

Sales by product, each bar split by the channel that sold it.

```json #stacked
[
	{
		"id": 5000,
		"date": "2025-11-03",
		"region": "Nordics",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 3,
		"revenue": 493.05
	},
	{
		"id": 5001,
		"date": "2025-04-23",
		"region": "Balkans",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 747.31
	},
	{
		"id": 5002,
		"date": "2025-05-20",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 786.24
	},
	{
		"id": 5003,
		"date": "2025-08-15",
		"region": "Nordics",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 167.83
	},
	{
		"id": 5004,
		"date": "2026-02-19",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 3,
		"revenue": 367.47
	},
	{
		"id": 5005,
		"date": "2025-10-12",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Mechanical Keyboard",
		"units": 4,
		"revenue": 706.87
	},
	{
		"id": 5006,
		"date": "2025-12-13",
		"region": "Baltics",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 152.1
	},
	{
		"id": 5007,
		"date": "2026-06-10",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 99.86
	},
	{
		"id": 5008,
		"date": "2025-10-31",
		"region": "Baltics",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 4,
		"revenue": 586.8
	},
	{
		"id": 5009,
		"date": "2025-11-30",
		"region": "Nordics",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 142.09
	},
	{
		"id": 5010,
		"date": "2025-03-16",
		"region": "Central Europe",
		"channel": "Partner",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 730.78
	},
	{
		"id": 5011,
		"date": "2025-01-08",
		"region": "Nordics",
		"channel": "Online",
		"product": "Desk Lamp",
		"units": 1,
		"revenue": 53.33
	},
	{
		"id": 5012,
		"date": "2025-11-02",
		"region": "Baltics",
		"channel": "Store",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 113.77
	},
	{
		"id": 5013,
		"date": "2025-08-06",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 6,
		"revenue": 1005.04
	},
	{
		"id": 5014,
		"date": "2026-01-01",
		"region": "Nordics",
		"channel": "Online",
		"product": "Desk Lamp",
		"units": 2,
		"revenue": 89.33
	},
	{
		"id": 5015,
		"date": "2025-01-23",
		"region": "Baltics",
		"channel": "Store",
		"product": "Organic Coffee Beans",
		"units": 6,
		"revenue": 165.37
	},
	{
		"id": 5016,
		"date": "2025-02-10",
		"region": "Balkans",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 104.82
	},
	{
		"id": 5017,
		"date": "2026-01-29",
		"region": "Nordics",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 3,
		"revenue": 464.44
	},
	{
		"id": 5018,
		"date": "2025-07-27",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 2,
		"revenue": 330.24
	},
	{
		"id": 5019,
		"date": "2025-12-08",
		"region": "Iberia",
		"channel": "Online",
		"product": "Desk Lamp",
		"units": 4,
		"revenue": 221.05
	},
	{
		"id": 5020,
		"date": "2026-03-11",
		"region": "Nordics",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 3,
		"revenue": 77.03
	},
	{
		"id": 5021,
		"date": "2026-02-17",
		"region": "Baltics",
		"channel": "Partner",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 760.13
	},
	{
		"id": 5022,
		"date": "2025-09-22",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 6,
		"revenue": 784.96
	},
	{
		"id": 5023,
		"date": "2026-02-06",
		"region": "Nordics",
		"channel": "Online",
		"product": "Mechanical Keyboard",
		"units": 5,
		"revenue": 779.16
	},
	{
		"id": 5024,
		"date": "2025-09-04",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 2,
		"revenue": 52.42
	},
	{
		"id": 5025,
		"date": "2026-01-05",
		"region": "Iberia",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 2,
		"revenue": 277.32
	},
	{
		"id": 5026,
		"date": "2025-01-20",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Mechanical Keyboard",
		"units": 6,
		"revenue": 844.38
	},
	{
		"id": 5027,
		"date": "2025-06-19",
		"region": "Baltics",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 720.37
	},
	{
		"id": 5028,
		"date": "2025-02-14",
		"region": "Nordics",
		"channel": "Partner",
		"product": "Mechanical Keyboard",
		"units": 5,
		"revenue": 734.1
	},
	{
		"id": 5029,
		"date": "2026-01-15",
		"region": "Iberia",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 162.39
	},
	{
		"id": 5030,
		"date": "2025-08-16",
		"region": "Baltics",
		"channel": "Partner",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 169.74
	},
	{
		"id": 5031,
		"date": "2025-04-13",
		"region": "Iberia",
		"channel": "Online",
		"product": "Water Bottle",
		"units": 6,
		"revenue": 228.95
	},
	{
		"id": 5032,
		"date": "2025-06-04",
		"region": "Iberia",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 5,
		"revenue": 133.02
	},
	{
		"id": 5033,
		"date": "2025-07-28",
		"region": "Balkans",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 141.03
	},
	{
		"id": 5034,
		"date": "2026-01-28",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 130.72
	},
	{
		"id": 5035,
		"date": "2025-07-08",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 2,
		"revenue": 315.54
	},
	{
		"id": 5036,
		"date": "2025-04-21",
		"region": "Iberia",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 23.92
	},
	{
		"id": 5037,
		"date": "2025-06-08",
		"region": "Nordics",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 699.24
	},
	{
		"id": 5038,
		"date": "2026-04-22",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 129.55
	},
	{
		"id": 5039,
		"date": "2025-09-02",
		"region": "Balkans",
		"channel": "Online",
		"product": "Desk Lamp",
		"units": 1,
		"revenue": 42.64
	},
	{
		"id": 5040,
		"date": "2025-06-27",
		"region": "Nordics",
		"channel": "Partner",
		"product": "Mechanical Keyboard",
		"units": 6,
		"revenue": 1087.91
	},
	{
		"id": 5041,
		"date": "2026-05-21",
		"region": "Iberia",
		"channel": "Store",
		"product": "Mechanical Keyboard",
		"units": 1,
		"revenue": 143.09
	},
	{
		"id": 5042,
		"date": "2025-12-05",
		"region": "Nordics",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 21.3
	},
	{
		"id": 5043,
		"date": "2026-01-16",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Water Bottle",
		"units": 4,
		"revenue": 146.89
	},
	{
		"id": 5044,
		"date": "2025-03-08",
		"region": "Central Europe",
		"channel": "Partner",
		"product": "Water Bottle",
		"units": 6,
		"revenue": 220.24
	},
	{
		"id": 5045,
		"date": "2025-01-16",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Mechanical Keyboard",
		"units": 4,
		"revenue": 670.66
	},
	{
		"id": 5046,
		"date": "2025-06-06",
		"region": "Nordics",
		"channel": "Store",
		"product": "Water Bottle",
		"units": 1,
		"revenue": 38.35
	},
	{
		"id": 5047,
		"date": "2025-01-08",
		"region": "Iberia",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 5,
		"revenue": 670.86
	},
	{
		"id": 5048,
		"date": "2025-09-06",
		"region": "Iberia",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 3,
		"revenue": 517.26
	},
	{
		"id": 5049,
		"date": "2025-02-12",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 4,
		"revenue": 545.1
	},
	{
		"id": 5050,
		"date": "2025-07-26",
		"region": "Balkans",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 2,
		"revenue": 237.35
	},
	{
		"id": 5051,
		"date": "2025-09-17",
		"region": "Central Europe",
		"channel": "Partner",
		"product": "Mechanical Keyboard",
		"units": 5,
		"revenue": 904.09
	},
	{
		"id": 5052,
		"date": "2026-04-16",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 791.8
	},
	{
		"id": 5053,
		"date": "2025-05-20",
		"region": "Baltics",
		"channel": "Partner",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 26.18
	},
	{
		"id": 5054,
		"date": "2025-01-01",
		"region": "Balkans",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 2,
		"revenue": 229.41
	},
	{
		"id": 5055,
		"date": "2025-04-13",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 21.63
	},
	{
		"id": 5056,
		"date": "2025-11-24",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 107.09
	},
	{
		"id": 5057,
		"date": "2025-12-05",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 4,
		"revenue": 604.4
	},
	{
		"id": 5058,
		"date": "2025-01-26",
		"region": "Balkans",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 6,
		"revenue": 988.95
	},
	{
		"id": 5059,
		"date": "2025-06-25",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 3,
		"revenue": 438.56
	},
	{
		"id": 5060,
		"date": "2025-09-30",
		"region": "Nordics",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 100.7
	},
	{
		"id": 5061,
		"date": "2025-12-04",
		"region": "Nordics",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 5,
		"revenue": 605.86
	},
	{
		"id": 5062,
		"date": "2025-05-18",
		"region": "Iberia",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 5,
		"revenue": 634.79
	},
	{
		"id": 5063,
		"date": "2025-11-10",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 4,
		"revenue": 619.98
	},
	{
		"id": 5064,
		"date": "2026-01-05",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 169
	},
	{
		"id": 5065,
		"date": "2026-05-08",
		"region": "Nordics",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 134.36
	},
	{
		"id": 5066,
		"date": "2025-01-16",
		"region": "Nordics",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 1,
		"revenue": 122.31
	},
	{
		"id": 5067,
		"date": "2026-04-28",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 6,
		"revenue": 137.52
	},
	{
		"id": 5068,
		"date": "2025-01-21",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 5,
		"revenue": 125.76
	},
	{
		"id": 5069,
		"date": "2025-09-29",
		"region": "Iberia",
		"channel": "Store",
		"product": "Water Bottle",
		"units": 4,
		"revenue": 122.61
	},
	{
		"id": 5070,
		"date": "2025-02-26",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 5,
		"revenue": 126.1
	},
	{
		"id": 5071,
		"date": "2025-09-25",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 3,
		"revenue": 492.96
	},
	{
		"id": 5072,
		"date": "2025-10-19",
		"region": "Iberia",
		"channel": "Store",
		"product": "Water Bottle",
		"units": 1,
		"revenue": 39.18
	},
	{
		"id": 5073,
		"date": "2025-04-26",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 6,
		"revenue": 804.28
	},
	{
		"id": 5074,
		"date": "2025-01-08",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 2,
		"revenue": 290.01
	},
	{
		"id": 5075,
		"date": "2025-05-25",
		"region": "Balkans",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 2,
		"revenue": 304.7
	},
	{
		"id": 5076,
		"date": "2025-07-23",
		"region": "Iberia",
		"channel": "Online",
		"product": "Water Bottle",
		"units": 2,
		"revenue": 79.43
	},
	{
		"id": 5077,
		"date": "2025-08-23",
		"region": "Balkans",
		"channel": "Online",
		"product": "Mechanical Keyboard",
		"units": 5,
		"revenue": 730.32
	},
	{
		"id": 5078,
		"date": "2025-07-15",
		"region": "Central Europe",
		"channel": "Partner",
		"product": "Water Bottle",
		"units": 3,
		"revenue": 92.98
	},
	{
		"id": 5079,
		"date": "2025-08-07",
		"region": "Baltics",
		"channel": "Partner",
		"product": "Desk Lamp",
		"units": 4,
		"revenue": 201.34
	},
	{
		"id": 5080,
		"date": "2026-04-20",
		"region": "Iberia",
		"channel": "Partner",
		"product": "Organic Coffee Beans",
		"units": 6,
		"revenue": 140.41
	},
	{
		"id": 5081,
		"date": "2025-04-18",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 3,
		"revenue": 368.94
	},
	{
		"id": 5082,
		"date": "2026-05-12",
		"region": "Balkans",
		"channel": "Online",
		"product": "Water Bottle",
		"units": 1,
		"revenue": 34.99
	},
	{
		"id": 5083,
		"date": "2025-08-07",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 1,
		"revenue": 115.36
	},
	{
		"id": 5084,
		"date": "2025-05-24",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 159.04
	},
	{
		"id": 5085,
		"date": "2025-11-05",
		"region": "Balkans",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 26.57
	},
	{
		"id": 5086,
		"date": "2025-10-13",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 2,
		"revenue": 310.38
	},
	{
		"id": 5087,
		"date": "2025-07-16",
		"region": "Iberia",
		"channel": "Store",
		"product": "Mechanical Keyboard",
		"units": 4,
		"revenue": 564.58
	},
	{
		"id": 5088,
		"date": "2025-04-25",
		"region": "Baltics",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 5,
		"revenue": 131.46
	},
	{
		"id": 5089,
		"date": "2025-07-13",
		"region": "Central Europe",
		"channel": "Partner",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 647.23
	},
	{
		"id": 5090,
		"date": "2026-03-19",
		"region": "Central Europe",
		"channel": "Partner",
		"product": "Mechanical Keyboard",
		"units": 4,
		"revenue": 669.53
	},
	{
		"id": 5091,
		"date": "2025-11-07",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Mechanical Keyboard",
		"units": 2,
		"revenue": 353.87
	},
	{
		"id": 5092,
		"date": "2025-04-27",
		"region": "Iberia",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 856.02
	},
	{
		"id": 5093,
		"date": "2025-02-27",
		"region": "Nordics",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 4,
		"revenue": 544.3
	},
	{
		"id": 5094,
		"date": "2026-02-02",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Water Bottle",
		"units": 3,
		"revenue": 113.65
	},
	{
		"id": 5095,
		"date": "2025-09-05",
		"region": "Balkans",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 2,
		"revenue": 271.41
	},
	{
		"id": 5096,
		"date": "2026-03-01",
		"region": "Balkans",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 5,
		"revenue": 603.89
	},
	{
		"id": 5097,
		"date": "2025-08-30",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 90.33
	},
	{
		"id": 5098,
		"date": "2026-04-25",
		"region": "Iberia",
		"channel": "Store",
		"product": "Mechanical Keyboard",
		"units": 3,
		"revenue": 413.75
	},
	{
		"id": 5099,
		"date": "2026-03-02",
		"region": "Nordics",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 4,
		"revenue": 489.02
	},
	{
		"id": 5100,
		"date": "2025-08-29",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 6,
		"revenue": 1021.75
	},
	{
		"id": 5101,
		"date": "2026-01-22",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 6,
		"revenue": 762.82
	},
	{
		"id": 5102,
		"date": "2026-01-07",
		"region": "Balkans",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 4,
		"revenue": 581.13
	},
	{
		"id": 5103,
		"date": "2025-05-10",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 3,
		"revenue": 413.52
	},
	{
		"id": 5104,
		"date": "2025-10-13",
		"region": "Balkans",
		"channel": "Store",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 26.48
	},
	{
		"id": 5105,
		"date": "2026-05-12",
		"region": "Iberia",
		"channel": "Online",
		"product": "Mechanical Keyboard",
		"units": 1,
		"revenue": 160.77
	},
	{
		"id": 5106,
		"date": "2025-06-30",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 4,
		"revenue": 641.72
	},
	{
		"id": 5107,
		"date": "2025-05-13",
		"region": "Iberia",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 3,
		"revenue": 412.7
	},
	{
		"id": 5108,
		"date": "2026-03-20",
		"region": "Balkans",
		"channel": "Online",
		"product": "Mechanical Keyboard",
		"units": 5,
		"revenue": 802.57
	},
	{
		"id": 5109,
		"date": "2026-06-20",
		"region": "Iberia",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 6,
		"revenue": 162.02
	},
	{
		"id": 5110,
		"date": "2025-11-12",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 28.72
	},
	{
		"id": 5111,
		"date": "2025-03-30",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 27.85
	},
	{
		"id": 5112,
		"date": "2026-06-14",
		"region": "Iberia",
		"channel": "Online",
		"product": "Desk Lamp",
		"units": 5,
		"revenue": 250.17
	},
	{
		"id": 5113,
		"date": "2025-07-20",
		"region": "Balkans",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 5,
		"revenue": 137.59
	},
	{
		"id": 5114,
		"date": "2025-07-06",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 96.2
	},
	{
		"id": 5115,
		"date": "2026-02-18",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 3,
		"revenue": 374.71
	},
	{
		"id": 5116,
		"date": "2026-03-05",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 111.64
	},
	{
		"id": 5117,
		"date": "2026-04-25",
		"region": "Nordics",
		"channel": "Partner",
		"product": "Desk Lamp",
		"units": 3,
		"revenue": 172.18
	},
	{
		"id": 5118,
		"date": "2025-02-11",
		"region": "Nordics",
		"channel": "Partner",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 150.93
	},
	{
		"id": 5119,
		"date": "2025-01-15",
		"region": "Nordics",
		"channel": "Partner",
		"product": "Running Shoes",
		"units": 6,
		"revenue": 661.13
	}
]
```

## A pie

Each channel's share of the revenue. Past a handful of slices the smallest join one slice, Other; a treemap shows every one.

```json #pie
[
	{
		"id": 5000,
		"date": "2025-11-03",
		"region": "Nordics",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 3,
		"revenue": 493.05
	},
	{
		"id": 5001,
		"date": "2025-04-23",
		"region": "Balkans",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 747.31
	},
	{
		"id": 5002,
		"date": "2025-05-20",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 786.24
	},
	{
		"id": 5003,
		"date": "2025-08-15",
		"region": "Nordics",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 167.83
	},
	{
		"id": 5004,
		"date": "2026-02-19",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 3,
		"revenue": 367.47
	},
	{
		"id": 5005,
		"date": "2025-10-12",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Mechanical Keyboard",
		"units": 4,
		"revenue": 706.87
	},
	{
		"id": 5006,
		"date": "2025-12-13",
		"region": "Baltics",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 152.1
	},
	{
		"id": 5007,
		"date": "2026-06-10",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 99.86
	},
	{
		"id": 5008,
		"date": "2025-10-31",
		"region": "Baltics",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 4,
		"revenue": 586.8
	},
	{
		"id": 5009,
		"date": "2025-11-30",
		"region": "Nordics",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 142.09
	},
	{
		"id": 5010,
		"date": "2025-03-16",
		"region": "Central Europe",
		"channel": "Partner",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 730.78
	},
	{
		"id": 5011,
		"date": "2025-01-08",
		"region": "Nordics",
		"channel": "Online",
		"product": "Desk Lamp",
		"units": 1,
		"revenue": 53.33
	},
	{
		"id": 5012,
		"date": "2025-11-02",
		"region": "Baltics",
		"channel": "Store",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 113.77
	},
	{
		"id": 5013,
		"date": "2025-08-06",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 6,
		"revenue": 1005.04
	},
	{
		"id": 5014,
		"date": "2026-01-01",
		"region": "Nordics",
		"channel": "Online",
		"product": "Desk Lamp",
		"units": 2,
		"revenue": 89.33
	},
	{
		"id": 5015,
		"date": "2025-01-23",
		"region": "Baltics",
		"channel": "Store",
		"product": "Organic Coffee Beans",
		"units": 6,
		"revenue": 165.37
	},
	{
		"id": 5016,
		"date": "2025-02-10",
		"region": "Balkans",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 104.82
	},
	{
		"id": 5017,
		"date": "2026-01-29",
		"region": "Nordics",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 3,
		"revenue": 464.44
	},
	{
		"id": 5018,
		"date": "2025-07-27",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 2,
		"revenue": 330.24
	},
	{
		"id": 5019,
		"date": "2025-12-08",
		"region": "Iberia",
		"channel": "Online",
		"product": "Desk Lamp",
		"units": 4,
		"revenue": 221.05
	},
	{
		"id": 5020,
		"date": "2026-03-11",
		"region": "Nordics",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 3,
		"revenue": 77.03
	},
	{
		"id": 5021,
		"date": "2026-02-17",
		"region": "Baltics",
		"channel": "Partner",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 760.13
	},
	{
		"id": 5022,
		"date": "2025-09-22",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 6,
		"revenue": 784.96
	},
	{
		"id": 5023,
		"date": "2026-02-06",
		"region": "Nordics",
		"channel": "Online",
		"product": "Mechanical Keyboard",
		"units": 5,
		"revenue": 779.16
	},
	{
		"id": 5024,
		"date": "2025-09-04",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 2,
		"revenue": 52.42
	},
	{
		"id": 5025,
		"date": "2026-01-05",
		"region": "Iberia",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 2,
		"revenue": 277.32
	},
	{
		"id": 5026,
		"date": "2025-01-20",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Mechanical Keyboard",
		"units": 6,
		"revenue": 844.38
	},
	{
		"id": 5027,
		"date": "2025-06-19",
		"region": "Baltics",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 720.37
	},
	{
		"id": 5028,
		"date": "2025-02-14",
		"region": "Nordics",
		"channel": "Partner",
		"product": "Mechanical Keyboard",
		"units": 5,
		"revenue": 734.1
	},
	{
		"id": 5029,
		"date": "2026-01-15",
		"region": "Iberia",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 162.39
	},
	{
		"id": 5030,
		"date": "2025-08-16",
		"region": "Baltics",
		"channel": "Partner",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 169.74
	},
	{
		"id": 5031,
		"date": "2025-04-13",
		"region": "Iberia",
		"channel": "Online",
		"product": "Water Bottle",
		"units": 6,
		"revenue": 228.95
	},
	{
		"id": 5032,
		"date": "2025-06-04",
		"region": "Iberia",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 5,
		"revenue": 133.02
	},
	{
		"id": 5033,
		"date": "2025-07-28",
		"region": "Balkans",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 141.03
	},
	{
		"id": 5034,
		"date": "2026-01-28",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 130.72
	},
	{
		"id": 5035,
		"date": "2025-07-08",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 2,
		"revenue": 315.54
	},
	{
		"id": 5036,
		"date": "2025-04-21",
		"region": "Iberia",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 23.92
	},
	{
		"id": 5037,
		"date": "2025-06-08",
		"region": "Nordics",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 699.24
	},
	{
		"id": 5038,
		"date": "2026-04-22",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 129.55
	},
	{
		"id": 5039,
		"date": "2025-09-02",
		"region": "Balkans",
		"channel": "Online",
		"product": "Desk Lamp",
		"units": 1,
		"revenue": 42.64
	},
	{
		"id": 5040,
		"date": "2025-06-27",
		"region": "Nordics",
		"channel": "Partner",
		"product": "Mechanical Keyboard",
		"units": 6,
		"revenue": 1087.91
	},
	{
		"id": 5041,
		"date": "2026-05-21",
		"region": "Iberia",
		"channel": "Store",
		"product": "Mechanical Keyboard",
		"units": 1,
		"revenue": 143.09
	},
	{
		"id": 5042,
		"date": "2025-12-05",
		"region": "Nordics",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 21.3
	},
	{
		"id": 5043,
		"date": "2026-01-16",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Water Bottle",
		"units": 4,
		"revenue": 146.89
	},
	{
		"id": 5044,
		"date": "2025-03-08",
		"region": "Central Europe",
		"channel": "Partner",
		"product": "Water Bottle",
		"units": 6,
		"revenue": 220.24
	},
	{
		"id": 5045,
		"date": "2025-01-16",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Mechanical Keyboard",
		"units": 4,
		"revenue": 670.66
	},
	{
		"id": 5046,
		"date": "2025-06-06",
		"region": "Nordics",
		"channel": "Store",
		"product": "Water Bottle",
		"units": 1,
		"revenue": 38.35
	},
	{
		"id": 5047,
		"date": "2025-01-08",
		"region": "Iberia",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 5,
		"revenue": 670.86
	},
	{
		"id": 5048,
		"date": "2025-09-06",
		"region": "Iberia",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 3,
		"revenue": 517.26
	},
	{
		"id": 5049,
		"date": "2025-02-12",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 4,
		"revenue": 545.1
	},
	{
		"id": 5050,
		"date": "2025-07-26",
		"region": "Balkans",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 2,
		"revenue": 237.35
	},
	{
		"id": 5051,
		"date": "2025-09-17",
		"region": "Central Europe",
		"channel": "Partner",
		"product": "Mechanical Keyboard",
		"units": 5,
		"revenue": 904.09
	},
	{
		"id": 5052,
		"date": "2026-04-16",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 791.8
	},
	{
		"id": 5053,
		"date": "2025-05-20",
		"region": "Baltics",
		"channel": "Partner",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 26.18
	},
	{
		"id": 5054,
		"date": "2025-01-01",
		"region": "Balkans",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 2,
		"revenue": 229.41
	},
	{
		"id": 5055,
		"date": "2025-04-13",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 21.63
	},
	{
		"id": 5056,
		"date": "2025-11-24",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 107.09
	},
	{
		"id": 5057,
		"date": "2025-12-05",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 4,
		"revenue": 604.4
	},
	{
		"id": 5058,
		"date": "2025-01-26",
		"region": "Balkans",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 6,
		"revenue": 988.95
	},
	{
		"id": 5059,
		"date": "2025-06-25",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 3,
		"revenue": 438.56
	},
	{
		"id": 5060,
		"date": "2025-09-30",
		"region": "Nordics",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 100.7
	},
	{
		"id": 5061,
		"date": "2025-12-04",
		"region": "Nordics",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 5,
		"revenue": 605.86
	},
	{
		"id": 5062,
		"date": "2025-05-18",
		"region": "Iberia",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 5,
		"revenue": 634.79
	},
	{
		"id": 5063,
		"date": "2025-11-10",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 4,
		"revenue": 619.98
	},
	{
		"id": 5064,
		"date": "2026-01-05",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 169
	},
	{
		"id": 5065,
		"date": "2026-05-08",
		"region": "Nordics",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 134.36
	},
	{
		"id": 5066,
		"date": "2025-01-16",
		"region": "Nordics",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 1,
		"revenue": 122.31
	},
	{
		"id": 5067,
		"date": "2026-04-28",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 6,
		"revenue": 137.52
	},
	{
		"id": 5068,
		"date": "2025-01-21",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 5,
		"revenue": 125.76
	},
	{
		"id": 5069,
		"date": "2025-09-29",
		"region": "Iberia",
		"channel": "Store",
		"product": "Water Bottle",
		"units": 4,
		"revenue": 122.61
	},
	{
		"id": 5070,
		"date": "2025-02-26",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 5,
		"revenue": 126.1
	},
	{
		"id": 5071,
		"date": "2025-09-25",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 3,
		"revenue": 492.96
	},
	{
		"id": 5072,
		"date": "2025-10-19",
		"region": "Iberia",
		"channel": "Store",
		"product": "Water Bottle",
		"units": 1,
		"revenue": 39.18
	},
	{
		"id": 5073,
		"date": "2025-04-26",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 6,
		"revenue": 804.28
	},
	{
		"id": 5074,
		"date": "2025-01-08",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 2,
		"revenue": 290.01
	},
	{
		"id": 5075,
		"date": "2025-05-25",
		"region": "Balkans",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 2,
		"revenue": 304.7
	},
	{
		"id": 5076,
		"date": "2025-07-23",
		"region": "Iberia",
		"channel": "Online",
		"product": "Water Bottle",
		"units": 2,
		"revenue": 79.43
	},
	{
		"id": 5077,
		"date": "2025-08-23",
		"region": "Balkans",
		"channel": "Online",
		"product": "Mechanical Keyboard",
		"units": 5,
		"revenue": 730.32
	},
	{
		"id": 5078,
		"date": "2025-07-15",
		"region": "Central Europe",
		"channel": "Partner",
		"product": "Water Bottle",
		"units": 3,
		"revenue": 92.98
	},
	{
		"id": 5079,
		"date": "2025-08-07",
		"region": "Baltics",
		"channel": "Partner",
		"product": "Desk Lamp",
		"units": 4,
		"revenue": 201.34
	},
	{
		"id": 5080,
		"date": "2026-04-20",
		"region": "Iberia",
		"channel": "Partner",
		"product": "Organic Coffee Beans",
		"units": 6,
		"revenue": 140.41
	},
	{
		"id": 5081,
		"date": "2025-04-18",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 3,
		"revenue": 368.94
	},
	{
		"id": 5082,
		"date": "2026-05-12",
		"region": "Balkans",
		"channel": "Online",
		"product": "Water Bottle",
		"units": 1,
		"revenue": 34.99
	},
	{
		"id": 5083,
		"date": "2025-08-07",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 1,
		"revenue": 115.36
	},
	{
		"id": 5084,
		"date": "2025-05-24",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 159.04
	},
	{
		"id": 5085,
		"date": "2025-11-05",
		"region": "Balkans",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 26.57
	},
	{
		"id": 5086,
		"date": "2025-10-13",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 2,
		"revenue": 310.38
	},
	{
		"id": 5087,
		"date": "2025-07-16",
		"region": "Iberia",
		"channel": "Store",
		"product": "Mechanical Keyboard",
		"units": 4,
		"revenue": 564.58
	},
	{
		"id": 5088,
		"date": "2025-04-25",
		"region": "Baltics",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 5,
		"revenue": 131.46
	},
	{
		"id": 5089,
		"date": "2025-07-13",
		"region": "Central Europe",
		"channel": "Partner",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 647.23
	},
	{
		"id": 5090,
		"date": "2026-03-19",
		"region": "Central Europe",
		"channel": "Partner",
		"product": "Mechanical Keyboard",
		"units": 4,
		"revenue": 669.53
	},
	{
		"id": 5091,
		"date": "2025-11-07",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Mechanical Keyboard",
		"units": 2,
		"revenue": 353.87
	},
	{
		"id": 5092,
		"date": "2025-04-27",
		"region": "Iberia",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 5,
		"revenue": 856.02
	},
	{
		"id": 5093,
		"date": "2025-02-27",
		"region": "Nordics",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 4,
		"revenue": 544.3
	},
	{
		"id": 5094,
		"date": "2026-02-02",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Water Bottle",
		"units": 3,
		"revenue": 113.65
	},
	{
		"id": 5095,
		"date": "2025-09-05",
		"region": "Balkans",
		"channel": "Store",
		"product": "Running Shoes",
		"units": 2,
		"revenue": 271.41
	},
	{
		"id": 5096,
		"date": "2026-03-01",
		"region": "Balkans",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 5,
		"revenue": 603.89
	},
	{
		"id": 5097,
		"date": "2025-08-30",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 90.33
	},
	{
		"id": 5098,
		"date": "2026-04-25",
		"region": "Iberia",
		"channel": "Store",
		"product": "Mechanical Keyboard",
		"units": 3,
		"revenue": 413.75
	},
	{
		"id": 5099,
		"date": "2026-03-02",
		"region": "Nordics",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 4,
		"revenue": 489.02
	},
	{
		"id": 5100,
		"date": "2025-08-29",
		"region": "Central Europe",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 6,
		"revenue": 1021.75
	},
	{
		"id": 5101,
		"date": "2026-01-22",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 6,
		"revenue": 762.82
	},
	{
		"id": 5102,
		"date": "2026-01-07",
		"region": "Balkans",
		"channel": "Store",
		"product": "Wireless Headphones",
		"units": 4,
		"revenue": 581.13
	},
	{
		"id": 5103,
		"date": "2025-05-10",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 3,
		"revenue": 413.52
	},
	{
		"id": 5104,
		"date": "2025-10-13",
		"region": "Balkans",
		"channel": "Store",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 26.48
	},
	{
		"id": 5105,
		"date": "2026-05-12",
		"region": "Iberia",
		"channel": "Online",
		"product": "Mechanical Keyboard",
		"units": 1,
		"revenue": 160.77
	},
	{
		"id": 5106,
		"date": "2025-06-30",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 4,
		"revenue": 641.72
	},
	{
		"id": 5107,
		"date": "2025-05-13",
		"region": "Iberia",
		"channel": "Online",
		"product": "Wireless Headphones",
		"units": 3,
		"revenue": 412.7
	},
	{
		"id": 5108,
		"date": "2026-03-20",
		"region": "Balkans",
		"channel": "Online",
		"product": "Mechanical Keyboard",
		"units": 5,
		"revenue": 802.57
	},
	{
		"id": 5109,
		"date": "2026-06-20",
		"region": "Iberia",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 6,
		"revenue": 162.02
	},
	{
		"id": 5110,
		"date": "2025-11-12",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 28.72
	},
	{
		"id": 5111,
		"date": "2025-03-30",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 1,
		"revenue": 27.85
	},
	{
		"id": 5112,
		"date": "2026-06-14",
		"region": "Iberia",
		"channel": "Online",
		"product": "Desk Lamp",
		"units": 5,
		"revenue": 250.17
	},
	{
		"id": 5113,
		"date": "2025-07-20",
		"region": "Balkans",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 5,
		"revenue": 137.59
	},
	{
		"id": 5114,
		"date": "2025-07-06",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 96.2
	},
	{
		"id": 5115,
		"date": "2026-02-18",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Running Shoes",
		"units": 3,
		"revenue": 374.71
	},
	{
		"id": 5116,
		"date": "2026-03-05",
		"region": "Central Europe",
		"channel": "Online",
		"product": "Organic Coffee Beans",
		"units": 4,
		"revenue": 111.64
	},
	{
		"id": 5117,
		"date": "2026-04-25",
		"region": "Nordics",
		"channel": "Partner",
		"product": "Desk Lamp",
		"units": 3,
		"revenue": 172.18
	},
	{
		"id": 5118,
		"date": "2025-02-11",
		"region": "Nordics",
		"channel": "Partner",
		"product": "Wireless Headphones",
		"units": 1,
		"revenue": 150.93
	},
	{
		"id": 5119,
		"date": "2025-01-15",
		"region": "Nordics",
		"channel": "Partner",
		"product": "Running Shoes",
		"units": 6,
		"revenue": 661.13
	}
]
```

## A treemap

A month's cloud bill by service. Two dozen services, a few costing most of it, every one shown as a rectangle as large as its cost.

```json #treemap
[
	{
		"id": "LI-0001",
		"service": "Compute",
		"sku": "On-demand instances",
		"region": "eu-central",
		"cost": 2938.35
	},
	{
		"id": "LI-0002",
		"service": "Compute",
		"sku": "Reserved instances",
		"region": "eu-central",
		"cost": 4608.46
	},
	{
		"id": "LI-0003",
		"service": "Compute",
		"sku": "Reserved instances",
		"region": "ap-southeast",
		"cost": 714.35
	},
	{
		"id": "LI-0004",
		"service": "Compute",
		"sku": "Spot instances",
		"region": "eu-central",
		"cost": 2328.05
	},
	{
		"id": "LI-0005",
		"service": "Compute",
		"sku": "Spot instances",
		"region": "ap-southeast",
		"cost": 791.06
	},
	{
		"id": "LI-0006",
		"service": "Kubernetes",
		"sku": "Cluster management",
		"region": "eu-central",
		"cost": 3955.38
	},
	{
		"id": "LI-0007",
		"service": "Kubernetes",
		"sku": "Cluster management",
		"region": "us-east",
		"cost": 1314.96
	},
	{
		"id": "LI-0008",
		"service": "Kubernetes",
		"sku": "Worker nodes",
		"region": "eu-central",
		"cost": 3948.37
	},
	{
		"id": "LI-0009",
		"service": "Kubernetes",
		"sku": "Worker nodes",
		"region": "us-east",
		"cost": 1765.88
	},
	{
		"id": "LI-0010",
		"service": "Kubernetes",
		"sku": "Worker nodes",
		"region": "ap-southeast",
		"cost": 339.79
	},
	{
		"id": "LI-0011",
		"service": "Database",
		"sku": "Instance hours",
		"region": "eu-central",
		"cost": 1671.37
	},
	{
		"id": "LI-0012",
		"service": "Database",
		"sku": "Instance hours",
		"region": "us-east",
		"cost": 456.34
	},
	{
		"id": "LI-0013",
		"service": "Database",
		"sku": "Instance hours",
		"region": "ap-southeast",
		"cost": 229.89
	},
	{
		"id": "LI-0014",
		"service": "Database",
		"sku": "Storage",
		"region": "eu-central",
		"cost": 1684.19
	},
	{
		"id": "LI-0015",
		"service": "Database",
		"sku": "Storage",
		"region": "us-east",
		"cost": 561.65
	},
	{
		"id": "LI-0016",
		"service": "Database",
		"sku": "Storage",
		"region": "ap-southeast",
		"cost": 167.32
	},
	{
		"id": "LI-0017",
		"service": "Database",
		"sku": "Backups",
		"region": "eu-central",
		"cost": 1287.87
	},
	{
		"id": "LI-0018",
		"service": "Database",
		"sku": "Backups",
		"region": "us-east",
		"cost": 483.89
	},
	{
		"id": "LI-0019",
		"service": "Database",
		"sku": "I/O requests",
		"region": "eu-central",
		"cost": 1042.85
	},
	{
		"id": "LI-0020",
		"service": "Object storage",
		"sku": "Standard storage",
		"region": "eu-central",
		"cost": 1145.98
	},
	{
		"id": "LI-0021",
		"service": "Object storage",
		"sku": "Standard storage",
		"region": "us-east",
		"cost": 349.63
	},
	{
		"id": "LI-0022",
		"service": "Object storage",
		"sku": "Standard storage",
		"region": "ap-southeast",
		"cost": 192.28
	},
	{
		"id": "LI-0023",
		"service": "Object storage",
		"sku": "Infrequent access",
		"region": "eu-central",
		"cost": 1381.08
	},
	{
		"id": "LI-0024",
		"service": "Object storage",
		"sku": "Infrequent access",
		"region": "ap-southeast",
		"cost": 120.61
	},
	{
		"id": "LI-0025",
		"service": "Object storage",
		"sku": "Requests",
		"region": "eu-central",
		"cost": 939.94
	},
	{
		"id": "LI-0026",
		"service": "Object storage",
		"sku": "Requests",
		"region": "us-east",
		"cost": 521.47
	},
	{
		"id": "LI-0027",
		"service": "Object storage",
		"sku": "Requests",
		"region": "ap-southeast",
		"cost": 115.63
	},
	{
		"id": "LI-0028",
		"service": "Data transfer",
		"sku": "Internet egress",
		"region": "eu-central",
		"cost": 1076.01
	},
	{
		"id": "LI-0029",
		"service": "Data transfer",
		"sku": "Internet egress",
		"region": "us-east",
		"cost": 491.91
	},
	{
		"id": "LI-0030",
		"service": "Data transfer",
		"sku": "Internet egress",
		"region": "ap-southeast",
		"cost": 127.31
	},
	{
		"id": "LI-0031",
		"service": "Data transfer",
		"sku": "Inter-region",
		"region": "eu-central",
		"cost": 749.23
	},
	{
		"id": "LI-0032",
		"service": "Data transfer",
		"sku": "Inter-region",
		"region": "us-east",
		"cost": 433.69
	},
	{
		"id": "LI-0033",
		"service": "Data transfer",
		"sku": "Inter-region",
		"region": "ap-southeast",
		"cost": 111.19
	},
	{
		"id": "LI-0034",
		"service": "Data transfer",
		"sku": "Inter-zone",
		"region": "eu-central",
		"cost": 632.06
	},
	{
		"id": "LI-0035",
		"service": "Content delivery",
		"sku": "Requests",
		"region": "eu-central",
		"cost": 892.51
	},
	{
		"id": "LI-0036",
		"service": "Content delivery",
		"sku": "Requests",
		"region": "us-east",
		"cost": 543.6
	},
	{
		"id": "LI-0037",
		"service": "Content delivery",
		"sku": "Requests",
		"region": "ap-southeast",
		"cost": 110.41
	},
	{
		"id": "LI-0038",
		"service": "Content delivery",
		"sku": "Edge traffic",
		"region": "eu-central",
		"cost": 1167.78
	},
	{
		"id": "LI-0039",
		"service": "Content delivery",
		"sku": "Edge traffic",
		"region": "us-east",
		"cost": 554.53
	},
	{
		"id": "LI-0040",
		"service": "Load balancing",
		"sku": "Load balancer hours",
		"region": "eu-central",
		"cost": 844.18
	},
	{
		"id": "LI-0041",
		"service": "Load balancing",
		"sku": "Load balancer hours",
		"region": "us-east",
		"cost": 307.66
	},
	{
		"id": "LI-0042",
		"service": "Load balancing",
		"sku": "Load balancer hours",
		"region": "ap-southeast",
		"cost": 130.4
	},
	{
		"id": "LI-0043",
		"service": "Load balancing",
		"sku": "Processed traffic",
		"region": "eu-central",
		"cost": 448.59
	},
	{
		"id": "LI-0044",
		"service": "Load balancing",
		"sku": "Processed traffic",
		"region": "us-east",
		"cost": 314.72
	},
	{
		"id": "LI-0045",
		"service": "Load balancing",
		"sku": "Processed traffic",
		"region": "ap-southeast",
		"cost": 89.31
	},
	{
		"id": "LI-0046",
		"service": "Data warehouse",
		"sku": "Queries",
		"region": "eu-central",
		"cost": 761.95
	},
	{
		"id": "LI-0047",
		"service": "Data warehouse",
		"sku": "Queries",
		"region": "ap-southeast",
		"cost": 114.83
	},
	{
		"id": "LI-0048",
		"service": "Data warehouse",
		"sku": "Storage",
		"region": "eu-central",
		"cost": 541.02
	},
	{
		"id": "LI-0049",
		"service": "Data warehouse",
		"sku": "Storage",
		"region": "us-east",
		"cost": 296.96
	},
	{
		"id": "LI-0050",
		"service": "Logging",
		"sku": "Ingestion",
		"region": "eu-central",
		"cost": 364.52
	},
	{
		"id": "LI-0051",
		"service": "Logging",
		"sku": "Ingestion",
		"region": "us-east",
		"cost": 188.19
	},
	{
		"id": "LI-0052",
		"service": "Logging",
		"sku": "Ingestion",
		"region": "ap-southeast",
		"cost": 69.88
	},
	{
		"id": "LI-0053",
		"service": "Logging",
		"sku": "Retention",
		"region": "eu-central",
		"cost": 468.86
	},
	{
		"id": "LI-0054",
		"service": "Logging",
		"sku": "Retention",
		"region": "ap-southeast",
		"cost": 86.11
	},
	{
		"id": "LI-0055",
		"service": "Cache",
		"sku": "Node hours",
		"region": "eu-central",
		"cost": 512.67
	},
	{
		"id": "LI-0056",
		"service": "Cache",
		"sku": "Node hours",
		"region": "us-east",
		"cost": 309.05
	},
	{
		"id": "LI-0057",
		"service": "Monitoring",
		"sku": "Metrics",
		"region": "eu-central",
		"cost": 221.62
	},
	{
		"id": "LI-0058",
		"service": "Monitoring",
		"sku": "Metrics",
		"region": "us-east",
		"cost": 135.56
	},
	{
		"id": "LI-0059",
		"service": "Monitoring",
		"sku": "Metrics",
		"region": "ap-southeast",
		"cost": 44.34
	},
	{
		"id": "LI-0060",
		"service": "Monitoring",
		"sku": "Alerts",
		"region": "eu-central",
		"cost": 163.01
	},
	{
		"id": "LI-0061",
		"service": "Monitoring",
		"sku": "Alerts",
		"region": "us-east",
		"cost": 109.99
	},
	{
		"id": "LI-0062",
		"service": "Monitoring",
		"sku": "Alerts",
		"region": "ap-southeast",
		"cost": 28.18
	},
	{
		"id": "LI-0063",
		"service": "Monitoring",
		"sku": "Dashboards",
		"region": "eu-central",
		"cost": 175.25
	},
	{
		"id": "LI-0064",
		"service": "Monitoring",
		"sku": "Dashboards",
		"region": "us-east",
		"cost": 76.85
	},
	{
		"id": "LI-0065",
		"service": "NAT gateway",
		"sku": "Gateway hours",
		"region": "eu-central",
		"cost": 145.07
	},
	{
		"id": "LI-0066",
		"service": "NAT gateway",
		"sku": "Processed traffic",
		"region": "eu-central",
		"cost": 276.41
	},
	{
		"id": "LI-0067",
		"service": "NAT gateway",
		"sku": "Processed traffic",
		"region": "ap-southeast",
		"cost": 44.75
	},
	{
		"id": "LI-0068",
		"service": "Serverless functions",
		"sku": "Invocations",
		"region": "eu-central",
		"cost": 172.41
	},
	{
		"id": "LI-0069",
		"service": "Serverless functions",
		"sku": "Compute time",
		"region": "eu-central",
		"cost": 215.75
	},
	{
		"id": "LI-0070",
		"service": "Serverless functions",
		"sku": "Compute time",
		"region": "ap-southeast",
		"cost": 29.46
	},
	{
		"id": "LI-0071",
		"service": "Message queues",
		"sku": "Requests",
		"region": "eu-central",
		"cost": 183.71
	},
	{
		"id": "LI-0072",
		"service": "Search",
		"sku": "Instance hours",
		"region": "eu-central",
		"cost": 162.35
	},
	{
		"id": "LI-0073",
		"service": "Search",
		"sku": "Instance hours",
		"region": "ap-southeast",
		"cost": 16.01
	},
	{
		"id": "LI-0074",
		"service": "Search",
		"sku": "Storage",
		"region": "eu-central",
		"cost": 95.74
	},
	{
		"id": "LI-0075",
		"service": "Search",
		"sku": "Storage",
		"region": "us-east",
		"cost": 65.08
	},
	{
		"id": "LI-0076",
		"service": "Container registry",
		"sku": "Storage",
		"region": "eu-central",
		"cost": 85.73
	},
	{
		"id": "LI-0077",
		"service": "Container registry",
		"sku": "Storage",
		"region": "us-east",
		"cost": 29.97
	},
	{
		"id": "LI-0078",
		"service": "Container registry",
		"sku": "Storage",
		"region": "ap-southeast",
		"cost": 15.98
	},
	{
		"id": "LI-0079",
		"service": "Container registry",
		"sku": "Transfer",
		"region": "eu-central",
		"cost": 68.46
	},
	{
		"id": "LI-0080",
		"service": "Container registry",
		"sku": "Transfer",
		"region": "us-east",
		"cost": 30.31
	},
	{
		"id": "LI-0081",
		"service": "Machine learning",
		"sku": "Training hours",
		"region": "eu-central",
		"cost": 60.78
	},
	{
		"id": "LI-0082",
		"service": "Machine learning",
		"sku": "Training hours",
		"region": "us-east",
		"cost": 37.87
	},
	{
		"id": "LI-0083",
		"service": "Machine learning",
		"sku": "Training hours",
		"region": "ap-southeast",
		"cost": 8.7
	},
	{
		"id": "LI-0084",
		"service": "Machine learning",
		"sku": "Endpoints",
		"region": "eu-central",
		"cost": 58.29
	},
	{
		"id": "LI-0085",
		"service": "Machine learning",
		"sku": "Endpoints",
		"region": "us-east",
		"cost": 22.03
	},
	{
		"id": "LI-0086",
		"service": "Backup",
		"sku": "Snapshot storage",
		"region": "eu-central",
		"cost": 82.84
	},
	{
		"id": "LI-0087",
		"service": "Backup",
		"sku": "Snapshot storage",
		"region": "ap-southeast",
		"cost": 23.55
	},
	{
		"id": "LI-0088",
		"service": "Secrets manager",
		"sku": "Secrets",
		"region": "eu-central",
		"cost": 29.07
	},
	{
		"id": "LI-0089",
		"service": "Secrets manager",
		"sku": "Secrets",
		"region": "us-east",
		"cost": 16.29
	},
	{
		"id": "LI-0090",
		"service": "Secrets manager",
		"sku": "Secrets",
		"region": "ap-southeast",
		"cost": 8
	},
	{
		"id": "LI-0091",
		"service": "Secrets manager",
		"sku": "API calls",
		"region": "eu-central",
		"cost": 39.38
	},
	{
		"id": "LI-0092",
		"service": "Secrets manager",
		"sku": "API calls",
		"region": "ap-southeast",
		"cost": 3.78
	},
	{
		"id": "LI-0093",
		"service": "Email delivery",
		"sku": "Messages",
		"region": "eu-central",
		"cost": 38.34
	},
	{
		"id": "LI-0094",
		"service": "Email delivery",
		"sku": "Messages",
		"region": "ap-southeast",
		"cost": 9.96
	},
	{
		"id": "LI-0095",
		"service": "Key management",
		"sku": "Keys",
		"region": "eu-central",
		"cost": 25.12
	},
	{
		"id": "LI-0096",
		"service": "Key management",
		"sku": "Keys",
		"region": "us-east",
		"cost": 8
	},
	{
		"id": "LI-0097",
		"service": "Key management",
		"sku": "Keys",
		"region": "ap-southeast",
		"cost": 3.14
	},
	{
		"id": "LI-0098",
		"service": "Key management",
		"sku": "Requests",
		"region": "eu-central",
		"cost": 27.98
	},
	{
		"id": "LI-0099",
		"service": "Key management",
		"sku": "Requests",
		"region": "ap-southeast",
		"cost": 4.85
	},
	{
		"id": "LI-0100",
		"service": "DNS",
		"sku": "Hosted zones",
		"region": "eu-central",
		"cost": 12.24
	},
	{
		"id": "LI-0101",
		"service": "DNS",
		"sku": "Hosted zones",
		"region": "ap-southeast",
		"cost": 3.35
	},
	{
		"id": "LI-0102",
		"service": "DNS",
		"sku": "Queries",
		"region": "eu-central",
		"cost": 14.26
	},
	{
		"id": "LI-0103",
		"service": "DNS",
		"sku": "Queries",
		"region": "ap-southeast",
		"cost": 2.13
	},
	{
		"id": "LI-0104",
		"service": "VPN",
		"sku": "Connection hours",
		"region": "eu-central",
		"cost": 14.96
	},
	{
		"id": "LI-0105",
		"service": "VPN",
		"sku": "Connection hours",
		"region": "ap-southeast",
		"cost": 4.45
	},
	{
		"id": "LI-0106",
		"service": "Certificates",
		"sku": "Private certificates",
		"region": "eu-central",
		"cost": 6.82
	},
	{
		"id": "LI-0107",
		"service": "Certificates",
		"sku": "Private certificates",
		"region": "us-east",
		"cost": 4.81
	},
	{
		"id": "LI-0108",
		"service": "Certificates",
		"sku": "Private certificates",
		"region": "ap-southeast",
		"cost": 1.42
	}
]
```

## Lines over time

Daily visitors over months, a line per channel, where columns would be too thin to read.

```json #lines
[
	{
		"date": "2026-02-02",
		"channel": "Organic search",
		"visitors": 855,
		"signups": 22
	},
	{
		"date": "2026-02-02",
		"channel": "Paid ads",
		"visitors": 372,
		"signups": 7
	},
	{
		"date": "2026-02-02",
		"channel": "Social",
		"visitors": 227,
		"signups": 5
	},
	{
		"date": "2026-02-03",
		"channel": "Organic search",
		"visitors": 866,
		"signups": 21
	},
	{
		"date": "2026-02-03",
		"channel": "Paid ads",
		"visitors": 386,
		"signups": 10
	},
	{
		"date": "2026-02-03",
		"channel": "Social",
		"visitors": 256,
		"signups": 5
	},
	{
		"date": "2026-02-04",
		"channel": "Organic search",
		"visitors": 955,
		"signups": 18
	},
	{
		"date": "2026-02-04",
		"channel": "Paid ads",
		"visitors": 396,
		"signups": 11
	},
	{
		"date": "2026-02-04",
		"channel": "Social",
		"visitors": 247,
		"signups": 7
	},
	{
		"date": "2026-02-05",
		"channel": "Organic search",
		"visitors": 900,
		"signups": 21
	},
	{
		"date": "2026-02-05",
		"channel": "Paid ads",
		"visitors": 368,
		"signups": 8
	},
	{
		"date": "2026-02-05",
		"channel": "Social",
		"visitors": 239,
		"signups": 7
	},
	{
		"date": "2026-02-06",
		"channel": "Organic search",
		"visitors": 890,
		"signups": 23
	},
	{
		"date": "2026-02-06",
		"channel": "Paid ads",
		"visitors": 373,
		"signups": 11
	},
	{
		"date": "2026-02-06",
		"channel": "Social",
		"visitors": 252,
		"signups": 7
	},
	{
		"date": "2026-02-07",
		"channel": "Organic search",
		"visitors": 523,
		"signups": 14
	},
	{
		"date": "2026-02-07",
		"channel": "Paid ads",
		"visitors": 224,
		"signups": 6
	},
	{
		"date": "2026-02-07",
		"channel": "Social",
		"visitors": 166,
		"signups": 5
	},
	{
		"date": "2026-02-08",
		"channel": "Organic search",
		"visitors": 550,
		"signups": 14
	},
	{
		"date": "2026-02-08",
		"channel": "Paid ads",
		"visitors": 234,
		"signups": 7
	},
	{
		"date": "2026-02-08",
		"channel": "Social",
		"visitors": 155,
		"signups": 3
	},
	{
		"date": "2026-02-09",
		"channel": "Organic search",
		"visitors": 891,
		"signups": 20
	},
	{
		"date": "2026-02-09",
		"channel": "Paid ads",
		"visitors": 394,
		"signups": 8
	},
	{
		"date": "2026-02-09",
		"channel": "Social",
		"visitors": 275,
		"signups": 8
	},
	{
		"date": "2026-02-10",
		"channel": "Organic search",
		"visitors": 898,
		"signups": 23
	},
	{
		"date": "2026-02-10",
		"channel": "Paid ads",
		"visitors": 380,
		"signups": 11
	},
	{
		"date": "2026-02-10",
		"channel": "Social",
		"visitors": 276,
		"signups": 6
	},
	{
		"date": "2026-02-11",
		"channel": "Organic search",
		"visitors": 912,
		"signups": 25
	},
	{
		"date": "2026-02-11",
		"channel": "Paid ads",
		"visitors": 370,
		"signups": 8
	},
	{
		"date": "2026-02-11",
		"channel": "Social",
		"visitors": 255,
		"signups": 6
	},
	{
		"date": "2026-02-12",
		"channel": "Organic search",
		"visitors": 865,
		"signups": 21
	},
	{
		"date": "2026-02-12",
		"channel": "Paid ads",
		"visitors": 371,
		"signups": 8
	},
	{
		"date": "2026-02-12",
		"channel": "Social",
		"visitors": 264,
		"signups": 7
	},
	{
		"date": "2026-02-13",
		"channel": "Organic search",
		"visitors": 882,
		"signups": 19
	},
	{
		"date": "2026-02-13",
		"channel": "Paid ads",
		"visitors": 427,
		"signups": 13
	},
	{
		"date": "2026-02-13",
		"channel": "Social",
		"visitors": 280,
		"signups": 8
	},
	{
		"date": "2026-02-14",
		"channel": "Organic search",
		"visitors": 571,
		"signups": 17
	},
	{
		"date": "2026-02-14",
		"channel": "Paid ads",
		"visitors": 237,
		"signups": 7
	},
	{
		"date": "2026-02-14",
		"channel": "Social",
		"visitors": 155,
		"signups": 5
	},
	{
		"date": "2026-02-15",
		"channel": "Organic search",
		"visitors": 553,
		"signups": 14
	},
	{
		"date": "2026-02-15",
		"channel": "Paid ads",
		"visitors": 227,
		"signups": 5
	},
	{
		"date": "2026-02-15",
		"channel": "Social",
		"visitors": 153,
		"signups": 4
	},
	{
		"date": "2026-02-16",
		"channel": "Organic search",
		"visitors": 947,
		"signups": 22
	},
	{
		"date": "2026-02-16",
		"channel": "Paid ads",
		"visitors": 386,
		"signups": 11
	},
	{
		"date": "2026-02-16",
		"channel": "Social",
		"visitors": 277,
		"signups": 7
	},
	{
		"date": "2026-02-17",
		"channel": "Organic search",
		"visitors": 971,
		"signups": 24
	},
	{
		"date": "2026-02-17",
		"channel": "Paid ads",
		"visitors": 365,
		"signups": 7
	},
	{
		"date": "2026-02-17",
		"channel": "Social",
		"visitors": 262,
		"signups": 5
	},
	{
		"date": "2026-02-18",
		"channel": "Organic search",
		"visitors": 931,
		"signups": 26
	},
	{
		"date": "2026-02-18",
		"channel": "Paid ads",
		"visitors": 435,
		"signups": 11
	},
	{
		"date": "2026-02-18",
		"channel": "Social",
		"visitors": 269,
		"signups": 8
	},
	{
		"date": "2026-02-19",
		"channel": "Organic search",
		"visitors": 1024,
		"signups": 28
	},
	{
		"date": "2026-02-19",
		"channel": "Paid ads",
		"visitors": 429,
		"signups": 9
	},
	{
		"date": "2026-02-19",
		"channel": "Social",
		"visitors": 298,
		"signups": 6
	},
	{
		"date": "2026-02-20",
		"channel": "Organic search",
		"visitors": 931,
		"signups": 23
	},
	{
		"date": "2026-02-20",
		"channel": "Paid ads",
		"visitors": 436,
		"signups": 12
	},
	{
		"date": "2026-02-20",
		"channel": "Social",
		"visitors": 276,
		"signups": 6
	},
	{
		"date": "2026-02-21",
		"channel": "Organic search",
		"visitors": 659,
		"signups": 20
	},
	{
		"date": "2026-02-21",
		"channel": "Paid ads",
		"visitors": 257,
		"signups": 6
	},
	{
		"date": "2026-02-21",
		"channel": "Social",
		"visitors": 167,
		"signups": 5
	},
	{
		"date": "2026-02-22",
		"channel": "Organic search",
		"visitors": 630,
		"signups": 15
	},
	{
		"date": "2026-02-22",
		"channel": "Paid ads",
		"visitors": 232,
		"signups": 6
	},
	{
		"date": "2026-02-22",
		"channel": "Social",
		"visitors": 179,
		"signups": 4
	},
	{
		"date": "2026-02-23",
		"channel": "Organic search",
		"visitors": 982,
		"signups": 22
	},
	{
		"date": "2026-02-23",
		"channel": "Paid ads",
		"visitors": 366,
		"signups": 7
	},
	{
		"date": "2026-02-23",
		"channel": "Social",
		"visitors": 269,
		"signups": 7
	},
	{
		"date": "2026-02-24",
		"channel": "Organic search",
		"visitors": 1045,
		"signups": 31
	},
	{
		"date": "2026-02-24",
		"channel": "Paid ads",
		"visitors": 397,
		"signups": 9
	},
	{
		"date": "2026-02-24",
		"channel": "Social",
		"visitors": 290,
		"signups": 5
	},
	{
		"date": "2026-02-25",
		"channel": "Organic search",
		"visitors": 905,
		"signups": 21
	},
	{
		"date": "2026-02-25",
		"channel": "Paid ads",
		"visitors": 415,
		"signups": 11
	},
	{
		"date": "2026-02-25",
		"channel": "Social",
		"visitors": 259,
		"signups": 5
	},
	{
		"date": "2026-02-26",
		"channel": "Organic search",
		"visitors": 943,
		"signups": 24
	},
	{
		"date": "2026-02-26",
		"channel": "Paid ads",
		"visitors": 433,
		"signups": 11
	},
	{
		"date": "2026-02-26",
		"channel": "Social",
		"visitors": 260,
		"signups": 8
	},
	{
		"date": "2026-02-27",
		"channel": "Organic search",
		"visitors": 1072,
		"signups": 27
	},
	{
		"date": "2026-02-27",
		"channel": "Paid ads",
		"visitors": 402,
		"signups": 9
	},
	{
		"date": "2026-02-27",
		"channel": "Social",
		"visitors": 260,
		"signups": 6
	},
	{
		"date": "2026-02-28",
		"channel": "Organic search",
		"visitors": 665,
		"signups": 12
	},
	{
		"date": "2026-02-28",
		"channel": "Paid ads",
		"visitors": 237,
		"signups": 7
	},
	{
		"date": "2026-02-28",
		"channel": "Social",
		"visitors": 163,
		"signups": 4
	},
	{
		"date": "2026-03-01",
		"channel": "Organic search",
		"visitors": 619,
		"signups": 17
	},
	{
		"date": "2026-03-01",
		"channel": "Paid ads",
		"visitors": 268,
		"signups": 7
	},
	{
		"date": "2026-03-01",
		"channel": "Social",
		"visitors": 166,
		"signups": 4
	},
	{
		"date": "2026-03-02",
		"channel": "Organic search",
		"visitors": 1065,
		"signups": 26
	},
	{
		"date": "2026-03-02",
		"channel": "Paid ads",
		"visitors": 361,
		"signups": 8
	},
	{
		"date": "2026-03-02",
		"channel": "Social",
		"visitors": 313,
		"signups": 7
	},
	{
		"date": "2026-03-03",
		"channel": "Organic search",
		"visitors": 949,
		"signups": 22
	},
	{
		"date": "2026-03-03",
		"channel": "Paid ads",
		"visitors": 425,
		"signups": 8
	},
	{
		"date": "2026-03-03",
		"channel": "Social",
		"visitors": 320,
		"signups": 9
	},
	{
		"date": "2026-03-04",
		"channel": "Organic search",
		"visitors": 968,
		"signups": 29
	},
	{
		"date": "2026-03-04",
		"channel": "Paid ads",
		"visitors": 407,
		"signups": 8
	},
	{
		"date": "2026-03-04",
		"channel": "Social",
		"visitors": 304,
		"signups": 6
	},
	{
		"date": "2026-03-05",
		"channel": "Organic search",
		"visitors": 998,
		"signups": 20
	},
	{
		"date": "2026-03-05",
		"channel": "Paid ads",
		"visitors": 368,
		"signups": 8
	},
	{
		"date": "2026-03-05",
		"channel": "Social",
		"visitors": 322,
		"signups": 7
	},
	{
		"date": "2026-03-06",
		"channel": "Organic search",
		"visitors": 1009,
		"signups": 23
	},
	{
		"date": "2026-03-06",
		"channel": "Paid ads",
		"visitors": 413,
		"signups": 11
	},
	{
		"date": "2026-03-06",
		"channel": "Social",
		"visitors": 311,
		"signups": 8
	},
	{
		"date": "2026-03-07",
		"channel": "Organic search",
		"visitors": 606,
		"signups": 16
	},
	{
		"date": "2026-03-07",
		"channel": "Paid ads",
		"visitors": 257,
		"signups": 6
	},
	{
		"date": "2026-03-07",
		"channel": "Social",
		"visitors": 187,
		"signups": 3
	},
	{
		"date": "2026-03-08",
		"channel": "Organic search",
		"visitors": 685,
		"signups": 15
	},
	{
		"date": "2026-03-08",
		"channel": "Paid ads",
		"visitors": 259,
		"signups": 7
	},
	{
		"date": "2026-03-08",
		"channel": "Social",
		"visitors": 189,
		"signups": 6
	},
	{
		"date": "2026-03-09",
		"channel": "Organic search",
		"visitors": 1138,
		"signups": 33
	},
	{
		"date": "2026-03-09",
		"channel": "Paid ads",
		"visitors": 362,
		"signups": 8
	},
	{
		"date": "2026-03-09",
		"channel": "Social",
		"visitors": 296,
		"signups": 7
	},
	{
		"date": "2026-03-10",
		"channel": "Organic search",
		"visitors": 1130,
		"signups": 30
	},
	{
		"date": "2026-03-10",
		"channel": "Paid ads",
		"visitors": 437,
		"signups": 9
	},
	{
		"date": "2026-03-10",
		"channel": "Social",
		"visitors": 306,
		"signups": 9
	},
	{
		"date": "2026-03-11",
		"channel": "Organic search",
		"visitors": 1043,
		"signups": 24
	},
	{
		"date": "2026-03-11",
		"channel": "Paid ads",
		"visitors": 373,
		"signups": 9
	},
	{
		"date": "2026-03-11",
		"channel": "Social",
		"visitors": 280,
		"signups": 8
	},
	{
		"date": "2026-03-12",
		"channel": "Organic search",
		"visitors": 1005,
		"signups": 24
	},
	{
		"date": "2026-03-12",
		"channel": "Paid ads",
		"visitors": 407,
		"signups": 9
	},
	{
		"date": "2026-03-12",
		"channel": "Social",
		"visitors": 287,
		"signups": 7
	},
	{
		"date": "2026-03-13",
		"channel": "Organic search",
		"visitors": 1128,
		"signups": 31
	},
	{
		"date": "2026-03-13",
		"channel": "Paid ads",
		"visitors": 380,
		"signups": 9
	},
	{
		"date": "2026-03-13",
		"channel": "Social",
		"visitors": 325,
		"signups": 6
	},
	{
		"date": "2026-03-14",
		"channel": "Organic search",
		"visitors": 673,
		"signups": 13
	},
	{
		"date": "2026-03-14",
		"channel": "Paid ads",
		"visitors": 267,
		"signups": 5
	},
	{
		"date": "2026-03-14",
		"channel": "Social",
		"visitors": 182,
		"signups": 5
	},
	{
		"date": "2026-03-15",
		"channel": "Organic search",
		"visitors": 641,
		"signups": 17
	},
	{
		"date": "2026-03-15",
		"channel": "Paid ads",
		"visitors": 248,
		"signups": 5
	},
	{
		"date": "2026-03-15",
		"channel": "Social",
		"visitors": 211,
		"signups": 5
	},
	{
		"date": "2026-03-16",
		"channel": "Organic search",
		"visitors": 1138,
		"signups": 28
	},
	{
		"date": "2026-03-16",
		"channel": "Paid ads",
		"visitors": 407,
		"signups": 7
	},
	{
		"date": "2026-03-16",
		"channel": "Social",
		"visitors": 289,
		"signups": 6
	},
	{
		"date": "2026-03-17",
		"channel": "Organic search",
		"visitors": 1135,
		"signups": 24
	},
	{
		"date": "2026-03-17",
		"channel": "Paid ads",
		"visitors": 417,
		"signups": 11
	},
	{
		"date": "2026-03-17",
		"channel": "Social",
		"visitors": 288,
		"signups": 7
	},
	{
		"date": "2026-03-18",
		"channel": "Organic search",
		"visitors": 1037,
		"signups": 19
	},
	{
		"date": "2026-03-18",
		"channel": "Paid ads",
		"visitors": 406,
		"signups": 10
	},
	{
		"date": "2026-03-18",
		"channel": "Social",
		"visitors": 304,
		"signups": 8
	},
	{
		"date": "2026-03-19",
		"channel": "Organic search",
		"visitors": 1000,
		"signups": 29
	},
	{
		"date": "2026-03-19",
		"channel": "Paid ads",
		"visitors": 438,
		"signups": 9
	},
	{
		"date": "2026-03-19",
		"channel": "Social",
		"visitors": 319,
		"signups": 8
	},
	{
		"date": "2026-03-20",
		"channel": "Organic search",
		"visitors": 1147,
		"signups": 34
	},
	{
		"date": "2026-03-20",
		"channel": "Paid ads",
		"visitors": 421,
		"signups": 10
	},
	{
		"date": "2026-03-20",
		"channel": "Social",
		"visitors": 344,
		"signups": 7
	},
	{
		"date": "2026-03-21",
		"channel": "Organic search",
		"visitors": 614,
		"signups": 16
	},
	{
		"date": "2026-03-21",
		"channel": "Paid ads",
		"visitors": 234,
		"signups": 6
	},
	{
		"date": "2026-03-21",
		"channel": "Social",
		"visitors": 205,
		"signups": 5
	},
	{
		"date": "2026-03-22",
		"channel": "Organic search",
		"visitors": 736,
		"signups": 16
	},
	{
		"date": "2026-03-22",
		"channel": "Paid ads",
		"visitors": 267,
		"signups": 5
	},
	{
		"date": "2026-03-22",
		"channel": "Social",
		"visitors": 188,
		"signups": 5
	},
	{
		"date": "2026-03-23",
		"channel": "Organic search",
		"visitors": 1176,
		"signups": 22
	},
	{
		"date": "2026-03-23",
		"channel": "Paid ads",
		"visitors": 403,
		"signups": 8
	},
	{
		"date": "2026-03-23",
		"channel": "Social",
		"visitors": 347,
		"signups": 7
	},
	{
		"date": "2026-03-24",
		"channel": "Organic search",
		"visitors": 1172,
		"signups": 24
	},
	{
		"date": "2026-03-24",
		"channel": "Paid ads",
		"visitors": 384,
		"signups": 10
	},
	{
		"date": "2026-03-24",
		"channel": "Social",
		"visitors": 322,
		"signups": 9
	},
	{
		"date": "2026-03-25",
		"channel": "Organic search",
		"visitors": 1139,
		"signups": 34
	},
	{
		"date": "2026-03-25",
		"channel": "Paid ads",
		"visitors": 414,
		"signups": 8
	},
	{
		"date": "2026-03-25",
		"channel": "Social",
		"visitors": 301,
		"signups": 7
	},
	{
		"date": "2026-03-26",
		"channel": "Organic search",
		"visitors": 1207,
		"signups": 26
	},
	{
		"date": "2026-03-26",
		"channel": "Paid ads",
		"visitors": 383,
		"signups": 8
	},
	{
		"date": "2026-03-26",
		"channel": "Social",
		"visitors": 330,
		"signups": 8
	},
	{
		"date": "2026-03-27",
		"channel": "Organic search",
		"visitors": 1182,
		"signups": 35
	},
	{
		"date": "2026-03-27",
		"channel": "Paid ads",
		"visitors": 367,
		"signups": 10
	},
	{
		"date": "2026-03-27",
		"channel": "Social",
		"visitors": 320,
		"signups": 6
	},
	{
		"date": "2026-03-28",
		"channel": "Organic search",
		"visitors": 636,
		"signups": 17
	},
	{
		"date": "2026-03-28",
		"channel": "Paid ads",
		"visitors": 237,
		"signups": 7
	},
	{
		"date": "2026-03-28",
		"channel": "Social",
		"visitors": 208,
		"signups": 5
	},
	{
		"date": "2026-03-29",
		"channel": "Organic search",
		"visitors": 662,
		"signups": 16
	},
	{
		"date": "2026-03-29",
		"channel": "Paid ads",
		"visitors": 230,
		"signups": 6
	},
	{
		"date": "2026-03-29",
		"channel": "Social",
		"visitors": 205,
		"signups": 6
	},
	{
		"date": "2026-03-30",
		"channel": "Organic search",
		"visitors": 1168,
		"signups": 27
	},
	{
		"date": "2026-03-30",
		"channel": "Paid ads",
		"visitors": 364,
		"signups": 9
	},
	{
		"date": "2026-03-30",
		"channel": "Social",
		"visitors": 366,
		"signups": 7
	},
	{
		"date": "2026-03-31",
		"channel": "Organic search",
		"visitors": 1031,
		"signups": 27
	},
	{
		"date": "2026-03-31",
		"channel": "Paid ads",
		"visitors": 425,
		"signups": 12
	},
	{
		"date": "2026-03-31",
		"channel": "Social",
		"visitors": 316,
		"signups": 9
	},
	{
		"date": "2026-04-01",
		"channel": "Organic search",
		"visitors": 1060,
		"signups": 29
	},
	{
		"date": "2026-04-01",
		"channel": "Paid ads",
		"visitors": 427,
		"signups": 8
	},
	{
		"date": "2026-04-01",
		"channel": "Social",
		"visitors": 362,
		"signups": 8
	},
	{
		"date": "2026-04-02",
		"channel": "Organic search",
		"visitors": 1066,
		"signups": 24
	},
	{
		"date": "2026-04-02",
		"channel": "Paid ads",
		"visitors": 416,
		"signups": 12
	},
	{
		"date": "2026-04-02",
		"channel": "Social",
		"visitors": 363,
		"signups": 10
	},
	{
		"date": "2026-04-03",
		"channel": "Organic search",
		"visitors": 1135,
		"signups": 25
	},
	{
		"date": "2026-04-03",
		"channel": "Paid ads",
		"visitors": 1104,
		"signups": 25
	},
	{
		"date": "2026-04-03",
		"channel": "Social",
		"visitors": 320,
		"signups": 10
	},
	{
		"date": "2026-04-04",
		"channel": "Organic search",
		"visitors": 719,
		"signups": 15
	},
	{
		"date": "2026-04-04",
		"channel": "Paid ads",
		"visitors": 601,
		"signups": 16
	},
	{
		"date": "2026-04-04",
		"channel": "Social",
		"visitors": 208,
		"signups": 6
	},
	{
		"date": "2026-04-05",
		"channel": "Organic search",
		"visitors": 759,
		"signups": 19
	},
	{
		"date": "2026-04-05",
		"channel": "Paid ads",
		"visitors": 651,
		"signups": 17
	},
	{
		"date": "2026-04-05",
		"channel": "Social",
		"visitors": 233,
		"signups": 6
	},
	{
		"date": "2026-04-06",
		"channel": "Organic search",
		"visitors": 1229,
		"signups": 35
	},
	{
		"date": "2026-04-06",
		"channel": "Paid ads",
		"visitors": 965,
		"signups": 27
	},
	{
		"date": "2026-04-06",
		"channel": "Social",
		"visitors": 327,
		"signups": 9
	},
	{
		"date": "2026-04-07",
		"channel": "Organic search",
		"visitors": 1140,
		"signups": 31
	},
	{
		"date": "2026-04-07",
		"channel": "Paid ads",
		"visitors": 1000,
		"signups": 20
	},
	{
		"date": "2026-04-07",
		"channel": "Social",
		"visitors": 343,
		"signups": 10
	},
	{
		"date": "2026-04-08",
		"channel": "Organic search",
		"visitors": 1128,
		"signups": 28
	},
	{
		"date": "2026-04-08",
		"channel": "Paid ads",
		"visitors": 1080,
		"signups": 26
	},
	{
		"date": "2026-04-08",
		"channel": "Social",
		"visitors": 380,
		"signups": 9
	},
	{
		"date": "2026-04-09",
		"channel": "Organic search",
		"visitors": 1175,
		"signups": 24
	},
	{
		"date": "2026-04-09",
		"channel": "Paid ads",
		"visitors": 974,
		"signups": 24
	},
	{
		"date": "2026-04-09",
		"channel": "Social",
		"visitors": 325,
		"signups": 9
	},
	{
		"date": "2026-04-10",
		"channel": "Organic search",
		"visitors": 1133,
		"signups": 26
	},
	{
		"date": "2026-04-10",
		"channel": "Paid ads",
		"visitors": 1036,
		"signups": 26
	},
	{
		"date": "2026-04-10",
		"channel": "Social",
		"visitors": 361,
		"signups": 11
	},
	{
		"date": "2026-04-11",
		"channel": "Organic search",
		"visitors": 692,
		"signups": 20
	},
	{
		"date": "2026-04-11",
		"channel": "Paid ads",
		"visitors": 659,
		"signups": 17
	},
	{
		"date": "2026-04-11",
		"channel": "Social",
		"visitors": 239,
		"signups": 4
	},
	{
		"date": "2026-04-12",
		"channel": "Organic search",
		"visitors": 692,
		"signups": 15
	},
	{
		"date": "2026-04-12",
		"channel": "Paid ads",
		"visitors": 673,
		"signups": 17
	},
	{
		"date": "2026-04-12",
		"channel": "Social",
		"visitors": 223,
		"signups": 5
	},
	{
		"date": "2026-04-13",
		"channel": "Organic search",
		"visitors": 1278,
		"signups": 33
	},
	{
		"date": "2026-04-13",
		"channel": "Paid ads",
		"visitors": 1086,
		"signups": 21
	},
	{
		"date": "2026-04-13",
		"channel": "Social",
		"visitors": 385,
		"signups": 9
	},
	{
		"date": "2026-04-14",
		"channel": "Organic search",
		"visitors": 1225,
		"signups": 35
	},
	{
		"date": "2026-04-14",
		"channel": "Paid ads",
		"visitors": 989,
		"signups": 24
	},
	{
		"date": "2026-04-14",
		"channel": "Social",
		"visitors": 366,
		"signups": 7
	},
	{
		"date": "2026-04-15",
		"channel": "Organic search",
		"visitors": 1256,
		"signups": 37
	},
	{
		"date": "2026-04-15",
		"channel": "Paid ads",
		"visitors": 1041,
		"signups": 30
	},
	{
		"date": "2026-04-15",
		"channel": "Social",
		"visitors": 338,
		"signups": 7
	},
	{
		"date": "2026-04-16",
		"channel": "Organic search",
		"visitors": 1230,
		"signups": 35
	},
	{
		"date": "2026-04-16",
		"channel": "Paid ads",
		"visitors": 1105,
		"signups": 32
	},
	{
		"date": "2026-04-16",
		"channel": "Social",
		"visitors": 355,
		"signups": 7
	},
	{
		"date": "2026-04-17",
		"channel": "Organic search",
		"visitors": 1273,
		"signups": 24
	},
	{
		"date": "2026-04-17",
		"channel": "Paid ads",
		"visitors": 420,
		"signups": 8
	},
	{
		"date": "2026-04-17",
		"channel": "Social",
		"visitors": 364,
		"signups": 7
	},
	{
		"date": "2026-04-18",
		"channel": "Organic search",
		"visitors": 796,
		"signups": 19
	},
	{
		"date": "2026-04-18",
		"channel": "Paid ads",
		"visitors": 255,
		"signups": 7
	},
	{
		"date": "2026-04-18",
		"channel": "Social",
		"visitors": 207,
		"signups": 6
	},
	{
		"date": "2026-04-19",
		"channel": "Organic search",
		"visitors": 709,
		"signups": 13
	},
	{
		"date": "2026-04-19",
		"channel": "Paid ads",
		"visitors": 238,
		"signups": 5
	},
	{
		"date": "2026-04-19",
		"channel": "Social",
		"visitors": 204,
		"signups": 5
	},
	{
		"date": "2026-04-20",
		"channel": "Organic search",
		"visitors": 1315,
		"signups": 30
	},
	{
		"date": "2026-04-20",
		"channel": "Paid ads",
		"visitors": 362,
		"signups": 10
	},
	{
		"date": "2026-04-20",
		"channel": "Social",
		"visitors": 359,
		"signups": 10
	},
	{
		"date": "2026-04-21",
		"channel": "Organic search",
		"visitors": 1201,
		"signups": 23
	},
	{
		"date": "2026-04-21",
		"channel": "Paid ads",
		"visitors": 367,
		"signups": 8
	},
	{
		"date": "2026-04-21",
		"channel": "Social",
		"visitors": 338,
		"signups": 6
	},
	{
		"date": "2026-04-22",
		"channel": "Organic search",
		"visitors": 1255,
		"signups": 36
	},
	{
		"date": "2026-04-22",
		"channel": "Paid ads",
		"visitors": 392,
		"signups": 8
	},
	{
		"date": "2026-04-22",
		"channel": "Social",
		"visitors": 359,
		"signups": 9
	},
	{
		"date": "2026-04-23",
		"channel": "Organic search",
		"visitors": 1219,
		"signups": 35
	},
	{
		"date": "2026-04-23",
		"channel": "Paid ads",
		"visitors": 430,
		"signups": 12
	},
	{
		"date": "2026-04-23",
		"channel": "Social",
		"visitors": 357,
		"signups": 9
	},
	{
		"date": "2026-04-24",
		"channel": "Organic search",
		"visitors": 1310,
		"signups": 37
	},
	{
		"date": "2026-04-24",
		"channel": "Paid ads",
		"visitors": 364,
		"signups": 7
	},
	{
		"date": "2026-04-24",
		"channel": "Social",
		"visitors": 385,
		"signups": 7
	},
	{
		"date": "2026-04-25",
		"channel": "Organic search",
		"visitors": 698,
		"signups": 19
	},
	{
		"date": "2026-04-25",
		"channel": "Paid ads",
		"visitors": 264,
		"signups": 6
	},
	{
		"date": "2026-04-25",
		"channel": "Social",
		"visitors": 239,
		"signups": 5
	},
	{
		"date": "2026-04-26",
		"channel": "Organic search",
		"visitors": 779,
		"signups": 16
	},
	{
		"date": "2026-04-26",
		"channel": "Paid ads",
		"visitors": 254,
		"signups": 6
	},
	{
		"date": "2026-04-26",
		"channel": "Social",
		"visitors": 239,
		"signups": 5
	},
	{
		"date": "2026-04-27",
		"channel": "Organic search",
		"visitors": 1341,
		"signups": 32
	},
	{
		"date": "2026-04-27",
		"channel": "Paid ads",
		"visitors": 369,
		"signups": 8
	},
	{
		"date": "2026-04-27",
		"channel": "Social",
		"visitors": 339,
		"signups": 8
	},
	{
		"date": "2026-04-28",
		"channel": "Organic search",
		"visitors": 1227,
		"signups": 25
	},
	{
		"date": "2026-04-28",
		"channel": "Paid ads",
		"visitors": 363,
		"signups": 7
	},
	{
		"date": "2026-04-28",
		"channel": "Social",
		"visitors": 372,
		"signups": 9
	},
	{
		"date": "2026-04-29",
		"channel": "Organic search",
		"visitors": 1299,
		"signups": 31
	},
	{
		"date": "2026-04-29",
		"channel": "Paid ads",
		"visitors": 403,
		"signups": 11
	},
	{
		"date": "2026-04-29",
		"channel": "Social",
		"visitors": 343,
		"signups": 7
	},
	{
		"date": "2026-04-30",
		"channel": "Organic search",
		"visitors": 1149,
		"signups": 23
	},
	{
		"date": "2026-04-30",
		"channel": "Paid ads",
		"visitors": 384,
		"signups": 11
	},
	{
		"date": "2026-04-30",
		"channel": "Social",
		"visitors": 394,
		"signups": 8
	},
	{
		"date": "2026-05-01",
		"channel": "Organic search",
		"visitors": 1198,
		"signups": 24
	},
	{
		"date": "2026-05-01",
		"channel": "Paid ads",
		"visitors": 401,
		"signups": 10
	},
	{
		"date": "2026-05-01",
		"channel": "Social",
		"visitors": 366,
		"signups": 7
	},
	{
		"date": "2026-05-02",
		"channel": "Organic search",
		"visitors": 737,
		"signups": 18
	},
	{
		"date": "2026-05-02",
		"channel": "Paid ads",
		"visitors": 244,
		"signups": 7
	},
	{
		"date": "2026-05-02",
		"channel": "Social",
		"visitors": 216,
		"signups": 6
	},
	{
		"date": "2026-05-03",
		"channel": "Organic search",
		"visitors": 784,
		"signups": 21
	},
	{
		"date": "2026-05-03",
		"channel": "Paid ads",
		"visitors": 272,
		"signups": 8
	},
	{
		"date": "2026-05-03",
		"channel": "Social",
		"visitors": 236,
		"signups": 7
	},
	{
		"date": "2026-05-04",
		"channel": "Organic search",
		"visitors": 1178,
		"signups": 33
	},
	{
		"date": "2026-05-04",
		"channel": "Paid ads",
		"visitors": 412,
		"signups": 11
	},
	{
		"date": "2026-05-04",
		"channel": "Social",
		"visitors": 418,
		"signups": 12
	},
	{
		"date": "2026-05-05",
		"channel": "Organic search",
		"visitors": 1203,
		"signups": 27
	},
	{
		"date": "2026-05-05",
		"channel": "Paid ads",
		"visitors": 385,
		"signups": 10
	},
	{
		"date": "2026-05-05",
		"channel": "Social",
		"visitors": 354,
		"signups": 7
	},
	{
		"date": "2026-05-06",
		"channel": "Organic search",
		"visitors": 1314,
		"signups": 30
	},
	{
		"date": "2026-05-06",
		"channel": "Paid ads",
		"visitors": 387,
		"signups": 8
	},
	{
		"date": "2026-05-06",
		"channel": "Social",
		"visitors": 396,
		"signups": 11
	},
	{
		"date": "2026-05-07",
		"channel": "Organic search",
		"visitors": 1163,
		"signups": 21
	},
	{
		"date": "2026-05-07",
		"channel": "Paid ads",
		"visitors": 438,
		"signups": 9
	},
	{
		"date": "2026-05-07",
		"channel": "Social",
		"visitors": 355,
		"signups": 8
	},
	{
		"date": "2026-05-08",
		"channel": "Organic search",
		"visitors": 1195,
		"signups": 31
	},
	{
		"date": "2026-05-08",
		"channel": "Paid ads",
		"visitors": 390,
		"signups": 7
	},
	{
		"date": "2026-05-08",
		"channel": "Social",
		"visitors": 409,
		"signups": 9
	},
	{
		"date": "2026-05-09",
		"channel": "Organic search",
		"visitors": 846,
		"signups": 24
	},
	{
		"date": "2026-05-09",
		"channel": "Paid ads",
		"visitors": 260,
		"signups": 7
	},
	{
		"date": "2026-05-09",
		"channel": "Social",
		"visitors": 221,
		"signups": 4
	},
	{
		"date": "2026-05-10",
		"channel": "Organic search",
		"visitors": 867,
		"signups": 18
	},
	{
		"date": "2026-05-10",
		"channel": "Paid ads",
		"visitors": 226,
		"signups": 6
	},
	{
		"date": "2026-05-10",
		"channel": "Social",
		"visitors": 245,
		"signups": 6
	},
	{
		"date": "2026-05-11",
		"channel": "Organic search",
		"visitors": 1258,
		"signups": 28
	},
	{
		"date": "2026-05-11",
		"channel": "Paid ads",
		"visitors": 407,
		"signups": 10
	},
	{
		"date": "2026-05-11",
		"channel": "Social",
		"visitors": 365,
		"signups": 11
	},
	{
		"date": "2026-05-12",
		"channel": "Organic search",
		"visitors": 1207,
		"signups": 23
	},
	{
		"date": "2026-05-12",
		"channel": "Paid ads",
		"visitors": 410,
		"signups": 9
	},
	{
		"date": "2026-05-12",
		"channel": "Social",
		"visitors": 372,
		"signups": 11
	},
	{
		"date": "2026-05-13",
		"channel": "Organic search",
		"visitors": 1318,
		"signups": 35
	},
	{
		"date": "2026-05-13",
		"channel": "Paid ads",
		"visitors": 413,
		"signups": 11
	},
	{
		"date": "2026-05-13",
		"channel": "Social",
		"visitors": 410,
		"signups": 11
	},
	{
		"date": "2026-05-14",
		"channel": "Organic search",
		"visitors": 1190,
		"signups": 31
	},
	{
		"date": "2026-05-14",
		"channel": "Paid ads",
		"visitors": 366,
		"signups": 10
	},
	{
		"date": "2026-05-14",
		"channel": "Social",
		"visitors": 421,
		"signups": 8
	},
	{
		"date": "2026-05-15",
		"channel": "Organic search",
		"visitors": 1395,
		"signups": 36
	},
	{
		"date": "2026-05-15",
		"channel": "Paid ads",
		"visitors": 422,
		"signups": 10
	},
	{
		"date": "2026-05-15",
		"channel": "Social",
		"visitors": 377,
		"signups": 11
	},
	{
		"date": "2026-05-16",
		"channel": "Organic search",
		"visitors": 781,
		"signups": 21
	},
	{
		"date": "2026-05-16",
		"channel": "Paid ads",
		"visitors": 262,
		"signups": 8
	},
	{
		"date": "2026-05-16",
		"channel": "Social",
		"visitors": 275,
		"signups": 8
	},
	{
		"date": "2026-05-17",
		"channel": "Organic search",
		"visitors": 840,
		"signups": 19
	},
	{
		"date": "2026-05-17",
		"channel": "Paid ads",
		"visitors": 252,
		"signups": 7
	},
	{
		"date": "2026-05-17",
		"channel": "Social",
		"visitors": 266,
		"signups": 5
	},
	{
		"date": "2026-05-18",
		"channel": "Organic search",
		"visitors": 1282,
		"signups": 34
	},
	{
		"date": "2026-05-18",
		"channel": "Paid ads",
		"visitors": 370,
		"signups": 9
	},
	{
		"date": "2026-05-18",
		"channel": "Social",
		"visitors": 379,
		"signups": 10
	},
	{
		"date": "2026-05-19",
		"channel": "Organic search",
		"visitors": 1419,
		"signups": 36
	},
	{
		"date": "2026-05-19",
		"channel": "Paid ads",
		"visitors": 373,
		"signups": 7
	},
	{
		"date": "2026-05-19",
		"channel": "Social",
		"visitors": 449,
		"signups": 12
	},
	{
		"date": "2026-05-20",
		"channel": "Organic search",
		"visitors": 1390,
		"signups": 40
	},
	{
		"date": "2026-05-20",
		"channel": "Paid ads",
		"visitors": 371,
		"signups": 11
	},
	{
		"date": "2026-05-20",
		"channel": "Social",
		"visitors": 437,
		"signups": 12
	},
	{
		"date": "2026-05-21",
		"channel": "Organic search",
		"visitors": 1365,
		"signups": 37
	},
	{
		"date": "2026-05-21",
		"channel": "Paid ads",
		"visitors": 426,
		"signups": 12
	},
	{
		"date": "2026-05-21",
		"channel": "Social",
		"visitors": 410,
		"signups": 11
	},
	{
		"date": "2026-05-22",
		"channel": "Organic search",
		"visitors": 1230,
		"signups": 35
	},
	{
		"date": "2026-05-22",
		"channel": "Paid ads",
		"visitors": 433,
		"signups": 10
	},
	{
		"date": "2026-05-22",
		"channel": "Social",
		"visitors": 381,
		"signups": 9
	},
	{
		"date": "2026-05-23",
		"channel": "Organic search",
		"visitors": 810,
		"signups": 17
	},
	{
		"date": "2026-05-23",
		"channel": "Paid ads",
		"visitors": 235,
		"signups": 6
	},
	{
		"date": "2026-05-23",
		"channel": "Social",
		"visitors": 239,
		"signups": 6
	},
	{
		"date": "2026-05-24",
		"channel": "Organic search",
		"visitors": 866,
		"signups": 22
	},
	{
		"date": "2026-05-24",
		"channel": "Paid ads",
		"visitors": 236,
		"signups": 4
	},
	{
		"date": "2026-05-24",
		"channel": "Social",
		"visitors": 277,
		"signups": 8
	},
	{
		"date": "2026-05-25",
		"channel": "Organic search",
		"visitors": 1253,
		"signups": 36
	},
	{
		"date": "2026-05-25",
		"channel": "Paid ads",
		"visitors": 377,
		"signups": 11
	},
	{
		"date": "2026-05-25",
		"channel": "Social",
		"visitors": 384,
		"signups": 10
	},
	{
		"date": "2026-05-26",
		"channel": "Organic search",
		"visitors": 1388,
		"signups": 29
	},
	{
		"date": "2026-05-26",
		"channel": "Paid ads",
		"visitors": 421,
		"signups": 10
	},
	{
		"date": "2026-05-26",
		"channel": "Social",
		"visitors": 430,
		"signups": 11
	},
	{
		"date": "2026-05-27",
		"channel": "Organic search",
		"visitors": 1260,
		"signups": 37
	},
	{
		"date": "2026-05-27",
		"channel": "Paid ads",
		"visitors": 429,
		"signups": 9
	},
	{
		"date": "2026-05-27",
		"channel": "Social",
		"visitors": 434,
		"signups": 12
	},
	{
		"date": "2026-05-28",
		"channel": "Organic search",
		"visitors": 1491,
		"signups": 30
	},
	{
		"date": "2026-05-28",
		"channel": "Paid ads",
		"visitors": 386,
		"signups": 11
	},
	{
		"date": "2026-05-28",
		"channel": "Social",
		"visitors": 445,
		"signups": 12
	},
	{
		"date": "2026-05-29",
		"channel": "Organic search",
		"visitors": 1340,
		"signups": 36
	},
	{
		"date": "2026-05-29",
		"channel": "Paid ads",
		"visitors": 427,
		"signups": 8
	},
	{
		"date": "2026-05-29",
		"channel": "Social",
		"visitors": 434,
		"signups": 12
	},
	{
		"date": "2026-05-30",
		"channel": "Organic search",
		"visitors": 879,
		"signups": 18
	},
	{
		"date": "2026-05-30",
		"channel": "Paid ads",
		"visitors": 271,
		"signups": 8
	},
	{
		"date": "2026-05-30",
		"channel": "Social",
		"visitors": 270,
		"signups": 6
	},
	{
		"date": "2026-05-31",
		"channel": "Organic search",
		"visitors": 919,
		"signups": 26
	},
	{
		"date": "2026-05-31",
		"channel": "Paid ads",
		"visitors": 272,
		"signups": 5
	},
	{
		"date": "2026-05-31",
		"channel": "Social",
		"visitors": 252,
		"signups": 5
	}
]
```

## How values spread

Delivery times per carrier: a box for the middle half, a line at the median, whiskers to the rest, the outliers as dots. Ranked by median, the fastest first.

```json #spread
[
	{
		"id": "PCL-70000",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-16T11:00:00.000Z",
		"weightKg": 0.7,
		"hours": 17.4
	},
	{
		"id": "PCL-70001",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-29T17:00:00.000Z",
		"weightKg": 0.6,
		"hours": 66.1
	},
	{
		"id": "PCL-70002",
		"carrier": "Budget Freight",
		"shippedAt": "2026-05-23T15:00:00.000Z",
		"weightKg": 0.6,
		"hours": 15.9
	},
	{
		"id": "PCL-70003",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-30T09:00:00.000Z",
		"weightKg": 2,
		"hours": 68.6
	},
	{
		"id": "PCL-70004",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-26T04:00:00.000Z",
		"weightKg": 6,
		"hours": 91.7
	},
	{
		"id": "PCL-70005",
		"carrier": "Parcel One",
		"shippedAt": "2026-07-01T17:00:00.000Z",
		"weightKg": 0.4,
		"hours": 19.7
	},
	{
		"id": "PCL-70006",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-22T20:00:00.000Z",
		"weightKg": 6.4,
		"hours": 26.5
	},
	{
		"id": "PCL-70007",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-19T14:00:00.000Z",
		"weightKg": 2,
		"hours": 14.6
	},
	{
		"id": "PCL-70008",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-25T03:00:00.000Z",
		"weightKg": 19.3,
		"hours": 40
	},
	{
		"id": "PCL-70009",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-08T10:00:00.000Z",
		"weightKg": 6.7,
		"hours": 17.7
	},
	{
		"id": "PCL-70010",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-30T17:00:00.000Z",
		"weightKg": 7.1,
		"hours": 21.5
	},
	{
		"id": "PCL-70011",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-20T17:00:00.000Z",
		"weightKg": 9,
		"hours": 49
	},
	{
		"id": "PCL-70012",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-01T11:00:00.000Z",
		"weightKg": 4.2,
		"hours": 31.8
	},
	{
		"id": "PCL-70013",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-26T01:00:00.000Z",
		"weightKg": 12.3,
		"hours": 52.6
	},
	{
		"id": "PCL-70014",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-17T01:00:00.000Z",
		"weightKg": 1.2,
		"hours": 34.5
	},
	{
		"id": "PCL-70015",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-09T16:00:00.000Z",
		"weightKg": 15.3,
		"hours": 39.7
	},
	{
		"id": "PCL-70016",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-04T17:00:00.000Z",
		"weightKg": 5.1,
		"hours": 29.9
	},
	{
		"id": "PCL-70017",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-31T06:00:00.000Z",
		"weightKg": 18.9,
		"hours": 33.2
	},
	{
		"id": "PCL-70018",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-13T02:00:00.000Z",
		"weightKg": 0.4,
		"hours": 30.3
	},
	{
		"id": "PCL-70019",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-18T19:00:00.000Z",
		"weightKg": 4.7,
		"hours": 50
	},
	{
		"id": "PCL-70020",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-06-09T20:00:00.000Z",
		"weightKg": 1.5,
		"hours": 6.4
	},
	{
		"id": "PCL-70021",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-17T03:00:00.000Z",
		"weightKg": 4.8,
		"hours": 46.8
	},
	{
		"id": "PCL-70022",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-06T12:00:00.000Z",
		"weightKg": 1.6,
		"hours": 41.8
	},
	{
		"id": "PCL-70023",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-06T21:00:00.000Z",
		"weightKg": 0.4,
		"hours": 102.9
	},
	{
		"id": "PCL-70024",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-06-22T05:00:00.000Z",
		"weightKg": 4,
		"hours": 10
	},
	{
		"id": "PCL-70025",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-04T04:00:00.000Z",
		"weightKg": 10.6,
		"hours": 41.7
	},
	{
		"id": "PCL-70026",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-11T11:00:00.000Z",
		"weightKg": 7.1,
		"hours": 32.7
	},
	{
		"id": "PCL-70027",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-24T05:00:00.000Z",
		"weightKg": 3.9,
		"hours": 24.3
	},
	{
		"id": "PCL-70028",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-07T18:00:00.000Z",
		"weightKg": 2.4,
		"hours": 19.3
	},
	{
		"id": "PCL-70029",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-05T08:00:00.000Z",
		"weightKg": 1.1,
		"hours": 34.8
	},
	{
		"id": "PCL-70030",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-05-08T13:00:00.000Z",
		"weightKg": 2.8,
		"hours": 7.8
	},
	{
		"id": "PCL-70031",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-06-16T11:00:00.000Z",
		"weightKg": 1.8,
		"hours": 7.1
	},
	{
		"id": "PCL-70032",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-06-12T17:00:00.000Z",
		"weightKg": 12.7,
		"hours": 6
	},
	{
		"id": "PCL-70033",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-26T01:00:00.000Z",
		"weightKg": 4.9,
		"hours": 86.6
	},
	{
		"id": "PCL-70034",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-25T16:00:00.000Z",
		"weightKg": 4.7,
		"hours": 36.5
	},
	{
		"id": "PCL-70035",
		"carrier": "Budget Freight",
		"shippedAt": "2026-05-20T17:00:00.000Z",
		"weightKg": 5.2,
		"hours": 40.1
	},
	{
		"id": "PCL-70036",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-22T20:00:00.000Z",
		"weightKg": 1.8,
		"hours": 43.5
	},
	{
		"id": "PCL-70037",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-08T02:00:00.000Z",
		"weightKg": 1.2,
		"hours": 26.8
	},
	{
		"id": "PCL-70038",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-28T09:00:00.000Z",
		"weightKg": 3.9,
		"hours": 21.1
	},
	{
		"id": "PCL-70039",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-29T12:00:00.000Z",
		"weightKg": 0.3,
		"hours": 27.4
	},
	{
		"id": "PCL-70040",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-06-13T05:00:00.000Z",
		"weightKg": 13.2,
		"hours": 5.7
	},
	{
		"id": "PCL-70041",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-03T18:00:00.000Z",
		"weightKg": 0.7,
		"hours": 58.6
	},
	{
		"id": "PCL-70042",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-04T12:00:00.000Z",
		"weightKg": 1.8,
		"hours": 24.1
	},
	{
		"id": "PCL-70043",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-26T00:00:00.000Z",
		"weightKg": 16.4,
		"hours": 123.6
	},
	{
		"id": "PCL-70044",
		"carrier": "Parcel One",
		"shippedAt": "2026-07-01T08:00:00.000Z",
		"weightKg": 1.1,
		"hours": 33
	},
	{
		"id": "PCL-70045",
		"carrier": "Budget Freight",
		"shippedAt": "2026-05-06T22:00:00.000Z",
		"weightKg": 14.5,
		"hours": 77.3
	},
	{
		"id": "PCL-70046",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-12T01:00:00.000Z",
		"weightKg": 3,
		"hours": 34.7
	},
	{
		"id": "PCL-70047",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-13T23:00:00.000Z",
		"weightKg": 2.5,
		"hours": 53.6
	},
	{
		"id": "PCL-70048",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-30T17:00:00.000Z",
		"weightKg": 0.3,
		"hours": 36.7
	},
	{
		"id": "PCL-70049",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-23T07:00:00.000Z",
		"weightKg": 2.2,
		"hours": 29.6
	},
	{
		"id": "PCL-70050",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-06-19T23:00:00.000Z",
		"weightKg": 4.6,
		"hours": 4.7
	},
	{
		"id": "PCL-70051",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-06T20:00:00.000Z",
		"weightKg": 0.8,
		"hours": 36.1
	},
	{
		"id": "PCL-70052",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-04T17:00:00.000Z",
		"weightKg": 4.1,
		"hours": 17.1
	},
	{
		"id": "PCL-70053",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-01T02:00:00.000Z",
		"weightKg": 12.4,
		"hours": 42.6
	},
	{
		"id": "PCL-70054",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-31T16:00:00.000Z",
		"weightKg": 1.4,
		"hours": 18.1
	},
	{
		"id": "PCL-70055",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-19T19:00:00.000Z",
		"weightKg": 7.7,
		"hours": 34.8
	},
	{
		"id": "PCL-70056",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-04T09:00:00.000Z",
		"weightKg": 10.8,
		"hours": 22.9
	},
	{
		"id": "PCL-70057",
		"carrier": "Swift Post",
		"shippedAt": "2026-07-01T19:00:00.000Z",
		"weightKg": 10.9,
		"hours": 30.6
	},
	{
		"id": "PCL-70058",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-07T15:00:00.000Z",
		"weightKg": 4.5,
		"hours": 68
	},
	{
		"id": "PCL-70059",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-06-14T17:00:00.000Z",
		"weightKg": 16.6,
		"hours": 7.9
	},
	{
		"id": "PCL-70060",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-22T11:00:00.000Z",
		"weightKg": 9.8,
		"hours": 14.3
	},
	{
		"id": "PCL-70061",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-02T15:00:00.000Z",
		"weightKg": 8.8,
		"hours": 61.3
	},
	{
		"id": "PCL-70062",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-06-04T21:00:00.000Z",
		"weightKg": 4.5,
		"hours": 8.5
	},
	{
		"id": "PCL-70063",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-16T01:00:00.000Z",
		"weightKg": 2.2,
		"hours": 12.2
	},
	{
		"id": "PCL-70064",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-28T11:00:00.000Z",
		"weightKg": 8.9,
		"hours": 20.2
	},
	{
		"id": "PCL-70065",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-16T11:00:00.000Z",
		"weightKg": 0.4,
		"hours": 22.7
	},
	{
		"id": "PCL-70066",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-05-28T06:00:00.000Z",
		"weightKg": 0.4,
		"hours": 8.1
	},
	{
		"id": "PCL-70067",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-20T02:00:00.000Z",
		"weightKg": 0.4,
		"hours": 119.4
	},
	{
		"id": "PCL-70068",
		"carrier": "Budget Freight",
		"shippedAt": "2026-05-30T23:00:00.000Z",
		"weightKg": 1.1,
		"hours": 153.4
	},
	{
		"id": "PCL-70069",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-06-02T08:00:00.000Z",
		"weightKg": 10.6,
		"hours": 6.8
	},
	{
		"id": "PCL-70070",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-09T11:00:00.000Z",
		"weightKg": 16.7,
		"hours": 85
	},
	{
		"id": "PCL-70071",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-04T05:00:00.000Z",
		"weightKg": 15.9,
		"hours": 133.3
	},
	{
		"id": "PCL-70072",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-06-29T11:00:00.000Z",
		"weightKg": 2.5,
		"hours": 7.1
	},
	{
		"id": "PCL-70073",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-19T15:00:00.000Z",
		"weightKg": 11.3,
		"hours": 33.5
	},
	{
		"id": "PCL-70074",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-15T06:00:00.000Z",
		"weightKg": 2.9,
		"hours": 41.1
	},
	{
		"id": "PCL-70075",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-18T16:00:00.000Z",
		"weightKg": 4,
		"hours": 16.7
	},
	{
		"id": "PCL-70076",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-25T11:00:00.000Z",
		"weightKg": 0.3,
		"hours": 26.9
	},
	{
		"id": "PCL-70077",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-09T16:00:00.000Z",
		"weightKg": 3.4,
		"hours": 47.4
	},
	{
		"id": "PCL-70078",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-27T23:00:00.000Z",
		"weightKg": 0.3,
		"hours": 41.5
	},
	{
		"id": "PCL-70079",
		"carrier": "Swift Post",
		"shippedAt": "2026-07-01T08:00:00.000Z",
		"weightKg": 0.4,
		"hours": 19.5
	},
	{
		"id": "PCL-70080",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-12T15:00:00.000Z",
		"weightKg": 3.5,
		"hours": 32.4
	},
	{
		"id": "PCL-70081",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-27T19:00:00.000Z",
		"weightKg": 3.3,
		"hours": 37.6
	},
	{
		"id": "PCL-70082",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-20T22:00:00.000Z",
		"weightKg": 18.7,
		"hours": 44.7
	},
	{
		"id": "PCL-70083",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-11T01:00:00.000Z",
		"weightKg": 4.3,
		"hours": 19.6
	},
	{
		"id": "PCL-70084",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-08T16:00:00.000Z",
		"weightKg": 16.5,
		"hours": 33.9
	},
	{
		"id": "PCL-70085",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-30T23:00:00.000Z",
		"weightKg": 19.1,
		"hours": 17.2
	},
	{
		"id": "PCL-70086",
		"carrier": "Budget Freight",
		"shippedAt": "2026-05-20T20:00:00.000Z",
		"weightKg": 3.1,
		"hours": 48.5
	},
	{
		"id": "PCL-70087",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-29T19:00:00.000Z",
		"weightKg": 17,
		"hours": 17.6
	},
	{
		"id": "PCL-70088",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-19T07:00:00.000Z",
		"weightKg": 0.3,
		"hours": 21.1
	},
	{
		"id": "PCL-70089",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-21T04:00:00.000Z",
		"weightKg": 0.3,
		"hours": 45.3
	},
	{
		"id": "PCL-70090",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-05T14:00:00.000Z",
		"weightKg": 8.4,
		"hours": 22.5
	},
	{
		"id": "PCL-70091",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-18T17:00:00.000Z",
		"weightKg": 3.8,
		"hours": 23.4
	},
	{
		"id": "PCL-70092",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-28T13:00:00.000Z",
		"weightKg": 5.7,
		"hours": 46.1
	},
	{
		"id": "PCL-70093",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-14T19:00:00.000Z",
		"weightKg": 0.5,
		"hours": 38.7
	},
	{
		"id": "PCL-70094",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-28T05:00:00.000Z",
		"weightKg": 1.6,
		"hours": 51.8
	},
	{
		"id": "PCL-70095",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-14T06:00:00.000Z",
		"weightKg": 6.6,
		"hours": 11.5
	},
	{
		"id": "PCL-70096",
		"carrier": "Budget Freight",
		"shippedAt": "2026-05-04T13:00:00.000Z",
		"weightKg": 0.8,
		"hours": 43.3
	},
	{
		"id": "PCL-70097",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-07T05:00:00.000Z",
		"weightKg": 2.7,
		"hours": 29
	},
	{
		"id": "PCL-70098",
		"carrier": "Swift Post",
		"shippedAt": "2026-07-01T01:00:00.000Z",
		"weightKg": 15.1,
		"hours": 20.4
	},
	{
		"id": "PCL-70099",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-02T21:00:00.000Z",
		"weightKg": 7.1,
		"hours": 56.5
	},
	{
		"id": "PCL-70100",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-27T03:00:00.000Z",
		"weightKg": 1,
		"hours": 1868.8
	},
	{
		"id": "PCL-70101",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-08T01:00:00.000Z",
		"weightKg": 1.2,
		"hours": 70.5
	},
	{
		"id": "PCL-70102",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-18T20:00:00.000Z",
		"weightKg": 6,
		"hours": 27
	},
	{
		"id": "PCL-70103",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-26T07:00:00.000Z",
		"weightKg": 0.6,
		"hours": 36.3
	},
	{
		"id": "PCL-70104",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-25T14:00:00.000Z",
		"weightKg": 0.3,
		"hours": 129.5
	},
	{
		"id": "PCL-70105",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-20T01:00:00.000Z",
		"weightKg": 2.4,
		"hours": 18.7
	},
	{
		"id": "PCL-70106",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-24T08:00:00.000Z",
		"weightKg": 0.5,
		"hours": 67.8
	},
	{
		"id": "PCL-70107",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-30T14:00:00.000Z",
		"weightKg": 0.3,
		"hours": 18
	},
	{
		"id": "PCL-70108",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-23T04:00:00.000Z",
		"weightKg": 1.8,
		"hours": 20.7
	},
	{
		"id": "PCL-70109",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-02T05:00:00.000Z",
		"weightKg": 2.8,
		"hours": 21.7
	},
	{
		"id": "PCL-70110",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-15T23:00:00.000Z",
		"weightKg": 11.8,
		"hours": 98.2
	},
	{
		"id": "PCL-70111",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-30T19:00:00.000Z",
		"weightKg": 7,
		"hours": 25.1
	},
	{
		"id": "PCL-70112",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-10T01:00:00.000Z",
		"weightKg": 6.8,
		"hours": 26.8
	},
	{
		"id": "PCL-70113",
		"carrier": "Budget Freight",
		"shippedAt": "2026-07-01T14:00:00.000Z",
		"weightKg": 5.9,
		"hours": 38.5
	},
	{
		"id": "PCL-70114",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-06T02:00:00.000Z",
		"weightKg": 17,
		"hours": 30.4
	},
	{
		"id": "PCL-70115",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-17T02:00:00.000Z",
		"weightKg": 15.3,
		"hours": 17
	},
	{
		"id": "PCL-70116",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-21T19:00:00.000Z",
		"weightKg": 4.8,
		"hours": 25.5
	},
	{
		"id": "PCL-70117",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-10T15:00:00.000Z",
		"weightKg": 3.4,
		"hours": 16.9
	},
	{
		"id": "PCL-70118",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-05-15T14:00:00.000Z",
		"weightKg": 11.5,
		"hours": 7.3
	},
	{
		"id": "PCL-70119",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-16T05:00:00.000Z",
		"weightKg": 3,
		"hours": 16.1
	},
	{
		"id": "PCL-70120",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-05T11:00:00.000Z",
		"weightKg": 2.6,
		"hours": 66.3
	},
	{
		"id": "PCL-70121",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-27T05:00:00.000Z",
		"weightKg": 14.1,
		"hours": 20.2
	},
	{
		"id": "PCL-70122",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-13T16:00:00.000Z",
		"weightKg": 1.9,
		"hours": 25
	},
	{
		"id": "PCL-70123",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-31T05:00:00.000Z",
		"weightKg": 16,
		"hours": 19.1
	},
	{
		"id": "PCL-70124",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-09T11:00:00.000Z",
		"weightKg": 2.8,
		"hours": 18.9
	},
	{
		"id": "PCL-70125",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-04T16:00:00.000Z",
		"weightKg": 0.3,
		"hours": 18
	},
	{
		"id": "PCL-70126",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-07T00:00:00.000Z",
		"weightKg": 3.1,
		"hours": 29.1
	},
	{
		"id": "PCL-70127",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-16T16:00:00.000Z",
		"weightKg": 6,
		"hours": 27.2
	},
	{
		"id": "PCL-70128",
		"carrier": "Swift Post",
		"shippedAt": "2026-07-02T19:00:00.000Z",
		"weightKg": 6,
		"hours": 20.7
	},
	{
		"id": "PCL-70129",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-16T18:00:00.000Z",
		"weightKg": 7,
		"hours": 20.8
	},
	{
		"id": "PCL-70130",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-14T17:00:00.000Z",
		"weightKg": 10.1,
		"hours": 25
	},
	{
		"id": "PCL-70131",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-23T13:00:00.000Z",
		"weightKg": 11.9,
		"hours": 20.4
	},
	{
		"id": "PCL-70132",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-20T16:00:00.000Z",
		"weightKg": 10.9,
		"hours": 21.7
	},
	{
		"id": "PCL-70133",
		"carrier": "Swift Post",
		"shippedAt": "2026-07-02T15:00:00.000Z",
		"weightKg": 2,
		"hours": 28.8
	},
	{
		"id": "PCL-70134",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-27T09:00:00.000Z",
		"weightKg": 12.2,
		"hours": 36.8
	},
	{
		"id": "PCL-70135",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-25T06:00:00.000Z",
		"weightKg": 2.7,
		"hours": 21.4
	},
	{
		"id": "PCL-70136",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-13T23:00:00.000Z",
		"weightKg": 7.6,
		"hours": 40.5
	},
	{
		"id": "PCL-70137",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-27T00:00:00.000Z",
		"weightKg": 3.1,
		"hours": 16.7
	},
	{
		"id": "PCL-70138",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-20T23:00:00.000Z",
		"weightKg": 17.3,
		"hours": 67.1
	},
	{
		"id": "PCL-70139",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-27T15:00:00.000Z",
		"weightKg": 3.5,
		"hours": 16.3
	},
	{
		"id": "PCL-70140",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-07T20:00:00.000Z",
		"weightKg": 9.1,
		"hours": 67.8
	},
	{
		"id": "PCL-70141",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-10T21:00:00.000Z",
		"weightKg": 2.8,
		"hours": 41.1
	},
	{
		"id": "PCL-70142",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-06T22:00:00.000Z",
		"weightKg": 2.3,
		"hours": 23.6
	},
	{
		"id": "PCL-70143",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-19T01:00:00.000Z",
		"weightKg": 2.9,
		"hours": 60.9
	},
	{
		"id": "PCL-70144",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-02T00:00:00.000Z",
		"weightKg": 1.4,
		"hours": 54.3
	},
	{
		"id": "PCL-70145",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-05-06T20:00:00.000Z",
		"weightKg": 0.4,
		"hours": 7.1
	},
	{
		"id": "PCL-70146",
		"carrier": "Parcel One",
		"shippedAt": "2026-07-02T03:00:00.000Z",
		"weightKg": 18.5,
		"hours": 15.1
	},
	{
		"id": "PCL-70147",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-24T03:00:00.000Z",
		"weightKg": 19.3,
		"hours": 18
	},
	{
		"id": "PCL-70148",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-06T11:00:00.000Z",
		"weightKg": 4.9,
		"hours": 49.1
	},
	{
		"id": "PCL-70149",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-13T18:00:00.000Z",
		"weightKg": 10.2,
		"hours": 11.5
	},
	{
		"id": "PCL-70150",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-08T21:00:00.000Z",
		"weightKg": 8.6,
		"hours": 62.3
	},
	{
		"id": "PCL-70151",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-19T03:00:00.000Z",
		"weightKg": 2.7,
		"hours": 16.1
	},
	{
		"id": "PCL-70152",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-06T19:00:00.000Z",
		"weightKg": 3.2,
		"hours": 10.8
	},
	{
		"id": "PCL-70153",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-13T01:00:00.000Z",
		"weightKg": 11.7,
		"hours": 32.3
	},
	{
		"id": "PCL-70154",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-29T22:00:00.000Z",
		"weightKg": 0.3,
		"hours": 18
	},
	{
		"id": "PCL-70155",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-16T14:00:00.000Z",
		"weightKg": 15.9,
		"hours": 78.8
	},
	{
		"id": "PCL-70156",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-30T00:00:00.000Z",
		"weightKg": 11.4,
		"hours": 26.4
	},
	{
		"id": "PCL-70157",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-18T14:00:00.000Z",
		"weightKg": 0.4,
		"hours": 18.8
	},
	{
		"id": "PCL-70158",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-24T11:00:00.000Z",
		"weightKg": 8.3,
		"hours": 81.3
	},
	{
		"id": "PCL-70159",
		"carrier": "Budget Freight",
		"shippedAt": "2026-05-05T14:00:00.000Z",
		"weightKg": 2.6,
		"hours": 74.3
	},
	{
		"id": "PCL-70160",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-20T09:00:00.000Z",
		"weightKg": 1.3,
		"hours": 71
	},
	{
		"id": "PCL-70161",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-26T13:00:00.000Z",
		"weightKg": 12.7,
		"hours": 56.3
	},
	{
		"id": "PCL-70162",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-13T02:00:00.000Z",
		"weightKg": 10.3,
		"hours": 26
	},
	{
		"id": "PCL-70163",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-15T14:00:00.000Z",
		"weightKg": 12.9,
		"hours": 32.3
	},
	{
		"id": "PCL-70164",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-06-19T21:00:00.000Z",
		"weightKg": 1.8,
		"hours": 6.5
	},
	{
		"id": "PCL-70165",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-09T17:00:00.000Z",
		"weightKg": 3.7,
		"hours": 59.9
	},
	{
		"id": "PCL-70166",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-28T21:00:00.000Z",
		"weightKg": 3.6,
		"hours": 32
	},
	{
		"id": "PCL-70167",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-27T12:00:00.000Z",
		"weightKg": 8.5,
		"hours": 20.7
	},
	{
		"id": "PCL-70168",
		"carrier": "Budget Freight",
		"shippedAt": "2026-05-22T17:00:00.000Z",
		"weightKg": 1.1,
		"hours": 73.9
	},
	{
		"id": "PCL-70169",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-12T03:00:00.000Z",
		"weightKg": 11.8,
		"hours": 57.9
	},
	{
		"id": "PCL-70170",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-05-22T07:00:00.000Z",
		"weightKg": 9.9,
		"hours": 5.4
	},
	{
		"id": "PCL-70171",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-23T18:00:00.000Z",
		"weightKg": 7.9,
		"hours": 29.4
	},
	{
		"id": "PCL-70172",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-25T15:00:00.000Z",
		"weightKg": 0.7,
		"hours": 18.7
	},
	{
		"id": "PCL-70173",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-23T11:00:00.000Z",
		"weightKg": 19.1,
		"hours": 25.6
	},
	{
		"id": "PCL-70174",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-12T08:00:00.000Z",
		"weightKg": 2.8,
		"hours": 25.2
	},
	{
		"id": "PCL-70175",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-02T01:00:00.000Z",
		"weightKg": 12.4,
		"hours": 47.9
	},
	{
		"id": "PCL-70176",
		"carrier": "Budget Freight",
		"shippedAt": "2026-06-06T17:00:00.000Z",
		"weightKg": 0.3,
		"hours": 55.6
	},
	{
		"id": "PCL-70177",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-13T16:00:00.000Z",
		"weightKg": 5.7,
		"hours": 30.5
	},
	{
		"id": "PCL-70178",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-26T08:00:00.000Z",
		"weightKg": 0.3,
		"hours": 53.4
	},
	{
		"id": "PCL-70179",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-25T15:00:00.000Z",
		"weightKg": 5.5,
		"hours": 23.1
	},
	{
		"id": "PCL-70180",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-14T16:00:00.000Z",
		"weightKg": 8.7,
		"hours": 19.1
	},
	{
		"id": "PCL-70181",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-18T04:00:00.000Z",
		"weightKg": 1.2,
		"hours": 25.3
	},
	{
		"id": "PCL-70182",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-09T01:00:00.000Z",
		"weightKg": 0.5,
		"hours": 52.8
	},
	{
		"id": "PCL-70183",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-14T05:00:00.000Z",
		"weightKg": 6,
		"hours": 17.7
	},
	{
		"id": "PCL-70184",
		"carrier": "Parcel One",
		"shippedAt": "2026-06-13T10:00:00.000Z",
		"weightKg": 8,
		"hours": 22.3
	},
	{
		"id": "PCL-70185",
		"carrier": "Budget Freight",
		"shippedAt": "2026-05-23T22:00:00.000Z",
		"weightKg": 0.9,
		"hours": 58.4
	},
	{
		"id": "PCL-70186",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-06T19:00:00.000Z",
		"weightKg": 16.6,
		"hours": 17
	},
	{
		"id": "PCL-70187",
		"carrier": "Swift Post",
		"shippedAt": "2026-05-18T20:00:00.000Z",
		"weightKg": 16.1,
		"hours": 21.3
	},
	{
		"id": "PCL-70188",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-06T11:00:00.000Z",
		"weightKg": 3.1,
		"hours": 47.3
	},
	{
		"id": "PCL-70189",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-25T06:00:00.000Z",
		"weightKg": 15,
		"hours": 23.1
	},
	{
		"id": "PCL-70190",
		"carrier": "Parcel One",
		"shippedAt": "2026-05-12T06:00:00.000Z",
		"weightKg": 5.7,
		"hours": 48.4
	},
	{
		"id": "PCL-70191",
		"carrier": "EuroLink",
		"shippedAt": "2026-06-07T03:00:00.000Z",
		"weightKg": 18.3,
		"hours": 40.2
	},
	{
		"id": "PCL-70192",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-05T17:00:00.000Z",
		"weightKg": 1,
		"hours": 13.7
	},
	{
		"id": "PCL-70193",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-23T20:00:00.000Z",
		"weightKg": 0.4,
		"hours": 20.5
	},
	{
		"id": "PCL-70194",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-05-24T12:00:00.000Z",
		"weightKg": 16,
		"hours": 5.4
	},
	{
		"id": "PCL-70195",
		"carrier": "Swift Post",
		"shippedAt": "2026-06-17T23:00:00.000Z",
		"weightKg": 3.7,
		"hours": 23.8
	},
	{
		"id": "PCL-70196",
		"carrier": "Parcel One",
		"shippedAt": "2026-07-01T12:00:00.000Z",
		"weightKg": 0.7,
		"hours": 55.5
	},
	{
		"id": "PCL-70197",
		"carrier": "Same Day Courier",
		"shippedAt": "2026-07-02T23:00:00.000Z",
		"weightKg": 16,
		"hours": 7.8
	},
	{
		"id": "PCL-70198",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-24T04:00:00.000Z",
		"weightKg": 11.6,
		"hours": 40.2
	},
	{
		"id": "PCL-70199",
		"carrier": "EuroLink",
		"shippedAt": "2026-05-06T21:00:00.000Z",
		"weightKg": 2.2,
		"hours": 27.4
	}
]
```

## Quadrants

Feature ideas scored on how useful and how cool each is: which to build now, which are chores, which are toys, which to drop.

```json #quadrants
[
	{
		"id": 1,
		"feature": "CSV export",
		"area": "Data",
		"useful": 4.6,
		"cool": 2.1
	},
	{
		"id": 2,
		"feature": "Dark mode",
		"area": "Look",
		"useful": 3.1,
		"cool": 4.4
	},
	{
		"id": 3,
		"feature": "Keyboard shortcuts",
		"area": "Speed",
		"useful": 4.2,
		"cool": 3.6
	},
	{
		"id": 4,
		"feature": "Undo history",
		"area": "Editing",
		"useful": 4.7,
		"cool": 3.2
	},
	{
		"id": 5,
		"feature": "Animated charts",
		"area": "Look",
		"useful": 1.8,
		"cool": 4.6
	},
	{
		"id": 6,
		"feature": "Saved filters",
		"area": "Data",
		"useful": 4.1,
		"cool": 2.6
	},
	{
		"id": 7,
		"feature": "Emoji reactions",
		"area": "Social",
		"useful": 1.6,
		"cool": 3.4
	},
	{
		"id": 8,
		"feature": "Offline mode",
		"area": "Speed",
		"useful": 3.9,
		"cool": 4.1
	},
	{
		"id": 9,
		"feature": "Custom themes",
		"area": "Look",
		"useful": 2.4,
		"cool": 4.2
	},
	{
		"id": 10,
		"feature": "Audit log",
		"area": "Data",
		"useful": 3.7,
		"cool": 1.4
	},
	{
		"id": 11,
		"feature": "Live cursors",
		"area": "Social",
		"useful": 2.9,
		"cool": 4.8
	},
	{
		"id": 12,
		"feature": "Print layout",
		"area": "Data",
		"useful": 3.3,
		"cool": 1.7
	},
	{
		"id": 13,
		"feature": "Sound effects",
		"area": "Look",
		"useful": 1.2,
		"cool": 2.2
	},
	{
		"id": 14,
		"feature": "Spreadsheet import",
		"area": "Data",
		"useful": 4.4,
		"cool": 2.9
	},
	{
		"id": 15,
		"feature": "Achievement badges",
		"area": "Social",
		"useful": 1.5,
		"cool": 2.6
	},
	{
		"id": 16,
		"feature": "Command palette",
		"area": "Speed",
		"useful": 3.8,
		"cool": 4.3
	},
	{
		"id": 17,
		"feature": "Weekly digest email",
		"area": "Social",
		"useful": 2.2,
		"cool": 1.6
	},
	{
		"id": 18,
		"feature": "Two-factor sign-in",
		"area": "Data",
		"useful": 4,
		"cool": 1.9
	}
]
```

## A grid of numbers

A load test of one endpoint: the slowest 5% of response times, for each number of users at once and each size of request. A grid of numbers with a rising list beside it for its rows and another for its columns draws as a heatmap, the slowest darkest.

```json #heatmap
{
	"endpoint": "POST /api/orders",
	"users": [10, 25, 50, 100, 200, 400],
	"payloadKb": [1, 10, 100, 1000],
	"p95Ms": [
		[50, 51, 85, 411],
		[55, 61, 95, 441],
		[83, 76, 123, 478],
		[105, 108, 148, 572],
		[170, 178, 222, 742],
		[289, 290, 365, 1077]
	]
}
```

## Candlesticks

A stock's trading days: each day's first, highest, lowest and last price as one candle, the shares traded under them. Prices that open, peak, dip and close draw as candles by themselves.

```json #candles
[
	{
		"date": "2026-06-01",
		"open": 42.06,
		"high": 42.06,
		"low": 40.97,
		"close": 40.97,
		"volume": 271894
	},
	{
		"date": "2026-06-02",
		"open": 41.08,
		"high": 41.08,
		"low": 40.09,
		"close": 40.18,
		"volume": 195847
	},
	{
		"date": "2026-06-03",
		"open": 40.15,
		"high": 40.15,
		"low": 39.39,
		"close": 39.91,
		"volume": 124952
	},
	{
		"date": "2026-06-04",
		"open": 40.06,
		"high": 40.19,
		"low": 39.36,
		"close": 39.64,
		"volume": 141014
	},
	{
		"date": "2026-06-05",
		"open": 39.52,
		"high": 39.66,
		"low": 38.38,
		"close": 38.59,
		"volume": 273952
	},
	{
		"date": "2026-06-08",
		"open": 38.67,
		"high": 39.11,
		"low": 38.31,
		"close": 39.02,
		"volume": 284023
	},
	{
		"date": "2026-06-09",
		"open": 38.99,
		"high": 39.13,
		"low": 38.27,
		"close": 38.27,
		"volume": 176646
	},
	{
		"date": "2026-06-10",
		"open": 38.43,
		"high": 38.43,
		"low": 37.27,
		"close": 38.4,
		"volume": 91106
	},
	{
		"date": "2026-06-11",
		"open": 38.5,
		"high": 39.02,
		"low": 38.3,
		"close": 39.02,
		"volume": 264765
	},
	{
		"date": "2026-06-12",
		"open": 39.1,
		"high": 39.92,
		"low": 39.1,
		"close": 39.24,
		"volume": 106954
	},
	{
		"date": "2026-06-15",
		"open": 39.16,
		"high": 39.32,
		"low": 37.89,
		"close": 38.21,
		"volume": 460514
	},
	{
		"date": "2026-06-16",
		"open": 38.39,
		"high": 38.45,
		"low": 36.76,
		"close": 36.98,
		"volume": 611381
	},
	{
		"date": "2026-06-17",
		"open": 36.83,
		"high": 37.35,
		"low": 36.39,
		"close": 36.54,
		"volume": 178521
	},
	{
		"date": "2026-06-18",
		"open": 36.73,
		"high": 36.8,
		"low": 35.76,
		"close": 35.96,
		"volume": 220866
	},
	{
		"date": "2026-06-19",
		"open": 35.81,
		"high": 36.16,
		"low": 35.72,
		"close": 36.03,
		"volume": 140030
	},
	{
		"date": "2026-06-22",
		"open": 35.93,
		"high": 37.27,
		"low": 35.93,
		"close": 36.95,
		"volume": 300058
	},
	{
		"date": "2026-06-23",
		"open": 36.94,
		"high": 37.88,
		"low": 36.94,
		"close": 37.72,
		"volume": 190678
	},
	{
		"date": "2026-06-24",
		"open": 37.5,
		"high": 37.62,
		"low": 36.98,
		"close": 37.62,
		"volume": 170235
	},
	{
		"date": "2026-06-25",
		"open": 37.4,
		"high": 37.44,
		"low": 36.68,
		"close": 37.41,
		"volume": 120236
	},
	{
		"date": "2026-06-26",
		"open": 37.62,
		"high": 38.24,
		"low": 37.47,
		"close": 37.51,
		"volume": 208235
	},
	{
		"date": "2026-06-29",
		"open": 37.62,
		"high": 38.49,
		"low": 37.53,
		"close": 37.96,
		"volume": 135244
	},
	{
		"date": "2026-06-30",
		"open": 37.95,
		"high": 38.43,
		"low": 37.81,
		"close": 37.94,
		"volume": 145349
	},
	{
		"date": "2026-07-01",
		"open": 37.97,
		"high": 39.37,
		"low": 37.97,
		"close": 38.81,
		"volume": 234272
	},
	{
		"date": "2026-07-02",
		"open": 38.75,
		"high": 39.03,
		"low": 38.25,
		"close": 38.25,
		"volume": 350571
	},
	{
		"date": "2026-07-03",
		"open": 38.3,
		"high": 39.86,
		"low": 38.3,
		"close": 39.86,
		"volume": 497289
	},
	{
		"date": "2026-07-06",
		"open": 39.66,
		"high": 41.48,
		"low": 39.66,
		"close": 41.05,
		"volume": 263734
	},
	{
		"date": "2026-07-07",
		"open": 41.44,
		"high": 41.63,
		"low": 40.15,
		"close": 40.26,
		"volume": 460130
	},
	{
		"date": "2026-07-08",
		"open": 40.29,
		"high": 40.49,
		"low": 38.93,
		"close": 39.34,
		"volume": 345667
	},
	{
		"date": "2026-07-09",
		"open": 39.3,
		"high": 40.03,
		"low": 38.69,
		"close": 39.67,
		"volume": 229643
	},
	{
		"date": "2026-07-10",
		"open": 39.71,
		"high": 40.01,
		"low": 39.07,
		"close": 39.51,
		"volume": 233336
	},
	{
		"date": "2026-07-13",
		"open": 39.75,
		"high": 40,
		"low": 39.37,
		"close": 39.71,
		"volume": 93334
	},
	{
		"date": "2026-07-14",
		"open": 39.94,
		"high": 40.57,
		"low": 39.91,
		"close": 40.26,
		"volume": 272706
	},
	{
		"date": "2026-07-15",
		"open": 39.99,
		"high": 40.52,
		"low": 39.99,
		"close": 40.1,
		"volume": 132435
	},
	{
		"date": "2026-07-16",
		"open": 40.09,
		"high": 41.2,
		"low": 40.09,
		"close": 40.44,
		"volume": 149724
	},
	{
		"date": "2026-07-17",
		"open": 40.32,
		"high": 40.8,
		"low": 40.12,
		"close": 40.75,
		"volume": 199172
	},
	{
		"date": "2026-07-20",
		"open": 40.78,
		"high": 41.24,
		"low": 40.43,
		"close": 41.24,
		"volume": 143974
	},
	{
		"date": "2026-07-21",
		"open": 41.65,
		"high": 42.01,
		"low": 40.89,
		"close": 40.89,
		"volume": 332141
	},
	{
		"date": "2026-07-22",
		"open": 41.16,
		"high": 42.61,
		"low": 41.09,
		"close": 42.61,
		"volume": 557603
	},
	{
		"date": "2026-07-23",
		"open": 42.51,
		"high": 42.51,
		"low": 41.55,
		"close": 41.73,
		"volume": 360775
	},
	{
		"date": "2026-07-24",
		"open": 41.8,
		"high": 42.5,
		"low": 41.76,
		"close": 42.38,
		"volume": 164765
	},
	{
		"date": "2026-07-27",
		"open": 42.22,
		"high": 42.78,
		"low": 41.75,
		"close": 41.75,
		"volume": 182031
	},
	{
		"date": "2026-07-28",
		"open": 42.13,
		"high": 42.13,
		"low": 40.82,
		"close": 41.48,
		"volume": 164796
	},
	{
		"date": "2026-07-29",
		"open": 41.58,
		"high": 42.04,
		"low": 41.31,
		"close": 42.04,
		"volume": 328219
	},
	{
		"date": "2026-07-30",
		"open": 41.76,
		"high": 42.28,
		"low": 41.37,
		"close": 41.37,
		"volume": 154910
	},
	{
		"date": "2026-07-31",
		"open": 41.43,
		"high": 42.54,
		"low": 41.43,
		"close": 42.11,
		"volume": 364805
	},
	{
		"date": "2026-08-03",
		"open": 41.96,
		"high": 43.01,
		"low": 41.92,
		"close": 42.1,
		"volume": 105366
	},
	{
		"date": "2026-08-04",
		"open": 42.39,
		"high": 42.89,
		"low": 42.19,
		"close": 42.56,
		"volume": 104511
	},
	{
		"date": "2026-08-05",
		"open": 42.56,
		"high": 43.58,
		"low": 42.56,
		"close": 43.09,
		"volume": 189996
	},
	{
		"date": "2026-08-06",
		"open": 43.12,
		"high": 43.32,
		"low": 42.04,
		"close": 42.08,
		"volume": 207193
	},
	{
		"date": "2026-08-07",
		"open": 42.23,
		"high": 43.94,
		"low": 42.23,
		"close": 43.77,
		"volume": 633596
	},
	{
		"date": "2026-08-10",
		"open": 43.68,
		"high": 44.68,
		"low": 43.68,
		"close": 44.33,
		"volume": 227136
	},
	{
		"date": "2026-08-11",
		"open": 44.09,
		"high": 44.78,
		"low": 43.95,
		"close": 44.78,
		"volume": 163946
	},
	{
		"date": "2026-08-12",
		"open": 44.79,
		"high": 45.65,
		"low": 44.56,
		"close": 45.65,
		"volume": 273848
	},
	{
		"date": "2026-08-13",
		"open": 45.8,
		"high": 46.2,
		"low": 45.11,
		"close": 45.35,
		"volume": 149241
	},
	{
		"date": "2026-08-14",
		"open": 45.2,
		"high": 45.66,
		"low": 44.42,
		"close": 44.6,
		"volume": 307182
	},
	{
		"date": "2026-08-17",
		"open": 44.42,
		"high": 45.14,
		"low": 44.2,
		"close": 44.63,
		"volume": 129138
	},
	{
		"date": "2026-08-18",
		"open": 44.52,
		"high": 44.68,
		"low": 43.23,
		"close": 43.37,
		"volume": 366953
	},
	{
		"date": "2026-08-19",
		"open": 43.31,
		"high": 44.08,
		"low": 43.05,
		"close": 44.01,
		"volume": 245935
	},
	{
		"date": "2026-08-20",
		"open": 43.91,
		"high": 43.91,
		"low": 42.87,
		"close": 43.4,
		"volume": 154654
	},
	{
		"date": "2026-08-21",
		"open": 43.7,
		"high": 45.07,
		"low": 43.7,
		"close": 44.51,
		"volume": 398433
	},
	{
		"date": "2026-08-24",
		"open": 44.83,
		"high": 45,
		"low": 43.52,
		"close": 44.25,
		"volume": 266605
	},
	{
		"date": "2026-08-25",
		"open": 44.41,
		"high": 44.65,
		"low": 43.17,
		"close": 43.77,
		"volume": 166401
	},
	{
		"date": "2026-08-26",
		"open": 43.96,
		"high": 44.23,
		"low": 43.25,
		"close": 44.05,
		"volume": 96497
	},
	{
		"date": "2026-08-27",
		"open": 43.85,
		"high": 44.45,
		"low": 43.44,
		"close": 43.79,
		"volume": 90987
	},
	{
		"date": "2026-08-28",
		"open": 43.5,
		"high": 43.92,
		"low": 42.6,
		"close": 42.97,
		"volume": 178460
	},
	{
		"date": "2026-08-31",
		"open": 43.08,
		"high": 43.48,
		"low": 42.03,
		"close": 42.47,
		"volume": 156717
	},
	{
		"date": "2026-09-01",
		"open": 42.31,
		"high": 43.28,
		"low": 42.31,
		"close": 43.19,
		"volume": 310716
	},
	{
		"date": "2026-09-02",
		"open": 43.17,
		"high": 44.03,
		"low": 43.15,
		"close": 43.31,
		"volume": 230844
	},
	{
		"date": "2026-09-03",
		"open": 43.23,
		"high": 43.41,
		"low": 41.91,
		"close": 42.14,
		"volume": 228667
	},
	{
		"date": "2026-09-04",
		"open": 41.78,
		"high": 42.47,
		"low": 41.38,
		"close": 41.38,
		"volume": 135564
	},
	{
		"date": "2026-09-07",
		"open": 41.27,
		"high": 41.35,
		"low": 40.27,
		"close": 41.35,
		"volume": 201512
	},
	{
		"date": "2026-09-08",
		"open": 41.26,
		"high": 42.14,
		"low": 41.26,
		"close": 41.3,
		"volume": 128686
	},
	{
		"date": "2026-09-09",
		"open": 41.15,
		"high": 42.4,
		"low": 41.05,
		"close": 42.07,
		"volume": 415108
	},
	{
		"date": "2026-09-10",
		"open": 42.17,
		"high": 42.18,
		"low": 40.81,
		"close": 41.11,
		"volume": 253607
	},
	{
		"date": "2026-09-11",
		"open": 41.13,
		"high": 41.32,
		"low": 39.87,
		"close": 40.53,
		"volume": 159363
	},
	{
		"date": "2026-09-14",
		"open": 40.18,
		"high": 40.49,
		"low": 39.82,
		"close": 40.18,
		"volume": 200055
	},
	{
		"date": "2026-09-15",
		"open": 40.33,
		"high": 41.19,
		"low": 40.06,
		"close": 40.56,
		"volume": 113158
	},
	{
		"date": "2026-09-16",
		"open": 40.6,
		"high": 40.95,
		"low": 40.31,
		"close": 40.31,
		"volume": 288874
	},
	{
		"date": "2026-09-17",
		"open": 40.56,
		"high": 41.15,
		"low": 40.22,
		"close": 41.09,
		"volume": 214871
	},
	{
		"date": "2026-09-18",
		"open": 41.36,
		"high": 41.36,
		"low": 40.23,
		"close": 40.3,
		"volume": 233541
	},
	{
		"date": "2026-09-21",
		"open": 40.35,
		"high": 40.7,
		"low": 39.36,
		"close": 39.91,
		"volume": 139901
	},
	{
		"date": "2026-09-22",
		"open": 39.54,
		"high": 39.54,
		"low": 38.64,
		"close": 39.21,
		"volume": 237760
	},
	{
		"date": "2026-09-23",
		"open": 39.12,
		"high": 39.59,
		"low": 38.49,
		"close": 38.77,
		"volume": 132950
	},
	{
		"date": "2026-09-24",
		"open": 38.81,
		"high": 39.79,
		"low": 38.08,
		"close": 39.79,
		"volume": 213826
	},
	{
		"date": "2026-09-25",
		"open": 39.77,
		"high": 39.77,
		"low": 38.32,
		"close": 38.57,
		"volume": 264567
	},
	{
		"date": "2026-09-28",
		"open": 38.34,
		"high": 39.16,
		"low": 38.34,
		"close": 38.65,
		"volume": 144688
	},
	{
		"date": "2026-09-29",
		"open": 38.77,
		"high": 38.77,
		"low": 37.35,
		"close": 37.35,
		"volume": 441760
	},
	{
		"date": "2026-09-30",
		"open": 37.2,
		"high": 37.6,
		"low": 36.8,
		"close": 37.11,
		"volume": 131161
	},
	{
		"date": "2026-10-01",
		"open": 37.32,
		"high": 37.71,
		"low": 37.09,
		"close": 37.65,
		"volume": 195261
	},
	{
		"date": "2026-10-02",
		"open": 37.76,
		"high": 38.08,
		"low": 37.19,
		"close": 37.62,
		"volume": 118662
	}
]
```
