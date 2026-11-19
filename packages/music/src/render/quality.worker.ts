// Runs the quality check's analysis off the page's main thread (see quality-work.ts).
import { serve } from '@arbitrary-ui/viewer/render/worker-channel';
import { qualityWork } from './quality-work';

serve(qualityWork);
