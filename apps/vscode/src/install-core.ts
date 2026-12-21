// Importing this installs the core halves of the plugins the extension ships (plugins.ts), for its
// Node side and the specs that read which files count as data.
import { install } from '@arbitrary-ui/core/plugins';
import { vscodeCore } from './plugins';

install(...vscodeCore);
