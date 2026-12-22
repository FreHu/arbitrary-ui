// Checks a document against its JSON Schema off the page's main thread: 100k rows take about
// half a second, too long to hold the page; telling which form 100k values under a `oneOf` take,
// about a third of one more. Imports no UI, so the inline bundle stays small.
import { serve } from './worker-channel';
import { checkHandler } from './validate-work';

export type { CheckRequest, CheckResult } from './validate-work';

serve(checkHandler);
