# CSV values spreadsheets damage

A CSV is text. Every value in it is written the way the program that made it meant it: a ZIP code with its leading zeroes, an order number nineteen digits long, a gene called MARCH1. Open it in a spreadsheet and the spreadsheet decides what each value is, before you see it, and often decides wrong. Save it back and the damage is in the file.

The tables below are those values, a kind of damage each, as CSV blocks in this page. This page reads them as they are written, and the notes under each table say what Excel does to them instead (Excel for Microsoft 365 with its default settings. Google Sheets and LibreOffice do most of the same.). A column here becomes numbers, dates or yes/no only when every value in it agrees.

## Identifiers that look like numbers

A ZIP code, an order number, a card, a phone number: digits, but not numbers to be summed. Leading zeroes, every digit past the fifteenth and the + of a phone number are part of them.

```csv #identifiers-that-look-like-numbers
ZIP,Order ID,Card,Phone
00100,1234567890123456789,4111111111111111,+421900123456
01067,9876543210987654321,5500005555555559,+420777123456
10115,1000000000000000001,6011000000000004,+14155550123
02134,1234567890123456789,4111111111111111,+442071234567
```

What Excel does to them, opened and saved back:

- ZIP 00100: Excel drops the leading zeroes and writes 100.
- Order ID 1234567890123456789: Excel keeps 15 digits and shows 1.23457E+18. When you save it back, the last four digits are zeroes.
- Card 4111111111111111: Excel shows 4.11111E+15. When you save it back, the last digit is a zero.
- Phone +421900123456: Excel reads a number, drops the + and shows 4.219E+11.

## Codes that look like numbers

A product code with an E in it and a version with a trailing zero are names, not quantities.

```csv #codes-that-look-like-numbers
Product code,Version
1E5,1.10
2E3,2.0
7E2,10.20
9E1,3.00
```

What Excel does to them, opened and saved back:

- Product code 1E5: Excel reads 1 × 10⁵ and writes 1.00E+05.
- Version 1.10: Excel writes 1.1, a different version, and 3.00 as 3.

## Codes that look like dates

A part number with a dash, a gene name, a size in inches: each reads as a day of the year to a spreadsheet.

```csv #codes-that-look-like-dates
Part no.,Gene,Size
03-04,MARCH1,1/2
11-12,SEPT2,3/4
01-02,DEC1,5/8
09-10,OCT4,7/16
```

What Excel does to them, opened and saved back:

- Part no. 03-04: Excel reads a date and writes 4-Mar.
- Gene MARCH1: Excel writes 1-Mar. Geneticists renamed MARCH1 to MARCHF1 and SEPT2 to SEPTIN2 in 2020 because of it.
- Size 1/2: Excel reads a date and writes 2-Jan.

## Dates and times

A date written the way the world agrees on stays as it is here, shown in your own format. One written month first is read month first only where the computer is set that way.

```csv #dates-and-times
Date,US date,Time
2026-07-01,3/4/2026,08:05
2026-12-24,1/2/2026,12:30
2027-01-31,12/31/2026,23:59
2026-02-28,2/28/2026,00:00
```

What Excel does to them, opened and saved back:

- Date 2026-07-01: Excel rewrites it in the computer’s own format, 7/1/2026 in the US.
- US date 3/4/2026: on a computer set to day-first dates, Excel reads 3 April, not March 4. There, 12/31/2026 stays text.
- Time 08:05: Excel writes 8:05.

## Values rewritten in another style

Nothing is lost here, but the file no longer says what it said.

```csv #values-rewritten-in-another-style
Discount,Active
12.5%,true
5%,false
100%,true
0.5%,false
```

What Excel does to them, opened and saved back:

- Discount 12.5%: Excel stores 0.125 and writes 12.50%.
- Active true: Excel writes TRUE.

## Text that becomes code

A note that starts with = or - is a formula to a spreadsheet. Here it is the text it is, and nothing in a file ever runs.

```csv #text-that-becomes-code
Comment
=1+1
-foo
call before 5pm
=A1
```

What Excel does to them, opened and saved back:

- Comment =1+1: Excel runs it as a formula and writes 2. A comment starting with - (-foo) becomes #NAME?.

## Words for no value

Programs write a missing value as a word: R writes NA, SQL Server Management Studio NULL, MySQL \N, Excel #N/A. Here one such word among numbers or dates is a missing value, and the column still reads as numbers or dates. A column of text keeps the word as written: Namibia's country code is NA.

```csv #words-for-no-value
Country,Code,Population (millions),Last census
Namibia,NA,3.0,2023-09-24
Norway,NO,5.5,NA
Nepal,NP,NA,2021-11-25
Niger,NE,27.2,2012-12-01
```

The words are a setting: **Settings**, **Words for no value**. Add the ones your files use (a dash, `n.a.`) and take out any your data means as itself.
