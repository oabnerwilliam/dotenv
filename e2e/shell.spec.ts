// A casca presa (nav que some e volta, menu lateral preso) e o menu redimensionável, de ponta a
// ponta: navegador, web, API e banco de testes.
import { expect, test, type Page } from '@playwright/test';
import { expectAccessibleScreen } from './support/a11y';
import { resetDb } from './support/db';
import { loginAs } from './support/login';
import { seedProject } from './support/seed';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };

const DESKTOP = { width: 1280, height: 720 };
const PHONE = { width: 375, height: 667 };

test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const textbox = (page: Page, name: string) => page.getByRole('textbox', { name });
const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Menu lateral' });
const banner = (page: Page) => page.getByRole('banner');
const resizer = (page: Page) => page.getByRole('separator', { name: 'Largura do menu lateral' });

/** Equipe Acme com o projeto Atlas e ambientes de sobra: a página passa de 3 telas. */
async function longPage(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await textbox(page, 'Nome da equipe').fill('Acme');
  await textbox(page, 'Primeiro projeto').fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(heading(page, 'Board')).toBeVisible();
  await seedProject({
    project: 'atlas',
    services: [{ name: 'api' }, { name: 'web' }],
    environments: Array.from({ length: 40 }, (_, index) => ({
      name: `hml-${String(index + 1).padStart(2, '0')}`,
      usage: index % 2 === 0 ? 'in_use' : 'free',
      ticket: { key: `ATL-${100 + index}`, title: 'Ajuste fictício de cadastro' },
    })),
  });
  await page.goto('/p/atlas/configuracoes');
  await expect(heading(page, 'Configurações')).toBeVisible();
  // Os painéis chegam aos poucos: espera a página crescer.
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollHeight), {
      message: 'a página precisa ser longa',
    })
    .toBeGreaterThan(3 * (page.viewportSize()?.height ?? 0));
}

/** Rola e espera a transição da nav (200ms) terminar. */
async function scrollBy(page: Page, dy: number) {
  const size = page.viewportSize()!;
  await page.mouse.move(size.width - 20, size.height / 2);
  await page.mouse.wheel(0, dy);
  await page.waitForTimeout(400);
}

const navHidden = (page: Page) => expect(banner(page)).toHaveAttribute('data-hidden', 'true');
const navShown = (page: Page) => expect(banner(page)).toHaveAttribute('data-hidden', 'false');

async function box(page: Page, locator: ReturnType<Page['locator']>) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('elemento fora da tela');
  return rect;
}

test.describe('desktop', () => {
  test.use({ viewport: DESKTOP });

  test('página que cabe não rola, e a linha de acento fica na nav', async ({ page }) => {
    // O board vazio passa um pouco de 720px; numa janela alta ele cabe. A casca tem `min-h-dvh`:
    // qualquer faixa fora da nav somaria à altura da janela e criaria rolagem mesmo assim.
    await page.setViewportSize({ width: DESKTOP.width, height: 1000 });
    await loginAs(page, OWNER);
    await page.goto('/onboarding/equipe');
    await textbox(page, 'Nome da equipe').fill('Acme');
    await textbox(page, 'Primeiro projeto').fill('Atlas');
    await button(page, 'Criar equipe').click();
    await expect(heading(page, 'Board')).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollHeight - document.documentElement.clientHeight,
    );
    expect(overflow, 'board vazio não tem rolagem').toBeLessThanOrEqual(0);
    await expect(banner(page).locator('.accent-line')).toHaveCount(1);
  });

  test('o Recolher fica à vista e a nav some e volta, sem o menu passar por cima dela', async ({
    page,
  }) => {
    await longPage(page);
    const aside = sidebar(page);

    // Visível no topo: o menu começa na base da nav.
    await navShown(page);
    // Longe do topo, descer menos de 48px não esconde a nav (perto do topo ela nunca some).
    await scrollBy(page, 600);
    await navHidden(page);
    await scrollBy(page, -100);
    await navShown(page);
    await scrollBy(page, 40);
    await navShown(page);
    await scrollBy(page, -2000);
    let nav = await box(page, banner(page));
    expect((await box(page, aside)).y).toBeGreaterThanOrEqual(nav.y + nav.height - 1);

    await scrollBy(page, 2000);
    await navHidden(page);
    nav = await box(page, banner(page));
    expect(nav.y + nav.height).toBeLessThanOrEqual(0);
    expect((await box(page, aside)).y).toBe(0);
    await expect(button(page, 'Recolher menu lateral')).toBeInViewport();

    await scrollBy(page, -200);
    await navShown(page);
    nav = await box(page, banner(page));
    expect(nav.y).toBe(0);
    expect((await box(page, aside)).y).toBeGreaterThanOrEqual(nav.height - 1);
    await expect(button(page, 'Recolher menu lateral')).toBeInViewport();

    await scrollBy(page, 2000);
    await expectAccessibleScreen(page, 'Casca com a nav escondida');
  });

  test('Tab com a nav escondida mostra a nav', async ({ page }) => {
    await longPage(page);
    await scrollBy(page, 2000);
    await navHidden(page);

    // Do fim do conteúdo, Tab volta ao começo da página: o botão da nav.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('Tab');

    await expect(button(page, 'Alternar menu lateral')).toBeFocused();
    await navShown(page);
    await expect(button(page, 'Alternar menu lateral')).toBeInViewport();
  });

  test('o título focado por programa não fica sob a nav', async ({ page }) => {
    await longPage(page);
    // Um segundo projeto, para navegar até ele pelo menu.
    await button(page, 'Novo projeto').click();
    await textbox(page, 'Nome do projeto').fill('Vega');
    await textbox(page, 'Nome do projeto').press('Enter');
    await expect(heading(page, 'Board')).toBeFocused();
    await sidebar(page).getByRole('link', { name: 'Atlas' }).click();
    await sidebar(page).getByRole('link', { name: 'Configurações' }).click();
    await expect(heading(page, 'Configurações')).toBeVisible();

    // Rolada para baixo, o foco levado ao título o traz para baixo da nav.
    await scrollBy(page, 2000);
    await heading(page, 'Configurações').focus();
    await page.waitForTimeout(400);
    let nav = await box(page, banner(page));
    expect((await box(page, heading(page, 'Configurações'))).y).toBeGreaterThanOrEqual(
      nav.y + nav.height,
    );

    // Navegar pelo menu com a página rolada: o título da página que chega também.
    await scrollBy(page, 2000);
    await sidebar(page).getByRole('link', { name: 'Vega' }).click();
    const title = heading(page, 'Board');
    await expect(title).toBeFocused();
    await page.waitForTimeout(400);
    nav = await box(page, banner(page));
    expect((await box(page, title)).y).toBeGreaterThanOrEqual(nav.y + nav.height);
  });

  test('janela baixa com projetos de sobra: o miolo rola e o Recolher fica à vista', async ({
    page,
  }) => {
    await longPage(page);
    for (const name of ['Vega', 'Lyra', 'Hydra']) {
      await button(page, 'Novo projeto').click();
      await textbox(page, 'Nome do projeto').fill(name);
      await textbox(page, 'Nome do projeto').press('Enter');
      await expect(heading(page, 'Board')).toBeVisible();
    }
    await page.setViewportSize({ width: 1280, height: 400 });
    // A altura do menu anima (200ms) junto com a nav.
    await page.waitForTimeout(400);

    const region = sidebar(page).locator('[data-scroll-region]');
    const { scrolls } = await region.evaluate((element) => ({
      scrolls: element.scrollHeight > element.clientHeight,
    }));
    expect(scrolls).toBe(true);
    await expect(button(page, 'Recolher menu lateral')).toBeInViewport();

    // O último projeto, alcançado pelo teclado, entra na área visível do miolo.
    await sidebar(page).getByRole('link', { name: 'Vega' }).focus();
    await expect(sidebar(page).getByRole('link', { name: 'Vega' })).toBeInViewport();
    await expect(button(page, 'Recolher menu lateral')).toBeInViewport();
  });

  test('arrastar a borda alarga o menu e estreita o conteúdo', async ({ page }) => {
    await longPage(page);
    const aside = sidebar(page);
    const main = page.getByRole('main');
    const before = await box(page, aside);
    expect(before.width).toBe(244);

    const grip = await box(page, resizer(page));
    const x = grip.x + grip.width / 2;
    const y = grip.y + 200;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 50, y);
    await page.mouse.move(x + 100, y);
    await page.mouse.up();

    let after = await box(page, aside);
    expect(after.width).toBe(344);
    expect((await box(page, main)).x).toBeGreaterThanOrEqual(after.x + after.width);
    expect(await page.evaluate(() => document.body.style.cursor)).toBe('');

    // Passar do máximo para em 360.
    const grip2 = await box(page, resizer(page));
    await page.mouse.move(grip2.x + grip2.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(grip2.x + 400, y);
    await page.mouse.up();
    expect((await box(page, aside)).width).toBe(360);

    // Recarregar mantém.
    await page.reload();
    await expect(heading(page, 'Configurações')).toBeVisible();
    expect((await box(page, aside)).width).toBe(360);
    await expectAccessibleScreen(page, 'Casca com o menu largo');
    // A conferência termina em 375px, onde a alça não existe.
    await page.setViewportSize(DESKTOP);

    // Duplo clique volta ao padrão; a seta pelo teclado move 16.
    await resizer(page).dblclick();
    expect((await box(page, aside)).width).toBe(244);
    await resizer(page).focus();
    await page.keyboard.press('ArrowRight');
    after = await box(page, aside);
    expect(after.width).toBe(260);
    await expect(resizer(page)).toHaveAttribute('aria-valuenow', '260');
  });
});

test.describe('375px', () => {
  test.use({ viewport: PHONE });

  test('sem alça; o menu rola com a página e só a nav some e volta', async ({ page }) => {
    await longPage(page);
    await button(page, 'Alternar menu lateral').click();
    await expect(sidebar(page)).toBeVisible();
    await expect(resizer(page)).toHaveCount(0);

    await scrollBy(page, 2000);
    await navHidden(page);
    // O menu está acima do conteúdo e não acompanha a rolagem.
    await expect(sidebar(page)).not.toBeInViewport();

    await scrollBy(page, -200);
    await navShown(page);
    await expect(banner(page)).toBeInViewport();
  });
});
