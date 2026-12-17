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
  // Sem movimento, todos os blocos estão à vista: o axe pula o que ainda não apareceu.
  await page.emulateMedia({ reducedMotion: 'reduce' });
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
// `instant`: na landing a rolagem das âncoras é suave, e o teste quer o ponto exato.
const scrollTo = (page: Page, y: number) =>
  page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);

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
  const scrolled = await page.evaluate(
    () => window.scrollY / (document.documentElement.scrollHeight - innerHeight),
  );
  expect(await progressScale(page)).toBeCloseTo(scrolled, 2);

  await scrollTo(page, 100_000);
  await expect.poll(() => progressScale(page)).toBeCloseTo(1, 2);
});

// Sem isto a fluidez regride sem ninguém ver: fora das condições da biblioteca, a animação passa
// a rodar em JavaScript a cada quadro.
test('a cortina e a barra são conduzidas pelo navegador', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();

  // Só os alvos da cortina e da barra: os blocos das seções também são animações de rolagem.
  await expect
    .poll(() =>
      page.evaluate(() =>
        document
          .getAnimations()
          .filter(({ timeline }) => timeline && !(timeline instanceof DocumentTimeline))
          .map((animation) => (animation.effect as KeyframeEffect).target)
          .filter((target) => target?.matches('.landing-away, .landing-progress'))
          .map((target) => (target!.matches('.landing-away') ? 'topo' : 'barra'))
          .sort(),
      ),
    )
    .toEqual(['barra', 'topo', 'topo']);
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

  await expect(page.locator('.landing-hero').getByText('Dados de exemplo.')).toBeInViewport({
    ratio: 0.99,
  });
  expect(await opacityOfTop(page)).toBeGreaterThan(0.95);
  await page.screenshot({ path: 'test-results/homologacao/landing-375-board.png' });
});

test('pelo teclado, o foco não fica escondido atrás da cortina', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();
  await scrollTo(page, 800);

  await page.locator('header').getByRole('link', { name: 'Começar', exact: true }).focus();
  await page.keyboard.press('Tab');

  await expect(
    page.locator('main').getByRole('link', { name: 'Começar', exact: true }),
  ).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('em janela muito baixa, o link focado pelo teclado fica à vista', async ({ page }) => {
  // Como um 1280×720 com zoom de 200%.
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();
  await scrollTo(page, 1500);

  await page.locator('header').getByRole('link', { name: 'Começar', exact: true }).focus();
  await page.keyboard.press('Tab');

  const link = page.locator('main').getByRole('link', { name: 'Começar', exact: true });
  await expect(link).toBeFocused();
  // A rolagem é suave: afirmar antes de ela parar aprovaria um link que passou de raspão.
  await page.waitForFunction(
    () =>
      new Promise<boolean>((done) => {
        const before = window.scrollY;
        setTimeout(() => done(window.scrollY === before), 300);
      }),
  );
  await expect(link).toBeInViewport({ ratio: 0.99 });
});

test('com movimento reduzido, rolar não esmaece o topo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();

  await scrollTo(page, 640);

  expect(await opacityOfTop(page)).toBe(1);
  await expect(page.locator('.landing-progress')).toHaveCount(0);
});

const opacity = (element: Element) => Number(getComputedStyle(element).opacity);

test('os blocos das seções aparecem conforme entram na janela', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();
  const blocks = page.locator('.rv');
  const count = await blocks.count();
  expect(count).toBeGreaterThan(10);
  expect(await blocks.last().evaluate(opacity)).toBe(0);

  for (let index = 0; index < count; index++) {
    const block = blocks.nth(index);
    await block.evaluate((element) =>
      element.scrollIntoView({ block: 'center', behavior: 'instant' }),
    );
    await expect.poll(() => block.evaluate(opacity), `bloco ${index}`).toBe(1);
  }
});

for (const width of [1440, 375]) {
  test(`em ${width}px e com movimento reduzido, as seções já estão no estado final`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByRole('heading', HEADLINE)).toBeVisible();

    const opacities = await page
      .locator('.rv')
      .evaluateAll((elements) => elements.map((el) => Number(getComputedStyle(el).opacity)));
    expect(new Set(opacities)).toEqual(new Set([1]));
    await expect(page.locator('.landing-step').first()).toHaveCSS('transition-duration', '0s');
    await expectNoHorizontalScroll(page, `${width}px`);
    await page.screenshot({
      path: `test-results/homologacao/landing-inteira-${width}.png`,
      fullPage: true,
    });
  });
}

const STATES = ['livre', 'reservado', 'uso', 'bloqueado'];

const panel = (page: Page) => page.locator('.landing-panel');
const block = (page: Page, index: number) => page.locator(`[data-step="${index}"]`);

/** Leva o título do bloco para onde ele é lido: o meio do espaço livre da janela. */
async function read(page: Page, index: number) {
  await block(page, index).evaluate((element) => {
    const stage = document.querySelector<HTMLElement>('.landing-stage')!;
    const narrow = matchMedia('(max-width: 900px)').matches;
    const viewport = document.documentElement.clientHeight;
    const covered = narrow ? parseFloat(getComputedStyle(stage).top) + stage.offsetHeight : 0;
    const middle = (covered + viewport) / 2;
    const box = element.getBoundingClientRect();
    window.scrollTo({
      top: window.scrollY + box.top + box.height / 2 - middle,
      behavior: 'instant',
    });
  });
}

for (const { width, height } of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 1280, height: 600 },
  { width: 768, height: 900 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
  { width: 375, height: 667 },
]) {
  test(`o palco acompanha o texto lido, sem cobri-lo (${width}x${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.getByRole('heading', HEADLINE)).toBeVisible();
    const heights = new Set<number>();

    for (const [index, status] of STATES.entries()) {
      await read(page, index);
      await expect(panel(page)).toHaveAttribute('data-status', status);
      // O painel está inteiro na janela, e o título lido está à vista, não por baixo dele.
      await expect(panel(page)).toBeInViewport({ ratio: 0.99 });
      await expect(block(page, index).getByRole('heading')).toBeInViewport({ ratio: 0.99 });
      expect(
        await block(page, index)
          .getByRole('heading')
          .evaluate((title) => {
            const box = title.getBoundingClientRect();
            return title.contains(
              document.elementFromPoint(box.left + 8, box.top + box.height / 2),
            );
          }),
      ).toBe(true);
      // Com o palco por cima, o texto inteiro cabe no que sobra da janela.
      if (width <= 900) {
        const covered = await block(page, index).evaluate((element) => {
          const stage = document.querySelector('.landing-stage')!.getBoundingClientRect();
          const first = element.firstElementChild!.getBoundingClientRect();
          const last = element.lastElementChild!.getBoundingClientRect();
          return {
            underStage: Math.round(stage.bottom - first.top),
            belowWindow: Math.round(last.bottom - document.documentElement.clientHeight),
          };
        });
        expect(covered.underStage, `${status}: texto sob o palco`).toBeLessThanOrEqual(0);
        expect(covered.belowWindow, `${status}: texto abaixo da janela`).toBeLessThanOrEqual(0);
      }
      heights.add(
        await panel(page).evaluate((element) => Math.round((element as HTMLElement).offsetHeight)),
      );
      await page.screenshot({
        path: `test-results/homologacao/landing-palco-${width}x${height}-${status}.png`,
        // A captura mostra o estado já trocado, e não o meio da transição.
        animations: 'disabled',
      });
    }

    // Se o painel mudasse de altura, o centro dele pularia a cada troca; em cima dos textos, ele
    // ainda os empurraria.
    expect(heights.size).toBe(1);
    await expectNoHorizontalScroll(page, `palco ${width}x${height}`);
  });
}

test('um salto até o fim e de volta deixa o palco no estado do texto lido', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();

  await scrollTo(page, 100_000);
  await scrollTo(page, 0);
  await read(page, 2);
  await expect(panel(page)).toHaveAttribute('data-status', 'uso');
  await scrollTo(page, 0);
  await read(page, 0);
  await expect(panel(page)).toHaveAttribute('data-status', 'livre');
});

test('abrir ou recarregar /#palco cai na seção, com o palco no estado do texto', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#palco');
  const title = page.getByRole('heading', { level: 2, name: 'Um ambiente, quatro estados.' });
  await expect(title).toBeInViewport();

  await read(page, 2);
  await expect(panel(page)).toHaveAttribute('data-status', 'uso');
  await page.reload();

  await expect(title).toBeInViewport();
  await expect(panel(page)).toHaveAttribute('data-status', 'livre');
});

const scrollBehavior = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);

test('as âncoras rolam suave só na landing, e só para quem não pediu menos movimento', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();
  expect(await scrollBehavior(page)).toBe('smooth');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await scrollBehavior(page)).toBe('auto');

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('link', { name: 'Começar' }).first().click();
  await expect(page).toHaveURL('/login');
  expect(await scrollBehavior(page)).toBe('auto');
});

test('só com o teclado se vai do topo ao rodapé, e dele a uma página aberta', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();

  const reached: string[] = [];
  const footerLink = page.getByRole('link', { name: 'Sobre o dotenv' });
  for (let presses = 0; presses < 20; presses++) {
    await page.keyboard.press('Tab');
    reached.push(await page.evaluate(() => document.activeElement?.textContent?.trim() ?? ''));
    if (await footerLink.evaluate((link) => link === document.activeElement)) break;
  }

  await expect(footerLink).toBeFocused();
  await expect(footerLink).toBeInViewport();
  expect(reached).toContain('>Começar agora');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/sobre');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

// Abaixo disso o texto lido não caberia sob o palco: ele fica solto e rola junto.
test('em celular baixo o palco não prende, e o texto do meio da janela é o aceso', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 600 });
  await page.goto('/');
  await expect(page.getByRole('heading', HEADLINE)).toBeVisible();
  await expect(page.locator('.landing-stage')).toHaveCSS('position', 'static');

  // O fim do bloco logo abaixo do meio: ele ainda é o lido, e o seguinte já ocupa o resto.
  for (const index of [1, 2]) {
    await block(page, index).evaluate((element) => {
      const end = element.getBoundingClientRect().bottom;
      const below = document.documentElement.clientHeight * 0.55;
      window.scrollTo({ top: window.scrollY + end - below, behavior: 'instant' });
    });
    await expect(block(page, index)).toHaveAttribute('data-active', 'true');
  }
});
