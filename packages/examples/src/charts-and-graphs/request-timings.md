# Request timings

A mean hides a long tail. These requests mostly take tens of milliseconds, and a few take seconds. A box per endpoint shows both: the box is the middle half, the line in it the median, the dots the slow ones.

[Request timings](request-timings/request-timings.csv 'embed')

The time beside each box is its median: what most of that endpoint's requests take. Open an endpoint under the chart for its requests, one row each.

Timeouts have no duration. They show empty, not as zero, so they don't pull the times down.
