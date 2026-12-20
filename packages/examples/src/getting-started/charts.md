# Charts

There is no chart editor here. A chart is a table grouped by one of its columns: pick what to group by, what to add up, how to draw it. All of it from the table's own menus and the toolbar over it, and **Save view** keeps it.

## A total per group

Sixty sales from a year and a half, as a spreadsheet would copy them. Grouped by region, the revenue added up and drawn as bars, each bar stacked by sales channel.

```csv #by-region
date,region,channel,product,units,revenue
2025-11-03,Nordics,Store,Wireless Headphones,3,493.05
2025-04-23,Balkans,Online,Wireless Headphones,5,747.31
2025-05-20,Central Europe,Online,Wireless Headphones,5,786.24
2025-08-15,Nordics,Store,Wireless Headphones,1,167.83
2026-02-19,Central Europe,Online,Running Shoes,3,367.47
2025-10-12,Central Europe,Online,Mechanical Keyboard,4,706.87
2025-12-13,Baltics,Online,Wireless Headphones,1,152.10
2026-06-10,Central Europe,Online,Organic Coffee Beans,4,99.86
2025-10-31,Baltics,Online,Wireless Headphones,4,586.80
2025-11-30,Nordics,Online,Wireless Headphones,1,142.09
2025-03-16,Central Europe,Partner,Wireless Headphones,5,730.78
2025-01-08,Nordics,Online,Desk Lamp,1,53.33
2025-11-02,Baltics,Store,Organic Coffee Beans,4,113.77
2025-08-06,Central Europe,Online,Wireless Headphones,6,1005.04
2026-01-01,Nordics,Online,Desk Lamp,2,89.33
2025-01-23,Baltics,Store,Organic Coffee Beans,6,165.37
2025-02-10,Balkans,Online,Organic Coffee Beans,4,104.82
2026-01-29,Nordics,Online,Wireless Headphones,3,464.44
2025-07-27,Central Europe,Online,Wireless Headphones,2,330.24
2025-12-08,Iberia,Online,Desk Lamp,4,221.05
2026-03-11,Nordics,Online,Organic Coffee Beans,3,77.03
2026-02-17,Baltics,Partner,Wireless Headphones,5,760.13
2025-09-22,Central Europe,Online,Running Shoes,6,784.96
2026-02-06,Nordics,Online,Mechanical Keyboard,5,779.16
2025-09-04,Central Europe,Online,Organic Coffee Beans,2,52.42
2026-01-05,Iberia,Store,Wireless Headphones,2,277.32
2025-01-20,Central Europe,Store,Mechanical Keyboard,6,844.38
2025-06-19,Baltics,Online,Wireless Headphones,5,720.37
2025-02-14,Nordics,Partner,Mechanical Keyboard,5,734.10
2026-01-15,Iberia,Online,Wireless Headphones,1,162.39
2025-08-16,Baltics,Partner,Wireless Headphones,1,169.74
2025-04-13,Iberia,Online,Water Bottle,6,228.95
2025-06-04,Iberia,Online,Organic Coffee Beans,5,133.02
2025-07-28,Balkans,Online,Wireless Headphones,1,141.03
2026-01-28,Central Europe,Online,Wireless Headphones,1,130.72
2025-07-08,Central Europe,Store,Wireless Headphones,2,315.54
2025-04-21,Iberia,Online,Organic Coffee Beans,1,23.92
2025-06-08,Nordics,Store,Wireless Headphones,5,699.24
2026-04-22,Central Europe,Online,Wireless Headphones,1,129.55
2025-09-02,Balkans,Online,Desk Lamp,1,42.64
2025-06-27,Nordics,Partner,Mechanical Keyboard,6,1087.91
2026-05-21,Iberia,Store,Mechanical Keyboard,1,143.09
2025-12-05,Nordics,Online,Organic Coffee Beans,1,21.30
2026-01-16,Central Europe,Online,Water Bottle,4,146.89
2025-03-08,Central Europe,Partner,Water Bottle,6,220.24
2025-01-16,Central Europe,Online,Mechanical Keyboard,4,670.66
2025-06-06,Nordics,Store,Water Bottle,1,38.35
2025-01-08,Iberia,Online,Running Shoes,5,670.86
2025-09-06,Iberia,Online,Wireless Headphones,3,517.26
2025-02-12,Central Europe,Store,Running Shoes,4,545.10
2025-07-26,Balkans,Store,Running Shoes,2,237.35
2025-09-17,Central Europe,Partner,Mechanical Keyboard,5,904.09
2026-04-16,Central Europe,Store,Wireless Headphones,5,791.80
2025-05-20,Baltics,Partner,Organic Coffee Beans,1,26.18
2025-01-01,Balkans,Online,Running Shoes,2,229.41
2025-04-13,Central Europe,Store,Organic Coffee Beans,1,21.63
2025-11-24,Central Europe,Online,Organic Coffee Beans,4,107.09
2025-12-05,Central Europe,Store,Wireless Headphones,4,604.40
2025-01-26,Balkans,Online,Wireless Headphones,6,988.95
2025-06-25,Central Europe,Store,Running Shoes,3,438.56
```

To get here from the plain table: right-click the Region heading, **Group by**. The toolbar over the chart then picks what each bar adds up (**Σ Revenue**), how it is drawn (the chart drop-down: **Bar**, **Column**, **Pie**, **Box plot**) and what stacks it (**by channel**). **Pie** shows each region's share; **Box plot** draws how the single sales in each region spread out, the typical one and the outliers. Under the chart, each region opens to its rows.

## Over time

The same sales grouped by their date. A date column groups by a stretch of time, picked to give a handful to a few dozen groups; here by quarter, the units sold drawn as columns in time order and stacked by channel.

```csv #by-quarter
date,region,channel,product,units,revenue
2025-11-03,Nordics,Store,Wireless Headphones,3,493.05
2025-04-23,Balkans,Online,Wireless Headphones,5,747.31
2025-05-20,Central Europe,Online,Wireless Headphones,5,786.24
2025-08-15,Nordics,Store,Wireless Headphones,1,167.83
2026-02-19,Central Europe,Online,Running Shoes,3,367.47
2025-10-12,Central Europe,Online,Mechanical Keyboard,4,706.87
2025-12-13,Baltics,Online,Wireless Headphones,1,152.10
2026-06-10,Central Europe,Online,Organic Coffee Beans,4,99.86
2025-10-31,Baltics,Online,Wireless Headphones,4,586.80
2025-11-30,Nordics,Online,Wireless Headphones,1,142.09
2025-03-16,Central Europe,Partner,Wireless Headphones,5,730.78
2025-01-08,Nordics,Online,Desk Lamp,1,53.33
2025-11-02,Baltics,Store,Organic Coffee Beans,4,113.77
2025-08-06,Central Europe,Online,Wireless Headphones,6,1005.04
2026-01-01,Nordics,Online,Desk Lamp,2,89.33
2025-01-23,Baltics,Store,Organic Coffee Beans,6,165.37
2025-02-10,Balkans,Online,Organic Coffee Beans,4,104.82
2026-01-29,Nordics,Online,Wireless Headphones,3,464.44
2025-07-27,Central Europe,Online,Wireless Headphones,2,330.24
2025-12-08,Iberia,Online,Desk Lamp,4,221.05
2026-03-11,Nordics,Online,Organic Coffee Beans,3,77.03
2026-02-17,Baltics,Partner,Wireless Headphones,5,760.13
2025-09-22,Central Europe,Online,Running Shoes,6,784.96
2026-02-06,Nordics,Online,Mechanical Keyboard,5,779.16
2025-09-04,Central Europe,Online,Organic Coffee Beans,2,52.42
2026-01-05,Iberia,Store,Wireless Headphones,2,277.32
2025-01-20,Central Europe,Store,Mechanical Keyboard,6,844.38
2025-06-19,Baltics,Online,Wireless Headphones,5,720.37
2025-02-14,Nordics,Partner,Mechanical Keyboard,5,734.10
2026-01-15,Iberia,Online,Wireless Headphones,1,162.39
2025-08-16,Baltics,Partner,Wireless Headphones,1,169.74
2025-04-13,Iberia,Online,Water Bottle,6,228.95
2025-06-04,Iberia,Online,Organic Coffee Beans,5,133.02
2025-07-28,Balkans,Online,Wireless Headphones,1,141.03
2026-01-28,Central Europe,Online,Wireless Headphones,1,130.72
2025-07-08,Central Europe,Store,Wireless Headphones,2,315.54
2025-04-21,Iberia,Online,Organic Coffee Beans,1,23.92
2025-06-08,Nordics,Store,Wireless Headphones,5,699.24
2026-04-22,Central Europe,Online,Wireless Headphones,1,129.55
2025-09-02,Balkans,Online,Desk Lamp,1,42.64
2025-06-27,Nordics,Partner,Mechanical Keyboard,6,1087.91
2026-05-21,Iberia,Store,Mechanical Keyboard,1,143.09
2025-12-05,Nordics,Online,Organic Coffee Beans,1,21.30
2026-01-16,Central Europe,Online,Water Bottle,4,146.89
2025-03-08,Central Europe,Partner,Water Bottle,6,220.24
2025-01-16,Central Europe,Online,Mechanical Keyboard,4,670.66
2025-06-06,Nordics,Store,Water Bottle,1,38.35
2025-01-08,Iberia,Online,Running Shoes,5,670.86
2025-09-06,Iberia,Online,Wireless Headphones,3,517.26
2025-02-12,Central Europe,Store,Running Shoes,4,545.10
2025-07-26,Balkans,Store,Running Shoes,2,237.35
2025-09-17,Central Europe,Partner,Mechanical Keyboard,5,904.09
2026-04-16,Central Europe,Store,Wireless Headphones,5,791.80
2025-05-20,Baltics,Partner,Organic Coffee Beans,1,26.18
2025-01-01,Balkans,Online,Running Shoes,2,229.41
2025-04-13,Central Europe,Store,Organic Coffee Beans,1,21.63
2025-11-24,Central Europe,Online,Organic Coffee Beans,4,107.09
2025-12-05,Central Europe,Store,Wireless Headphones,4,604.40
2025-01-26,Balkans,Online,Wireless Headphones,6,988.95
2025-06-25,Central Europe,Store,Running Shoes,3,438.56
```

The toolbar switches the stretch (**By quarter**: by day, week, month, year) and draws a **Line** instead of **Column**s, where daily figures would make columns too thin to read.

## One number against another

Eighty flats for sale in four cities. Does the price follow the floor area, and does it the same way everywhere? A scatter puts every flat at its area and price, colored by city, with how closely the two move together.

```csv #flats
city,rooms,area,price
Prague,3,93,514000
Ostrava,2,75,122800
Ostrava,1,54,103400
Ostrava,1,56,118200
Brno,1,55,181800
Brno,5,132,417000
Prague,1,42,189600
Ostrava,5,113,194100
Brno,5,121,477100
Prague,1,42,228200
Ostrava,1,43,89200
Plzeň,2,70,191300
Ostrava,2,69,136200
Prague,1,57,269200
Ostrava,1,42,73200
Prague,2,61,351500
Brno,2,74,288500
Prague,5,127,608600
Brno,2,68,243700
Plzeň,3,81,241100
Brno,4,114,388400
Prague,4,100,523400
Prague,1,51,388300
Ostrava,2,59,123300
Brno,1,53,181200
Brno,5,116,450400
Brno,1,44,151700
Prague,5,121,541500
Prague,1,42,251100
Prague,2,67,398200
Prague,4,113,508600
Ostrava,2,73,156300
Prague,4,95,538900
Ostrava,1,53,96500
Brno,1,57,210800
Brno,2,60,203400
Prague,1,42,236100
Prague,2,64,356700
Brno,2,68,241700
Plzeň,1,43,108500
Ostrava,1,46,94300
Ostrava,2,64,123700
Prague,3,80,403000
Prague,1,57,271800
Brno,2,72,286400
Ostrava,1,48,90200
Prague,1,43,227700
Ostrava,5,131,285700
Prague,4,98,545300
Brno,3,87,307000
Plzeň,1,52,155700
Brno,1,60,214800
Brno,1,43,142700
Plzeň,1,54,149500
Prague,5,112,595800
Brno,1,41,143100
Brno,5,119,476000
Brno,4,100,395000
Ostrava,3,92,200500
Brno,2,75,305800
Brno,1,54,189700
Prague,1,43,249600
Prague,3,83,430500
Brno,5,123,396900
Brno,3,82,308600
Brno,4,112,403000
Brno,2,72,273200
Prague,4,110,628600
Prague,1,47,210400
Brno,1,45,182600
Prague,3,94,526500
Plzeň,1,42,134800
Ostrava,2,68,131600
Prague,1,51,253900
Prague,3,95,698700
Plzeň,3,89,280300
Ostrava,4,104,202800
Plzeň,3,76,243600
Ostrava,5,132,286300
Ostrava,4,112,229600
```

To draw one yourself: the table's **…** menu, **Chart**, then the scatter it offers, on the table's first two number columns. The drop-downs beside the chart's title pick the column across and the one up, and the last one a column to color by (City). A column's filter has **Chart** too, with that column against each other number column.

## From a column's menu

- **Histogram**: how a number column's values spread, in bands.
- **Color**: **Shade** behind each number, a **Bar** for its size, or **± around 0** for a change, one color below zero and another above.
- **Total**: a sum, an average, a count or the largest, in the footer row.

## For an agent

`arbitrary-ui report sales.csv` prints, as JSON, the numbers the page counts: each group's total, each bar's parts, every row counted by the page's own code. An agent asked "what did the Nordics sell online?" quotes them instead of adding up what it read of the file.
