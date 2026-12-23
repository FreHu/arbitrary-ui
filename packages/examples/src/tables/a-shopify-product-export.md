# A Shopify product export

A made-up shop's products, in the format Shopify documents for its product export. Each variant has a row, and so has each extra photo. A product's title is on its first row only.

Excel 16 opened a CSV file with some of this export's codes and saved it again, with nothing typed in between:

| In the file     | After Excel |
| --------------- | ----------- |
| `2000000101309` | `2E+12`     |
| `00412`         | `412`       |
| `1E3`           | `1.00E+03`  |
| `MAR-2`         | `2-Mar`     |
| `3-4`           | `4-Mar`     |

Here they show as written, and stay so when you change a price.

## Change a price

Press E to turn on **Edit**, click a price, type another, and press Enter. Only those characters change in the file.

```csv #products
Title,URL handle,Description,Vendor,Product category,Type,Tags,Published on online store,Status,SKU,Barcodes,Option1 name,Option1 value,Option1 LinkedTo,Option2 name,Option2 value,Option2 LinkedTo,Option3 name,Option3 value,Option3 LinkedTo,Price,Compare-at price,Cost per item,Charge tax,Inventory tracker,Inventory quantity,Continue selling when out of stock,Weight value (grams),Weight unit for display,Requires shipping,Fulfillment service,Product image URL,Image position,Image alt text,Variant image URL,Gift card,SEO title,SEO description,Google Shopping / Google Product Category,Google Shopping / Gender,Google Shopping / Age Group,Google Shopping / MPN,Google Shopping / Condition,Google Shopping / Custom Product,Material (product.metafields.custom.material),Included / Czechia,Price / International,Compare-at price / International,Included / International
Crème Brûlée Candle,creme-brulee-candle,"Soy wax, <strong>40 h</strong> burn.
Poured by hand.",Kiln & Wick,Home & Garden > Decor > Home Fragrances > Candles,Candles,,true,active,1E2,2000000101309,Size,200 g,,,,,,,,14.90,,5.96,true,shopify,17,deny,380,g,true,manual,https://example.com/creme-brulee-candle-1.jpg,1,"Crème Brûlée Candle, photo 1",,false,Crème Brûlée Candle,,,,,,new,false,soy wax,true,,,true
,creme-brulee-candle,,,,,,,,1E3,0200000111434,,400 g,,,,,,,,22.90,,9.16,true,shopify,24,deny,690,g,true,manual,https://example.com/creme-brulee-candle-2.jpg,2,"Crème Brûlée Candle, photo 2",,,,,,,,,,,,,,,
,creme-brulee-candle,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,https://example.com/creme-brulee-candle-3.jpg,3,"Crème Brûlée Candle, photo 3",,,,,,,,,,,,,,,
"Marinière Tee, Kids",mariniere-tee-kids,"Striped cotton jersey. ""Roomy"" fit.",Little Harbour,Apparel & Accessories > Clothing > Clothing Tops > T-Shirts,T-shirts,,true,active,MAR-1,2000000202600,Age,3-4,,,,,,,,19.50,,7.80,true,shopify,34,deny,120,g,true,manual,https://example.com/mariniere-tee-kids-1.jpg,1,"Marinière Tee, Kids, photo 1",,false,"Marinière Tee, Kids",,,,,,new,false,cotton,true,,,true
,mariniere-tee-kids,,,,,,,,MAR-2,0200000212735,,5-6,,,,,,,,19.50,,7.80,true,shopify,41,deny,120,g,true,manual,https://example.com/mariniere-tee-kids-2.jpg,2,"Marinière Tee, Kids, photo 2",,,,,,,,,,,,,,,
,mariniere-tee-kids,,,,,,,,MAR-3,2000000222868,,10-12,,,,,,,,19.50,,7.80,true,shopify,48,deny,120,g,true,manual,,,,,,,,,,,,,,,,,,
Žilina Wool Scarf,zilina-wool-scarf,"100% merino, 180 × 30 cm",Horal Mill,Apparel & Accessories > Clothing Accessories > Scarves & Shawls > Scarves,Scarves,,true,active,00412,2000000303901,Color,Écru,,,,,,,,39.50,,15.80,true,shopify,51,deny,180,g,true,manual,https://example.com/zilina-wool-scarf-1.jpg,1,"Žilina Wool Scarf, photo 1",,false,Žilina Wool Scarf,,,,,,new,false,merino wool,true,,,true
,zilina-wool-scarf,,,,,,,,00413,0200000314033,,Rosé,,,,,,,,39.50,,15.80,true,shopify,58,deny,180,g,true,manual,https://example.com/zilina-wool-scarf-2.jpg,2,"Žilina Wool Scarf, photo 2",,,,,,,,,,,,,,,
,zilina-wool-scarf,,,,,,,,00414,2000000324166,,Moss,,,,,,,,39.50,,15.80,true,shopify,5,deny,180,g,true,manual,https://example.com/zilina-wool-scarf-3.jpg,3,"Žilina Wool Scarf, photo 3",,,,,,,,,,,,,,,
,zilina-wool-scarf,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,https://example.com/zilina-wool-scarf-4.jpg,4,"Žilina Wool Scarf, photo 4",,,,,,,,,,,,,,,
Notebook A5,notebook-a5,"Dotted, 96 pages, opens flat",Plain Paper Co.,Office Supplies > General Office Supplies > Paper Products > Notebooks & Notepads,Stationery,,true,active,00520,2000000405209,Title,Default Title,,,,,,,,6.50,,2.60,true,shopify,8,deny,210,g,true,manual,https://example.com/notebook-a5-1.jpg,1,"Notebook A5, photo 1",,false,Notebook A5,,,,,,new,false,recycled paper,true,,,true
,notebook-a5,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,https://example.com/notebook-a5-2.jpg,2,"Notebook A5, photo 2",,,,,,,,,,,,,,,
,notebook-a5,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,https://example.com/notebook-a5-3.jpg,3,"Notebook A5, photo 3",,,,,,,,,,,,,,,
Café au Lait Bowl,cafe-au-lait-bowl,"<p>Stoneware, glazed inside.</p><p>Dishwasher safe.</p>",Kiln & Wick,Home & Garden > Kitchen & Dining > Tableware > Dinnerware > Bowls,Tableware,,true,active,2E1,2000000506500,Size,Small,,,,,,,,16.00,,6.40,true,shopify,25,deny,340,g,true,manual,https://example.com/cafe-au-lait-bowl-1.jpg,1,"Café au Lait Bowl, photo 1",,false,Café au Lait Bowl,,,,,,new,false,stoneware,true,,,true
,cafe-au-lait-bowl,,,,,,,,2E2,0200000516635,,Large,,,,,,,,21.00,,8.40,true,shopify,32,deny,520,g,true,manual,,,,,,,,,,,,,,,,,,
Brass Hook,brass-hook,"Solid brass, screws included",Horal Mill,"Hardware > Hardware Accessories > Hooks, Buckles & Fasteners",Hardware,,true,active,03-04,2000000607801,"Screw size, in",1/2,,,,,,,,8.40,,3.36,true,shopify,42,deny,65,g,true,manual,https://example.com/brass-hook-1.jpg,1,"Brass Hook, photo 1",,false,Brass Hook,,,,,,new,false,brass,true,,,true
,brass-hook,,,,,,,,03-05,0200000617936,,3/4,,,,,,,,8.40,,3.36,true,shopify,49,deny,65,g,true,manual,https://example.com/brass-hook-2.jpg,2,"Brass Hook, photo 2",,,,,,,,,,,,,,,
Linen Tea Towel,linen-tea-towel,"45 × 70 cm, with a loop",Horal Mill,Home & Garden > Linens & Bedding > Kitchen Linens > Tea Towels,Textiles,,true,active,00730,2000000709109,Color,Natural,,,,,,,,12.00,,4.80,true,shopify,59,deny,90,g,true,manual,https://example.com/linen-tea-towel-1.jpg,1,"Linen Tea Towel, photo 1",,false,Linen Tea Towel,,,,,,new,false,linen,true,,,true
,linen-tea-towel,,,,,,,,00731,0200000719234,,Sage,,,,,,,,12.00,,4.80,true,shopify,6,deny,90,g,true,manual,https://example.com/linen-tea-towel-2.jpg,2,"Linen Tea Towel, photo 2",,,,,,,,,,,,,,,
,linen-tea-towel,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,https://example.com/linen-tea-towel-3.jpg,3,"Linen Tea Towel, photo 3",,,,,,,,,,,,,,,
USB-C Cable,usb-c-cable,"Up to 100 W, braided",Plain Paper Co.,Electronics > Electronics Accessories > Cables > Data Transfer Cables,Cables,,true,active,5E1,2000000810409,Length,0.5 m,,,,,,,,9.00,,3.60,true,shopify,16,deny,45,g,true,manual,https://example.com/usb-c-cable-1.jpg,1,"USB-C Cable, photo 1",,false,USB-C Cable,,,,,,new,false,nylon,true,,,true
,usb-c-cable,,,,,,,,5E2,0200000820534,,1 m,,,,,,,,9.00,,3.60,true,shopify,23,deny,45,g,true,manual,,,,,,,,,,,,,,,,,,
```

## The export a week later

One price went up, and a product was added at the top. The items are matched by their SKU. The photo rows have none, so they are matched by what they hold.

[Two exports compared](a-shopify-product-export/two-exports.json 'embed')

To compare two exports of your own, open both files together.
