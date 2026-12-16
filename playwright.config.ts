import { defineConfig } from '@playwright/test';

const baseURL = 'http://localhost:4311';

export default defineConfig({
    testDir: './tests',
    snapshotPathTemplate: '{testDir}/screenshots/{arg}{ext}',
    use: { baseURL },
    webServer: {
        command: 'bunx ng serve --port 4311',
        url: baseURL,
        reuseExistingServer: false,
    },
});
