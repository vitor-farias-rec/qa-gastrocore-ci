import { defineConfig, devices } from '@playwright/test';

// BASE_URL tem prioridade; QA3_WEB_URL mantido por compatibilidade.
const baseURL =
  process.env.BASE_URL ||
  process.env.QA3_WEB_URL ||
  'https://lab.gastrocore.cesic.com.br';

const labOrigins = [
  'https://lab.gastrocore.cesic.com.br',
  'https://hml.gastrocore.cesic.com.br',
];
if (!labOrigins.includes(baseURL)) {
  throw new Error(
    'BASE_URL/QA3_WEB_URL deve ser uma origem oficial do Lab/HML (protecao contra rodar em PRD).',
  );
}

export default defineConfig({
  testDir: './tests',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  // Um worker: os cenarios escrevem registros sinteticos no Lab e limpam
  // no final; sequencial evita colisao de massa de teste.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  outputDir: 'test-results',
  use: {
    baseURL,
    locale: 'pt-BR',
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
  },
  projects: [
    // Projects separados por navegador para execucao seletiva.
    { name: 'chromium', testMatch: 'e2e/**/*.spec.ts', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', testMatch: 'e2e/**/*.spec.ts', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testMatch: 'e2e/**/*.spec.ts', use: { ...devices['Desktop Safari'] } },
    // Camada de API (Supabase) separada: nao precisa de navegador.
    { name: 'api', testMatch: 'api/**/*.spec.ts' },
  ],
});
