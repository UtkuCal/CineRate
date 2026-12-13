import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT) || 8123;

export default defineConfig({
    testDir: './tests/e2e',
    fullyParallel: true,
    retries: process.env.CI ? 1 : 0,
    reporter: [['list']],
    use: {
        baseURL: `http://localhost:${PORT}`,
        trace: 'retain-on-failure',
        locale: 'tr-TR',
        // Service worker istekleri test taklitlerini (mock) atlayabileceği için varsayılan olarak kapalı;
        // pwa.spec.js kendi içinde açar.
        serviceWorkers: 'block',
        // Yerel tarayıcı yolu verilmişse onu kullan (CI'da Playwright kendi tarayıcısını indirir)
        launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}
    },
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 850 } }, testIgnore: /mobile\.spec/ },
        { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec/ }
    ],
    webServer: {
        command: `node tests/serve.js`,
        env: { PORT: String(PORT) },
        url: `http://localhost:${PORT}/index.html`,
        reuseExistingServer: !process.env.CI
    }
});
