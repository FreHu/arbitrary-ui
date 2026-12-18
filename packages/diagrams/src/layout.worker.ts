// Runs dagre off the page's main thread (see layouts.svelte.ts): a measured graph in, where
// everything goes out. Vite bundles it inline (`?worker&inline`), so every host's build carries it.
import { layoutHandler } from './layout-handler';
import { serve } from '@arbitrary-ui/viewer/render/worker-channel';

serve(layoutHandler);
