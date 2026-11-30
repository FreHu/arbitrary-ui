import { describe, expect, it } from 'vitest';
import { schemaWentText } from './schema-went';

describe('where a made schema is said to have gone', () => {
	it('says it was written beside the data, with its name', () => {
		expect(schemaWentText('beside', 'orders.schema.json')).toMatch(
			/Wrote “orders\.schema\.json” beside the data/
		);
	});

	it('says a downloaded one goes beside the data to be read', () => {
		expect(schemaWentText('downloads', 'data.schema.json')).toMatch(
			/Saved “data\.schema\.json” to your downloads\. Put it beside the data/
		);
	});

	it('says nothing for the Schema tab', () => {
		expect(schemaWentText('tab', 'orders.schema.json')).toBeUndefined();
	});
});
