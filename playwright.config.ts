import { defineConfig } from '@playwright/test';

// Tests of the dev server do not depend on the browser, one is enough.
const SERVER_TESTS = 'server.spec.ts';

export default defineConfig({
	testDir: './tests',
	testMatch: '*.spec.ts',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
	use: {
		baseURL: 'http://localhost:8080',
	},
	webServer: {
		command: 'npm run dev',
		url: 'http://localhost:8080',
		reuseExistingServer: !process.env.CI,
		timeout: 30_000,
	},
	projects: [
		{ name: 'chromium', use: { browserName: 'chromium' } },
		{ name: 'firefox', use: { browserName: 'firefox' }, testIgnore: SERVER_TESTS },
		{ name: 'webkit', use: { browserName: 'webkit' }, testIgnore: SERVER_TESTS },
	],
});
