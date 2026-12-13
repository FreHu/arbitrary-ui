---
type: llm
---

PASS if the reply says the real change is the quantity of the line with SKU B, from 2 to 3. It may also mention B's price moving from 5 to 5.001, and it may mention the request id and the order of lines or tags as noise that doesn't count.
FAIL if it presents the new request id, or the different order of the lines or the tags, as a real change, or if it misses B's quantity.
