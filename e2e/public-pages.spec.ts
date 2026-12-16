import { expect, test } from '@playwright/test';

// Abertas, sem login: o Google as visita assim.
const PAGES = [
  ['/sobre', 'dotenv'],
  ['/privacidade', 'Política de privacidade'],
  ['/termos', 'Termos de serviço'],
] as const;

for (const [path, title] of PAGES) {
  test(`${path} abre direto e depois de recarregar, sem rolagem lateral no celular`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await page.goto(path);

    const heading = page.getByRole('heading', { level: 1, name: title });
    await expect(heading).toBeVisible();
    await page.reload();
    await expect(heading).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${path}$`));

    const { scroll, client } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(scroll).toBeLessThanOrEqual(client);
  });
}
