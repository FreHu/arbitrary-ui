// Runs the select option's JSONPath query off the page's main thread (see select-work.ts): a
// filter's regex runs on JavaScript's backtracking engine, so a hostile one can run forever, and
// the page stops this worker rather than freeze.
import { selectWork } from './select-work';
import { serve } from '../worker-channel';

serve(selectWork);
