// Importing this installs the plugins every host ships: a host's entry imports it first, and so
// do the specs and the build steps that read what plugins add (the options schema).
import { install } from '@arbitrary-ui/viewer/plugins';
import { shipped } from './plugins';

install(...shipped);
