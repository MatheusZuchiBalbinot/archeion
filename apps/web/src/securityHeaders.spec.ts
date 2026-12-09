import { describe, expect, it } from 'vitest';

import demoHeaders from '../../../deploy/demo/securityHeaders.conf?raw';
import { contentSecurityPolicy, LOCAL_STORAGE_ORIGIN, securityHeaders } from './securityHeaders';

const ADD_HEADER = /^add_header ([\w-]+) "(.*)" always;$/gm;

describe('the security headers', () => {
	it('are the same in the demo’s nginx as the web sends them', () => {
		const inNginx = Object.fromEntries(Array.from(demoHeaders.matchAll(ADD_HEADER), (match) => [match[1], match[2]]));

		expect(inNginx).toEqual(
			securityHeaders({ storageOrigin: LOCAL_STORAGE_ORIGIN, isDevelopment: false, isHttps: false }),
		);
	});

	it('run no eval nor inline script outside development, and let no page frame the app', () => {
		const policy = contentSecurityPolicy({ storageOrigin: LOCAL_STORAGE_ORIGIN, isDevelopment: false, isHttps: true });

		expect(policy).not.toContain('unsafe-eval');
		expect(policy).toContain("script-src 'self';");
		expect(policy).toContain("frame-ancestors 'none'");
		expect(policy).toContain("object-src 'none'");
	});

	it('ask for HTTPS only where the page is served over it', () => {
		const overHttp = securityHeaders({ storageOrigin: LOCAL_STORAGE_ORIGIN, isDevelopment: false, isHttps: false });
		const overHttps = securityHeaders({ storageOrigin: LOCAL_STORAGE_ORIGIN, isDevelopment: false, isHttps: true });

		expect(overHttp['Strict-Transport-Security']).toBeUndefined();
		expect(overHttps['Strict-Transport-Security']).toContain('includeSubDomains');
	});
});
