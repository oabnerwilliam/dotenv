import { expect, test, type Page } from '@playwright/test';
import { expectAccessibleScreen, expectNoHorizontalScroll } from './support/a11y';

const HEADLINE = { level: 1, name: 'Qual ambiente está livre agora?' };

test('sem login, o "/" apresenta o app e leva ao login', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();
  await expect(page).toHaveURL('/');
  await expect(page).toHaveTitle('dotenv');

  for (const { width, height } of [
    { width: 1440, height: 900 },
    { width: 1024, height: 768 },
    { width: 768, height: 900 },
    { width: 375, height: 667 },
  ]) {
    await page.setViewportSize({ width, height });
    await expectNoHorizontalScroll(page, `${width}px`);
    await page.screenshot({ path: `test-results/homologacao/landing-${width}.png` });
  }

  await page.getByRole('link', { name: 'Começar' }).first().click();
  await expect(page).toHaveURL('/login');
});

test('a landing é acessível', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();

  await expectAccessibleScreen(page, 'landing');
});

/** Rola até o ponto dado e devolve o que a cortina e a barra mostram. */
const opacityOfTop = (page: Page) =>
  page.locator('.landing-away').evaluate((element) => Number(getComputedStyle(element).opacity));
const progressScale = (page: Page) =>
  page
    .locator('.landing-progress')
    .evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).a);
const scrollTo = (page: Page, y: number) => page.evaluate((top) => window.scrollTo(0, top), y);

test('rolando, o topo fica parado e esmaece sob a cortina, e a barra acompanha', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();
  expect(await progressScale(page)).toBe(0);

  await scrollTo(page, 320);
  await page.screenshot({ path: 'test-results/homologacao/landing-cortina-meio.png' });
  // O esmaecer vai do ponto em que o topo prende (logo abaixo da barra) até 640px depois.
  await scrollTo(page, 720);
  await expect.poll(() => opacityOfTop(page)).toBeLessThan(0.2);
  await page.screenshot({ path: 'test-results/homologacao/landing-cortina-fim.png' });
  expect(
    await page.locator('.landing-hero').evaluate((hero) => hero.getBoundingClientRect().top),
  ).toBe(0);
  expect(await progressScale(page)).toBeGreaterThan(0.3);

  await scrollTo(page, 100_000);
  await expect.poll(() => progressScale(page)).toBeCloseTo(1, 2);
});

// Sem isto a fluidez regride sem ninguém ver: fora das condições da biblioteca, a animação passa
// a rodar em JavaScript a cada quadro.
test('a cortina e a barra são conduzidas pelo navegador', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();

  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(({ timeline }) => timeline && !(timeline instanceof DocumentTimeline)).length,
      ),
    )
    .toBeGreaterThanOrEqual(3);
});

test('em tela baixa, o topo aparece inteiro antes de ser coberto', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();

  // Quanto falta para o fim do topo chegar ao fim da janela: até aí a rolagem só o mostra.
  const missing = await page
    .locator('.landing-hero')
    .evaluate(
      (hero) => hero.getBoundingClientRect().bottom - document.documentElement.clientHeight,
    );
  expect(missing).toBeGreaterThan(0);
  await scrollTo(page, missing);

  await expect(page.getByText('Dados de exemplo.')).toBeInViewport({ ratio: 0.99 });
  expect(await opacityOfTop(page)).toBeGreaterThan(0.95);
  await page.screenshot({ path: 'test-results/homologacao/landing-375-board.png' });
});

test('pelo teclado, o foco não fica escondido atrás da cortina', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();
  await scrollTo(page, 800);

  await page.locator('header').getByRole('link', { name: 'Começar' }).focus();
  await page.keyboard.press('Tab');

  await expect(page.locator('main').getByRole('link', { name: 'Começar' })).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('com movimento reduzido, rolar não esmaece o topo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();

  await scrollTo(page, 640);

  expect(await opacityOfTop(page)).toBe(1);
  await expect(page.locator('.landing-progress')).toHaveCount(0);
});
