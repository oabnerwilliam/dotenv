// O app publicado, das imagens de produção. Quem sobe os contêineres é o `scripts/smoke-images.mjs`
// (`pnpm smoke:images`): aqui não há `webServer`.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e/images',
  forbidOnly: !!process.env.CI,
  workers: 1,
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
