// Importing this installs the core halves of the plugins every host ships, for an entry with no
// viewer (the command line, the VS Code extension's Node side): their file types count as data.
import { install } from '@arbitrary-ui/core/plugins';
import { shippedCore } from './core';

install(...shippedCore);
