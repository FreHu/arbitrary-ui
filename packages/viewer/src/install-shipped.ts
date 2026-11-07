// Importing this installs the plugins every host ships: a host's entry imports it first, and so
// do the specs and the build steps that read what plugins add (the hints schema).
import { install } from './plugins';
import { shipped } from './shipped';

install(...shipped);
