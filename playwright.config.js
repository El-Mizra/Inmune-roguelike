// Pruebas de extremo a extremo con Playwright (Chromium).
// Sirven la build de producción (dist/) con un servidor estático sin dependencias.
//   npm run build && npx playwright test             (los dos renderizadores)
//   npx playwright test --project=canvas              (solo Canvas, sin GPU)
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.PORT || 4173);

export default defineConfig({
  testDir: 'tests',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/results.json' }]],
  use: {
    baseURL: `http://localhost:${PORT}/`,
    viewport: { width: 960, height: 540 },
    locale: 'es-MX',
    trace: 'off',
    screenshot: 'only-on-failure',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  projects: [
    // WebGL: en equipos sin GPU Chromium usa SwiftShader (render por software)
    { name: 'webgl', use: { browserName: 'chromium', renderer: 'webgl' } },
    { name: 'canvas', use: { browserName: 'chromium', renderer: 'canvas' } },
  ],
  webServer: {
    command: `node scripts/serve.mjs dist ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
