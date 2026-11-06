import { describe, expect, it } from 'vitest';
import { APP_URLS } from '@arbitrary-ui/core/input/handoff';
import config from '../vite.config';
import { APP_URL } from '../../../scripts/lib/app';

describe('the dev server', () => {
	it('listens where the extension and the scripts look for it', () => {
		const port = String(config.server?.port);
		expect(new URL(APP_URLS.local).port).toBe(port);
		expect(new URL(APP_URL).port).toBe(port);
	});
});
