// Importing this installs the shipped plugins that show text (text-plugins.ts), for a host only
// ever given text: Orca's editor imports it in place of ./install.
import { install } from '@arbitrary-ui/viewer/plugins';
import { textPlugins } from './text-plugins';

install(...textPlugins);
