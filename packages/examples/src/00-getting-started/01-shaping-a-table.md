# Shaping a table

An online shop's export, eight orders. Each carries its customer, its lines and its payment as objects inside it, the way an API or a document database returns them. Most tools either show that as text or flatten it into dozens of columns. Here it is a table whose nested parts open where they are.

## As it comes

Click a customer or a list of lines to open it in place. What you'd look for first, who ordered and how much, is one click deep in every row.

```json
[
  {
    "orderNumber": "ORD-5000",
    "placedAt": "2026-04-13T18:28:47.376Z",
    "status": "delivered",
    "customer": {
      "id": 7192,
      "name": "Ann Novak",
      "email": "ann.novak@example.com",
      "tier": "silver",
      "address": {
        "street": "25 Main St",
        "city": "Brno",
        "country": "CZ"
      }
    },
    "lineItems": [
      {
        "sku": "RS-3001",
        "name": "Running Shoes",
        "quantity": 3,
        "unitPrice": 129,
        "total": 387
      }
    ],
    "payment": {
      "method": "card",
      "status": "captured",
      "currency": "EUR",
      "amount": 387,
      "card": {
        "brand": "visa",
        "last4": "4531"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-04-13T18:28:47.376Z"
      },
      {
        "status": "paid",
        "at": "2026-04-15T06:28:47.376Z"
      }
    ],
    "notes": []
  },
  {
    "orderNumber": "ORD-5001",
    "placedAt": "2026-05-25T05:19:18.928Z",
    "status": "refunded",
    "customer": {
      "id": 7655,
      "name": "Dan Smith",
      "email": "dan.smith@example.com",
      "tier": "gold",
      "address": {
        "street": "5 Main St",
        "city": "Brno",
        "country": "DE"
      }
    },
    "lineItems": [
      {
        "sku": "WB-4001",
        "name": "Water Bottle",
        "quantity": 1,
        "unitPrice": 34.99,
        "total": 34.99
      },
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 1,
        "unitPrice": 149.99,
        "total": 149.99
      },
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 1,
        "unitPrice": 24.99,
        "total": 24.99
      }
    ],
    "payment": {
      "method": "card",
      "status": "refunded",
      "currency": "EUR",
      "amount": 209.97,
      "card": {
        "brand": "visa",
        "last4": "8735"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-05-25T05:19:18.928Z"
      },
      {
        "status": "paid",
        "at": "2026-05-26T17:19:18.928Z"
      },
      {
        "status": "shipped",
        "at": "2026-05-28T05:19:18.928Z"
      },
      {
        "status": "delivered",
        "at": "2026-05-29T17:19:18.928Z"
      }
    ],
    "notes": [
      "Leave at the door"
    ]
  },
  {
    "orderNumber": "ORD-5002",
    "placedAt": "2026-07-02T14:49:14.009Z",
    "status": "paid",
    "customer": {
      "id": 7683,
      "name": "Hugo Svoboda",
      "email": "hugo.svoboda@example.com",
      "tier": "bronze",
      "address": {
        "street": "4 Main St",
        "city": "Berlin",
        "country": "CZ"
      }
    },
    "lineItems": [
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 2,
        "unitPrice": 149.99,
        "total": 299.98
      },
      {
        "sku": "RS-3001",
        "name": "Running Shoes",
        "quantity": 2,
        "unitPrice": 129,
        "total": 258
      },
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 1,
        "unitPrice": 24.99,
        "total": 24.99
      }
    ],
    "payment": {
      "method": "bank transfer",
      "status": "captured",
      "currency": "USD",
      "amount": 582.97,
      "card": {
        "brand": "visa",
        "last4": "9953"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-07-02T14:49:14.009Z"
      },
      {
        "status": "paid",
        "at": "2026-07-04T02:49:14.009Z"
      }
    ],
    "notes": [
      "Leave at the door"
    ]
  },
  {
    "orderNumber": "ORD-5003",
    "placedAt": "2026-04-30T06:08:49.506Z",
    "status": "shipped",
    "customer": {
      "id": 7134,
      "name": "Ann Smith",
      "email": "ann.smith@example.com",
      "tier": "bronze",
      "address": {
        "street": "63 Main St",
        "city": "Oslo",
        "country": "CZ"
      }
    },
    "lineItems": [
      {
        "sku": "WB-4001",
        "name": "Water Bottle",
        "quantity": 2,
        "unitPrice": 34.99,
        "total": 69.98
      },
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 2,
        "unitPrice": 149.99,
        "total": 299.98
      }
    ],
    "payment": {
      "method": "card",
      "status": "captured",
      "currency": "EUR",
      "amount": 369.96,
      "card": {
        "brand": "visa",
        "last4": "8173"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-04-30T06:08:49.506Z"
      },
      {
        "status": "paid",
        "at": "2026-05-01T18:08:49.506Z"
      },
      {
        "status": "shipped",
        "at": "2026-05-03T06:08:49.506Z"
      }
    ],
    "notes": [
      "Leave at the door"
    ]
  },
  {
    "orderNumber": "ORD-5004",
    "placedAt": "2026-07-02T05:59:58.448Z",
    "status": "refunded",
    "customer": {
      "id": 7546,
      "name": "Jan Müller",
      "email": "jan.muller@example.com",
      "tier": "bronze",
      "address": {
        "street": "10 Main St",
        "city": "Berlin",
        "country": "CZ"
      }
    },
    "lineItems": [
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 2,
        "unitPrice": 149.99,
        "total": 299.98
      },
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 1,
        "unitPrice": 24.99,
        "total": 24.99
      },
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 3,
        "unitPrice": 24.99,
        "total": 74.97
      },
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 3,
        "unitPrice": 24.99,
        "total": 74.97
      }
    ],
    "payment": {
      "method": "card",
      "status": "refunded",
      "currency": "USD",
      "amount": 474.91,
      "card": {
        "brand": "visa",
        "last4": "6993"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-07-02T05:59:58.448Z"
      },
      {
        "status": "paid",
        "at": "2026-07-03T17:59:58.448Z"
      }
    ],
    "notes": []
  },
  {
    "orderNumber": "ORD-5005",
    "placedAt": "2026-05-25T00:36:42.137Z",
    "status": "paid",
    "customer": {
      "id": 7054,
      "name": "Dan Berg",
      "email": "dan.berg@example.com",
      "tier": "bronze",
      "address": {
        "street": "53 Main St",
        "city": "Lisbon",
        "country": "CZ"
      }
    },
    "lineItems": [
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 3,
        "unitPrice": 149.99,
        "total": 449.97
      },
      {
        "sku": "RS-3001",
        "name": "Running Shoes",
        "quantity": 3,
        "unitPrice": 129,
        "total": 387
      },
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 2,
        "unitPrice": 149.99,
        "total": 299.98
      }
    ],
    "payment": {
      "method": "card",
      "status": "captured",
      "currency": "EUR",
      "amount": 1136.95,
      "card": {
        "brand": "mastercard",
        "last4": "4762"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-05-25T00:36:42.137Z"
      },
      {
        "status": "paid",
        "at": "2026-05-26T12:36:42.137Z"
      }
    ],
    "notes": []
  },
  {
    "orderNumber": "ORD-5006",
    "placedAt": "2026-06-01T19:34:35.511Z",
    "status": "shipped",
    "customer": {
      "id": 7235,
      "name": "Filip Smith",
      "email": "filip.smith@example.com",
      "tier": "bronze",
      "address": {
        "street": "45 Main St",
        "city": "Vienna",
        "country": "AT"
      }
    },
    "lineItems": [
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 2,
        "unitPrice": 24.99,
        "total": 49.98
      },
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 1,
        "unitPrice": 149.99,
        "total": 149.99
      },
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 2,
        "unitPrice": 24.99,
        "total": 49.98
      }
    ],
    "payment": {
      "method": "bank transfer",
      "status": "captured",
      "currency": "EUR",
      "amount": 249.95,
      "card": {
        "brand": "mastercard",
        "last4": "7762"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-06-01T19:34:35.511Z"
      },
      {
        "status": "paid",
        "at": "2026-06-03T07:34:35.511Z"
      },
      {
        "status": "shipped",
        "at": "2026-06-04T19:34:35.511Z"
      }
    ],
    "notes": [
      "Leave at the door"
    ]
  },
  {
    "orderNumber": "ORD-5007",
    "placedAt": "2026-07-18T21:58:39.265Z",
    "status": "refunded",
    "customer": {
      "id": 7085,
      "name": "Eva Müller",
      "email": "eva.muller@example.com",
      "tier": "gold",
      "address": {
        "street": "77 Main St",
        "city": "Prague",
        "country": "CZ"
      }
    },
    "lineItems": [
      {
        "sku": "RS-3001",
        "name": "Running Shoes",
        "quantity": 1,
        "unitPrice": 129,
        "total": 129
      },
      {
        "sku": "MK-7001",
        "name": "Mechanical Keyboard",
        "quantity": 1,
        "unitPrice": 159.99,
        "total": 159.99
      }
    ],
    "payment": {
      "method": "card",
      "status": "refunded",
      "currency": "EUR",
      "amount": 288.99,
      "card": {
        "brand": "mastercard",
        "last4": "2210"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-07-18T21:58:39.265Z"
      },
      {
        "status": "paid",
        "at": "2026-07-20T09:58:39.265Z"
      },
      {
        "status": "shipped",
        "at": "2026-07-21T21:58:39.265Z"
      },
      {
        "status": "delivered",
        "at": "2026-07-23T09:58:39.265Z"
      }
    ],
    "notes": []
  }
]
```

## Arranged

The same orders, arranged with a few clicks, each saved to the hints beside this file:

- **The order number is pinned**: right-click its heading, **Pin left**. It stays at the edge while the table scrolls sideways.
- **The customer's name and e-mail are columns**: right-click the Customer heading and pick them under **Pull up**. They sit beside the customer, marked as pulled up; the customer still opens whole.
- **The order's subtotal is a column**, Line Items · Σ Total: under the Line Items heading's **Pull up**, the lines' totals summed, marked as calculated. Nothing in the file holds that number.
- **The e-mail is masked**: the one step that is a hint written by hand, `"mask": "ends"` on `customer.email`. It shows only its end, and so does everything made from this page: search, copies, exports.

```json #arranged
[
  {
    "orderNumber": "ORD-5000",
    "placedAt": "2026-04-13T18:28:47.376Z",
    "status": "delivered",
    "customer": {
      "id": 7192,
      "name": "Ann Novak",
      "email": "ann.novak@example.com",
      "tier": "silver",
      "address": {
        "street": "25 Main St",
        "city": "Brno",
        "country": "CZ"
      }
    },
    "lineItems": [
      {
        "sku": "RS-3001",
        "name": "Running Shoes",
        "quantity": 3,
        "unitPrice": 129,
        "total": 387
      }
    ],
    "payment": {
      "method": "card",
      "status": "captured",
      "currency": "EUR",
      "amount": 387,
      "card": {
        "brand": "visa",
        "last4": "4531"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-04-13T18:28:47.376Z"
      },
      {
        "status": "paid",
        "at": "2026-04-15T06:28:47.376Z"
      }
    ],
    "notes": []
  },
  {
    "orderNumber": "ORD-5001",
    "placedAt": "2026-05-25T05:19:18.928Z",
    "status": "refunded",
    "customer": {
      "id": 7655,
      "name": "Dan Smith",
      "email": "dan.smith@example.com",
      "tier": "gold",
      "address": {
        "street": "5 Main St",
        "city": "Brno",
        "country": "DE"
      }
    },
    "lineItems": [
      {
        "sku": "WB-4001",
        "name": "Water Bottle",
        "quantity": 1,
        "unitPrice": 34.99,
        "total": 34.99
      },
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 1,
        "unitPrice": 149.99,
        "total": 149.99
      },
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 1,
        "unitPrice": 24.99,
        "total": 24.99
      }
    ],
    "payment": {
      "method": "card",
      "status": "refunded",
      "currency": "EUR",
      "amount": 209.97,
      "card": {
        "brand": "visa",
        "last4": "8735"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-05-25T05:19:18.928Z"
      },
      {
        "status": "paid",
        "at": "2026-05-26T17:19:18.928Z"
      },
      {
        "status": "shipped",
        "at": "2026-05-28T05:19:18.928Z"
      },
      {
        "status": "delivered",
        "at": "2026-05-29T17:19:18.928Z"
      }
    ],
    "notes": [
      "Leave at the door"
    ]
  },
  {
    "orderNumber": "ORD-5002",
    "placedAt": "2026-07-02T14:49:14.009Z",
    "status": "paid",
    "customer": {
      "id": 7683,
      "name": "Hugo Svoboda",
      "email": "hugo.svoboda@example.com",
      "tier": "bronze",
      "address": {
        "street": "4 Main St",
        "city": "Berlin",
        "country": "CZ"
      }
    },
    "lineItems": [
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 2,
        "unitPrice": 149.99,
        "total": 299.98
      },
      {
        "sku": "RS-3001",
        "name": "Running Shoes",
        "quantity": 2,
        "unitPrice": 129,
        "total": 258
      },
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 1,
        "unitPrice": 24.99,
        "total": 24.99
      }
    ],
    "payment": {
      "method": "bank transfer",
      "status": "captured",
      "currency": "USD",
      "amount": 582.97,
      "card": {
        "brand": "visa",
        "last4": "9953"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-07-02T14:49:14.009Z"
      },
      {
        "status": "paid",
        "at": "2026-07-04T02:49:14.009Z"
      }
    ],
    "notes": [
      "Leave at the door"
    ]
  },
  {
    "orderNumber": "ORD-5003",
    "placedAt": "2026-04-30T06:08:49.506Z",
    "status": "shipped",
    "customer": {
      "id": 7134,
      "name": "Ann Smith",
      "email": "ann.smith@example.com",
      "tier": "bronze",
      "address": {
        "street": "63 Main St",
        "city": "Oslo",
        "country": "CZ"
      }
    },
    "lineItems": [
      {
        "sku": "WB-4001",
        "name": "Water Bottle",
        "quantity": 2,
        "unitPrice": 34.99,
        "total": 69.98
      },
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 2,
        "unitPrice": 149.99,
        "total": 299.98
      }
    ],
    "payment": {
      "method": "card",
      "status": "captured",
      "currency": "EUR",
      "amount": 369.96,
      "card": {
        "brand": "visa",
        "last4": "8173"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-04-30T06:08:49.506Z"
      },
      {
        "status": "paid",
        "at": "2026-05-01T18:08:49.506Z"
      },
      {
        "status": "shipped",
        "at": "2026-05-03T06:08:49.506Z"
      }
    ],
    "notes": [
      "Leave at the door"
    ]
  },
  {
    "orderNumber": "ORD-5004",
    "placedAt": "2026-07-02T05:59:58.448Z",
    "status": "refunded",
    "customer": {
      "id": 7546,
      "name": "Jan Müller",
      "email": "jan.muller@example.com",
      "tier": "bronze",
      "address": {
        "street": "10 Main St",
        "city": "Berlin",
        "country": "CZ"
      }
    },
    "lineItems": [
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 2,
        "unitPrice": 149.99,
        "total": 299.98
      },
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 1,
        "unitPrice": 24.99,
        "total": 24.99
      },
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 3,
        "unitPrice": 24.99,
        "total": 74.97
      },
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 3,
        "unitPrice": 24.99,
        "total": 74.97
      }
    ],
    "payment": {
      "method": "card",
      "status": "refunded",
      "currency": "USD",
      "amount": 474.91,
      "card": {
        "brand": "visa",
        "last4": "6993"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-07-02T05:59:58.448Z"
      },
      {
        "status": "paid",
        "at": "2026-07-03T17:59:58.448Z"
      }
    ],
    "notes": []
  },
  {
    "orderNumber": "ORD-5005",
    "placedAt": "2026-05-25T00:36:42.137Z",
    "status": "paid",
    "customer": {
      "id": 7054,
      "name": "Dan Berg",
      "email": "dan.berg@example.com",
      "tier": "bronze",
      "address": {
        "street": "53 Main St",
        "city": "Lisbon",
        "country": "CZ"
      }
    },
    "lineItems": [
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 3,
        "unitPrice": 149.99,
        "total": 449.97
      },
      {
        "sku": "RS-3001",
        "name": "Running Shoes",
        "quantity": 3,
        "unitPrice": 129,
        "total": 387
      },
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 2,
        "unitPrice": 149.99,
        "total": 299.98
      }
    ],
    "payment": {
      "method": "card",
      "status": "captured",
      "currency": "EUR",
      "amount": 1136.95,
      "card": {
        "brand": "mastercard",
        "last4": "4762"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-05-25T00:36:42.137Z"
      },
      {
        "status": "paid",
        "at": "2026-05-26T12:36:42.137Z"
      }
    ],
    "notes": []
  },
  {
    "orderNumber": "ORD-5006",
    "placedAt": "2026-06-01T19:34:35.511Z",
    "status": "shipped",
    "customer": {
      "id": 7235,
      "name": "Filip Smith",
      "email": "filip.smith@example.com",
      "tier": "bronze",
      "address": {
        "street": "45 Main St",
        "city": "Vienna",
        "country": "AT"
      }
    },
    "lineItems": [
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 2,
        "unitPrice": 24.99,
        "total": 49.98
      },
      {
        "sku": "WH-1001",
        "name": "Wireless Headphones",
        "quantity": 1,
        "unitPrice": 149.99,
        "total": 149.99
      },
      {
        "sku": "CF-2001",
        "name": "Organic Coffee Beans",
        "quantity": 2,
        "unitPrice": 24.99,
        "total": 49.98
      }
    ],
    "payment": {
      "method": "bank transfer",
      "status": "captured",
      "currency": "EUR",
      "amount": 249.95,
      "card": {
        "brand": "mastercard",
        "last4": "7762"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-06-01T19:34:35.511Z"
      },
      {
        "status": "paid",
        "at": "2026-06-03T07:34:35.511Z"
      },
      {
        "status": "shipped",
        "at": "2026-06-04T19:34:35.511Z"
      }
    ],
    "notes": [
      "Leave at the door"
    ]
  },
  {
    "orderNumber": "ORD-5007",
    "placedAt": "2026-07-18T21:58:39.265Z",
    "status": "refunded",
    "customer": {
      "id": 7085,
      "name": "Eva Müller",
      "email": "eva.muller@example.com",
      "tier": "gold",
      "address": {
        "street": "77 Main St",
        "city": "Prague",
        "country": "CZ"
      }
    },
    "lineItems": [
      {
        "sku": "RS-3001",
        "name": "Running Shoes",
        "quantity": 1,
        "unitPrice": 129,
        "total": 129
      },
      {
        "sku": "MK-7001",
        "name": "Mechanical Keyboard",
        "quantity": 1,
        "unitPrice": 159.99,
        "total": 159.99
      }
    ],
    "payment": {
      "method": "card",
      "status": "refunded",
      "currency": "EUR",
      "amount": 288.99,
      "card": {
        "brand": "mastercard",
        "last4": "2210"
      }
    },
    "history": [
      {
        "status": "pending",
        "at": "2026-07-18T21:58:39.265Z"
      },
      {
        "status": "paid",
        "at": "2026-07-20T09:58:39.265Z"
      },
      {
        "status": "shipped",
        "at": "2026-07-21T21:58:39.265Z"
      },
      {
        "status": "delivered",
        "at": "2026-07-23T09:58:39.265Z"
      }
    ],
    "notes": []
  }
]
```

## Taking it along

**Export**, at the top right, takes it out of the app in the shape you see:

- **A page** (`.html`): this table as it is here, pinned, pulled up and masked, still sorting and filtering, for someone without the app. It opens offline; the e-mail is masked inside it too, not just hidden.
- **A PDF**: the rows and totals shown, for paper or a message.
- **The data with the added columns**: a copy of the file where the pulled-up name, e-mail and subtotal are real fields of each order, for a spreadsheet or a database import that can't read the nesting. In the file's own format, masks included. `arbitrary-ui add-fields` writes the same from a terminal.
- **The files, to keep working on**: the data with its hints, zipped, for someone who will open it here and keep arranging.
