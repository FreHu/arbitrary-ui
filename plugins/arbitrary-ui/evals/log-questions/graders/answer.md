---
type: llm
---

PASS if the reply says no request failed with a 5xx status code (it may add that some lines are errors or timeouts without a status code), and gives /api/pay as the slowest endpoint at about 579 ms (anything from 570 to 590 ms) when every line with a responseTime is counted. It may also give other breakdowns, such as the slowest endpoint among completed requests only.
FAIL if it gives any number of 5xx responses above zero, or never names /api/pay at 570 to 590 ms as the slowest over all lines that have a responseTime.
