# Reading an API response

What an API sends back is rarely the table you want. The rows sit inside an envelope, objects refer to each other, and each tool writes its own wrappers. Each block below is a response as an API returns it, shown the way the page reads it: paste one of your own and it reads the same.

## Rows inside an envelope

A list endpoint that pages its results: the paging details first, the files under `items`. The envelope's fields show above the rows, the rows as a table. Sizes read as sizes and times as times, from the field names.

```json #envelope
{
	"meta": {
		"page": 1,
		"perPage": 3,
		"totalCount": 1287,
		"requestId": "req_8f2a91",
		"elapsedMs": 42
	},
	"links": {
		"self": "https://api.example.com/v1/files?page=1",
		"next": "https://api.example.com/v1/files?page=2"
	},
	"items": [
		{
			"id": "f_1",
			"name": "invoice-2026-09.pdf",
			"sizeBytes": 482113,
			"mimeType": "application/pdf",
			"updatedAt": "2026-09-30T16:02:11Z",
			"shared": true
		},
		{
			"id": "f_2",
			"name": "logo.svg",
			"sizeBytes": 5320,
			"mimeType": "image/svg+xml",
			"updatedAt": "2026-08-14T08:40:00Z",
			"shared": false
		},
		{
			"id": "f_3",
			"name": "backup.tar.gz",
			"sizeBytes": 7340032000,
			"mimeType": "application/gzip",
			"updatedAt": "2026-10-01T02:00:00Z",
			"shared": false
		}
	]
}
```

## Records keyed by their ID

Some APIs send an object instead of a list, each record under its own key: here a language and country code. Records that share their fields are a table all the same, the key its first column.

```json #keyed
{
	"cs-CZ": {
		"language": "Czech",
		"speakers": 10700000,
		"rtl": false,
		"coverage": 0.98
	},
	"de-DE": {
		"language": "German",
		"speakers": 95000000,
		"rtl": false,
		"coverage": 1
	},
	"ar-SA": {
		"language": "Arabic",
		"speakers": 274000000,
		"rtl": true,
		"coverage": 0.61
	},
	"pl-PL": {
		"language": "Polish",
		"speakers": 40000000,
		"rtl": false,
		"coverage": 0.87
	}
}
```

## Rows as arrays

A report API may send each row as an array, the first one naming the columns. The first row becomes the headings.

```json #arrays
[
	["region", "quarter", "revenue", "growthRate"],
	["EU", "Q1", 1250000, 0.042],
	["EU", "Q2", 1310000, 0.048],
	["US", "Q1", 2100000, -0.012],
	["US", "Q2", 2240000, 0.067]
]
```

## GraphQL

A GraphQL response wraps every list in a connection, `edges` of `node`s, and names each object's type in `__typename`. The page unwraps the connections into plain lists and reads `MoneyV2` prices as money. The **Showing one part of a response** example shows only the products, picked out with a `select` option. There, the path above the products, `$ › data › search › nodes`, widens the view a step at a time, and **Show only this**, in the menu of a list or object, narrows it again.

```json #graphql
{
	"data": {
		"search": {
			"totalCount": 42,
			"pageInfo": {
				"hasNextPage": true,
				"endCursor": "eyJsYXN0IjoxMH0="
			},
			"nodes": [
				{
					"__typename": "Product",
					"id": "gid://shopify/Product/7421006350130",
					"handle": "linen-tote-bag",
					"title": "Linen Tote Bag",
					"priceRange": {
						"minVariantPrice": {
							"__typename": "MoneyV2",
							"amount": "26.33",
							"currencyCode": "EUR"
						}
					},
					"collections": {
						"nodes": [
							{
								"__typename": "Collection",
								"id": "gid://shopify/Collection/400",
								"title": "Bags"
							},
							{
								"__typename": "Collection",
								"id": "gid://shopify/Collection/401",
								"title": "New in"
							}
						]
					},
					"variants": {
						"pageInfo": {
							"hasNextPage": false
						},
						"edges": [
							{
								"cursor": "eyJpIjowLCJqIjowfQ",
								"node": {
									"__typename": "ProductVariant",
									"id": "gid://shopify/ProductVariant/50000",
									"title": "Black",
									"availableForSale": true,
									"price": {
										"__typename": "MoneyV2",
										"amount": "24.00",
										"currencyCode": "EUR"
									}
								}
							},
							{
								"cursor": "eyJpIjowLCJqIjoxfQ",
								"node": {
									"__typename": "ProductVariant",
									"id": "gid://shopify/ProductVariant/50001",
									"title": "Navy",
									"availableForSale": true,
									"price": {
										"__typename": "MoneyV2",
										"amount": "29.00",
										"currencyCode": "EUR"
									}
								}
							}
						]
					}
				},
				{
					"__typename": "Product",
					"id": "gid://shopify/Product/7420996473587",
					"handle": "canvas-backpack",
					"title": "Canvas Backpack",
					"priceRange": {
						"minVariantPrice": {
							"__typename": "MoneyV2",
							"amount": "32.36",
							"currencyCode": "EUR"
						}
					},
					"collections": {
						"nodes": [
							{
								"__typename": "Collection",
								"id": "gid://shopify/Collection/400",
								"title": "Gifts"
							},
							{
								"__typename": "Collection",
								"id": "gid://shopify/Collection/401",
								"title": "Sale"
							}
						]
					},
					"variants": {
						"pageInfo": {
							"hasNextPage": false
						},
						"edges": [
							{
								"cursor": "eyJpIjoxLCJqIjowfQ",
								"node": {
									"__typename": "ProductVariant",
									"id": "gid://shopify/ProductVariant/50010",
									"title": "Black",
									"availableForSale": true,
									"price": {
										"__typename": "MoneyV2",
										"amount": "24.00",
										"currencyCode": "EUR"
									}
								}
							},
							{
								"cursor": "eyJpIjoxLCJqIjoxfQ",
								"node": {
									"__typename": "ProductVariant",
									"id": "gid://shopify/ProductVariant/50011",
									"title": "Navy",
									"availableForSale": true,
									"price": {
										"__typename": "MoneyV2",
										"amount": "29.00",
										"currencyCode": "EUR"
									}
								}
							}
						]
					}
				},
				{
					"__typename": "Product",
					"id": "gid://shopify/Product/7420986597044",
					"handle": "waxed-cotton-wallet",
					"title": "Waxed Cotton Wallet",
					"priceRange": {
						"minVariantPrice": {
							"__typename": "MoneyV2",
							"amount": "30.87",
							"currencyCode": "EUR"
						}
					},
					"collections": {
						"nodes": [
							{
								"__typename": "Collection",
								"id": "gid://shopify/Collection/400",
								"title": "Bags"
							},
							{
								"__typename": "Collection",
								"id": "gid://shopify/Collection/401",
								"title": "New in"
							}
						]
					},
					"variants": {
						"pageInfo": {
							"hasNextPage": false
						},
						"edges": [
							{
								"cursor": "eyJpIjoyLCJqIjowfQ",
								"node": {
									"__typename": "ProductVariant",
									"id": "gid://shopify/ProductVariant/50020",
									"title": "Black",
									"availableForSale": false,
									"price": {
										"__typename": "MoneyV2",
										"amount": "24.00",
										"currencyCode": "EUR"
									}
								}
							},
							{
								"cursor": "eyJpIjoyLCJqIjoxfQ",
								"node": {
									"__typename": "ProductVariant",
									"id": "gid://shopify/ProductVariant/50021",
									"title": "Navy",
									"availableForSale": true,
									"price": {
										"__typename": "MoneyV2",
										"amount": "29.00",
										"currencyCode": "EUR"
									}
								}
							}
						]
					}
				},
				{
					"__typename": "Product",
					"id": "gid://shopify/Product/7420976720501",
					"handle": "wool-beanie",
					"title": "Wool Beanie",
					"priceRange": {
						"minVariantPrice": {
							"__typename": "MoneyV2",
							"amount": "42.65",
							"currencyCode": "EUR"
						}
					},
					"collections": {
						"nodes": [
							{
								"__typename": "Collection",
								"id": "gid://shopify/Collection/400",
								"title": "Gifts"
							},
							{
								"__typename": "Collection",
								"id": "gid://shopify/Collection/401",
								"title": "Sale"
							}
						]
					},
					"variants": {
						"pageInfo": {
							"hasNextPage": false
						},
						"edges": [
							{
								"cursor": "eyJpIjozLCJqIjowfQ",
								"node": {
									"__typename": "ProductVariant",
									"id": "gid://shopify/ProductVariant/50030",
									"title": "Black",
									"availableForSale": true,
									"price": {
										"__typename": "MoneyV2",
										"amount": "24.00",
										"currencyCode": "EUR"
									}
								}
							},
							{
								"cursor": "eyJpIjozLCJqIjoxfQ",
								"node": {
									"__typename": "ProductVariant",
									"id": "gid://shopify/ProductVariant/50031",
									"title": "Navy",
									"availableForSale": true,
									"price": {
										"__typename": "MoneyV2",
										"amount": "29.00",
										"currencyCode": "EUR"
									}
								}
							}
						]
					}
				},
				{
					"__typename": "Product",
					"id": "gid://shopify/Product/7420966843958",
					"handle": "denim-apron",
					"title": "Denim Apron",
					"priceRange": {
						"minVariantPrice": {
							"__typename": "MoneyV2",
							"amount": "22.84",
							"currencyCode": "EUR"
						}
					},
					"collections": {
						"nodes": [
							{
								"__typename": "Collection",
								"id": "gid://shopify/Collection/400",
								"title": "Bags"
							},
							{
								"__typename": "Collection",
								"id": "gid://shopify/Collection/401",
								"title": "New in"
							}
						]
					},
					"variants": {
						"pageInfo": {
							"hasNextPage": false
						},
						"edges": [
							{
								"cursor": "eyJpIjo0LCJqIjowfQ",
								"node": {
									"__typename": "ProductVariant",
									"id": "gid://shopify/ProductVariant/50040",
									"title": "Black",
									"availableForSale": false,
									"price": {
										"__typename": "MoneyV2",
										"amount": "24.00",
										"currencyCode": "EUR"
									}
								}
							},
							{
								"cursor": "eyJpIjo0LCJqIjoxfQ",
								"node": {
									"__typename": "ProductVariant",
									"id": "gid://shopify/ProductVariant/50041",
									"title": "Navy",
									"availableForSale": false,
									"price": {
										"__typename": "MoneyV2",
										"amount": "29.00",
										"currencyCode": "EUR"
									}
								}
							}
						]
					}
				},
				{
					"__typename": "Product",
					"id": "gid://shopify/Product/7420956967415",
					"handle": "leather-keyring",
					"title": "Leather Keyring",
					"priceRange": {
						"minVariantPrice": {
							"__typename": "MoneyV2",
							"amount": "28.08",
							"currencyCode": "EUR"
						}
					},
					"collections": {
						"nodes": [
							{
								"__typename": "Collection",
								"id": "gid://shopify/Collection/400",
								"title": "Gifts"
							},
							{
								"__typename": "Collection",
								"id": "gid://shopify/Collection/401",
								"title": "Sale"
							}
						]
					},
					"variants": {
						"pageInfo": {
							"hasNextPage": false
						},
						"edges": [
							{
								"cursor": "eyJpIjo1LCJqIjowfQ",
								"node": {
									"__typename": "ProductVariant",
									"id": "gid://shopify/ProductVariant/50050",
									"title": "Black",
									"availableForSale": false,
									"price": {
										"__typename": "MoneyV2",
										"amount": "24.00",
										"currencyCode": "EUR"
									}
								}
							},
							{
								"cursor": "eyJpIjo1LCJqIjoxfQ",
								"node": {
									"__typename": "ProductVariant",
									"id": "gid://shopify/ProductVariant/50051",
									"title": "Navy",
									"availableForSale": true,
									"price": {
										"__typename": "MoneyV2",
										"amount": "29.00",
										"currencyCode": "EUR"
									}
								}
							}
						]
					}
				}
			]
		}
	},
	"extensions": {
		"context": {
			"country": "SK",
			"language": "EN"
		},
		"cost": {
			"requestedQueryCost": 26
		}
	}
}
```

## Objects that refer to each other

.NET's `ReferenceHandler.Preserve` writes each object once with an `$id`, and every repeat of it as `{"$ref": "3"}`. The `$values` wrappers become plain lists, and each reference opens the customer it names.

```json #dotnet
{
	"$id": "1",
	"customers": {
		"$id": "2",
		"$values": [
			{
				"$id": "3",
				"id": 7,
				"name": "Ann Novak",
				"city": "Prague"
			},
			{
				"$id": "4",
				"id": 8,
				"name": "Bob Smith",
				"city": "Vienna"
			}
		]
	},
	"orders": {
		"$id": "5",
		"$values": [
			{
				"$id": "6",
				"id": 1001,
				"total": 120.5,
				"currency": "EUR",
				"customer": {
					"$ref": "3"
				}
			},
			{
				"$id": "7",
				"id": 1002,
				"total": 89,
				"currency": "EUR",
				"customer": {
					"$ref": "4"
				}
			},
			{
				"$id": "8",
				"id": 1003,
				"total": 15.99,
				"currency": "EUR",
				"customer": {
					"$ref": "3"
				}
			}
		]
	}
}
```

An OpenAPI description refers to its parts with JSON Pointers, such as `#/components/schemas/Pet`. Each opens what it points at, within the block. A pointer to a part that isn't there says so.

```json #openapi
{
	"openapi": "3.1.0",
	"info": {
		"title": "Pet shop",
		"version": "1.0.0"
	},
	"paths": {
		"/pets": {
			"get": {
				"summary": "List pets",
				"parameters": [
					{
						"$ref": "#/components/parameters/Limit"
					}
				],
				"responses": {
					"200": {
						"description": "OK",
						"content": {
							"application/json": {
								"schema": {
									"type": "array",
									"items": {
										"$ref": "#/components/schemas/Pet"
									}
								}
							}
						}
					},
					"default": {
						"$ref": "#/components/responses/Problem"
					}
				}
			}
		},
		"/pets/{id}": {
			"get": {
				"summary": "Get a pet",
				"responses": {
					"200": {
						"description": "OK",
						"content": {
							"application/json": {
								"schema": {
									"$ref": "#/components/schemas/Pet",
									"description": "The pet, with its owner"
								}
							}
						}
					},
					"404": {
						"$ref": "#/components/responses/NotFound"
					}
				}
			}
		}
	},
	"components": {
		"schemas": {
			"Pet": {
				"type": "object",
				"required": ["id", "name"],
				"properties": {
					"id": {
						"type": "integer"
					},
					"name": {
						"type": "string"
					},
					"owner": {
						"$ref": "#/components/schemas/Owner"
					}
				}
			},
			"Owner": {
				"type": "object",
				"properties": {
					"name": {
						"type": "string"
					},
					"pets": {
						"type": "array",
						"items": {
							"$ref": "#/components/schemas/Pet"
						}
					}
				}
			}
		},
		"parameters": {
			"Limit": {
				"name": "limit",
				"in": "query",
				"schema": {
					"type": "integer",
					"maximum": 100
				}
			}
		},
		"responses": {
			"Problem": {
				"description": "Something went wrong"
			}
		}
	}
}
```

A web page's structured data, JSON-LD as SEO plugins write it, names its nodes by `@id` and links them the same way. Each link opens the node it names; an address outside the page stays a link.

```json #json-ld
{
	"@context": "https://schema.org",
	"@graph": [
		{
			"@type": "Organization",
			"@id": "https://shop.example.com/#organization",
			"name": "Stillwater Home",
			"url": "https://shop.example.com/",
			"logo": {
				"@type": "ImageObject",
				"@id": "https://shop.example.com/#logo",
				"url": "https://shop.example.com/static/logo.png",
				"width": 512,
				"height": 512
			},
			"sameAs": [
				"https://www.facebook.com/stillwaterhome",
				"https://www.instagram.com/stillwaterhome"
			]
		},
		{
			"@type": "WebSite",
			"@id": "https://shop.example.com/#website",
			"url": "https://shop.example.com/",
			"name": "Stillwater Home",
			"publisher": {
				"@id": "https://shop.example.com/#organization"
			},
			"inLanguage": "en-US"
		},
		{
			"@type": "WebPage",
			"@id": "https://shop.example.com/kettles/stillwater-1-7l/",
			"url": "https://shop.example.com/kettles/stillwater-1-7l/",
			"name": "Stillwater electric kettle 1.7 l",
			"isPartOf": {
				"@id": "https://shop.example.com/#website"
			},
			"breadcrumb": {
				"@id": "https://shop.example.com/kettles/stillwater-1-7l/#breadcrumb"
			},
			"mainEntity": {
				"@id": "https://shop.example.com/kettles/stillwater-1-7l/#product"
			},
			"datePublished": "2025-03-02T09:14:00+00:00",
			"dateModified": "2026-10-21T16:40:12+00:00"
		},
		{
			"@type": "BreadcrumbList",
			"@id": "https://shop.example.com/kettles/stillwater-1-7l/#breadcrumb",
			"itemListElement": [
				{
					"@type": "ListItem",
					"position": 1,
					"name": "Home",
					"item": "https://shop.example.com/"
				},
				{
					"@type": "ListItem",
					"position": 2,
					"name": "Kettles",
					"item": "https://shop.example.com/kettles/"
				},
				{
					"@type": "ListItem",
					"position": 3,
					"name": "Stillwater electric kettle 1.7 l",
					"item": "https://shop.example.com/kettles/stillwater-1-7l/"
				}
			]
		},
		{
			"@type": "Product",
			"@id": "https://shop.example.com/kettles/stillwater-1-7l/#product",
			"name": "Stillwater electric kettle 1.7 l",
			"sku": "SW-KT-170",
			"gtin13": "8590000123457",
			"brand": {
				"@id": "https://shop.example.com/#organization"
			},
			"image": ["https://shop.example.com/static/kettles/sw-170-front.jpg"],
			"offers": {
				"@type": "Offer",
				"price": "49.90",
				"priceCurrency": "USD",
				"availability": "https://schema.org/InStock",
				"itemCondition": "https://schema.org/NewCondition",
				"seller": {
					"@id": "https://shop.example.com/#organization"
				},
				"shippingDetails": {
					"@type": "OfferShippingDetails",
					"deliveryTime": {
						"@type": "ShippingDeliveryTime",
						"handlingTime": {
							"@type": "QuantitativeValue",
							"minValue": 0,
							"maxValue": 1,
							"unitCode": "DAY"
						}
					}
				}
			},
			"aggregateRating": {
				"@type": "AggregateRating",
				"ratingValue": "4.7",
				"reviewCount": 3
			},
			"review": [
				{
					"@type": "Review",
					"author": {
						"@type": "Person",
						"name": "Ann Novak"
					},
					"reviewRating": {
						"@type": "Rating",
						"ratingValue": 5
					},
					"reviewBody": "Boils fast and stays quiet."
				},
				{
					"@type": "Review",
					"author": {
						"@type": "Person",
						"name": "Bob Smith"
					},
					"reviewRating": {
						"@type": "Rating",
						"ratingValue": 4
					},
					"reviewBody": "Good kettle, the lid is a bit stiff."
				},
				{
					"@type": "Review",
					"author": {
						"@type": "Person",
						"name": "Eva Horvat"
					},
					"reviewRating": {
						"@type": "Rating",
						"ratingValue": 5
					},
					"reviewBody": "Third one we bought, for the office."
				}
			]
		}
	]
}
```
