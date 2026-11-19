import { pluginCatalogSpecs } from '@arbitrary-ui/core/i18n/catalog-testing';
import { messages } from './index';

pluginCatalogSpecs(
	'video',
	import.meta.glob<string>(['./*.{yaml,json}', './message-args.ts'], {
		query: '?raw',
		import: 'default',
		eager: true
	}),
	messages
);
