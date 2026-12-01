// Searches every value of a document off the page's main thread (see search-runner.ts): typing
// never waits on a scan, and a regular expression that runs away is stopped by ending the worker.
// Imports no UI, so the inline bundle stays small.
import {
	searcher,
	type SearchReply,
	type SearchRequest
} from './search-runner';
import { serve } from '../worker-channel';

serve<SearchRequest, SearchReply>((reply) => searcher(reply));
