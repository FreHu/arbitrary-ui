// Importing this installs the plugins the webview shows with: the shipped ones but those VS Code
// shows itself (plugins.ts).
import { install } from '@arbitrary-ui/viewer/plugins';
import { shipped } from '@arbitrary-ui/shipped/plugins';
import { inVsCode } from '../plugins';

install(...shipped.filter(inVsCode));
