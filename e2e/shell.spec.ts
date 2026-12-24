// A casca presa (nav que some e volta, menu lateral preso) e o menu redimensionável, de ponta a
// ponta: navegador, web, API e banco de testes.
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  expectAccessibleScreen,
  expectNoHorizontalScroll,
  expectTargetSizes,
} from './support/a11y';
import { resetDb } from './support/db';
import { loginAs } from './support/login';
import { goToProject, openNewProject } from './support/projectSelect';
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
const teamButton = (page: Page) =>
  sidebar(page)
    .getByRole('navigation', { name: 'Equipe' })
    .getByRole('button', { name: 'Acme', exact: true });

/** Equipe Acme com o projeto Atlas, no board. */
async function createAcme(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await textbox(page, 'Nome da equipe').fill('Acme');
  await textbox(page, 'Primeiro projeto').fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(heading(page, 'Board')).toBeVisible();
}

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
  // Com 40 ambientes, a subpágina Ambientes é longa.
  await page.goto('/p/atlas/configuracoes/ambientes');
  await expect(heading(page, 'Ambientes')).toBeVisible();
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

  test('Configurações pelo menu, aberto e recolhido, só com teclado', async ({ page }) => {
    await createAcme(page);

    // O endereço antigo (a página única) leva à primeira subpágina.
    await page.goto('/p/atlas/configuracoes');
    await expect(page).toHaveURL('/p/atlas/configuracoes/projeto');
    await expect(heading(page, 'Projeto')).toBeVisible();

    // Menu aberto: o grupo abre pelo teclado e o foco fica no subitem escolhido.
    await page.goto('/p/atlas');
    await expect(heading(page, 'Board')).toBeVisible();
    const group = sidebar(page).getByRole('button', { name: 'Configurações' });
    await expect(group).toHaveAttribute('aria-expanded', 'false');
    await group.focus();
    await page.keyboard.press('Enter');
    await expect(group).toHaveAttribute('aria-expanded', 'true');
    for (let step = 0; step < 4; step += 1) await page.keyboard.press('Tab');
    const rules = sidebar(page).getByRole('link', { name: 'Regras' });
    await expect(rules).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/p/atlas/configuracoes/regras');
    await expect(heading(page, 'Regras')).toBeVisible();
    await expect(rules).toBeFocused();
    await expect(rules).toHaveAttribute('aria-current', 'page');
    await page.screenshot({ path: 'test-results/homologacao/nav-02/grupo-aberto.png' });
    await expectAccessibleScreen(page, 'grupo Configurações aberto');
    // A conferência termina em 375px, onde o menu começa fechado.
    await page.setViewportSize(DESKTOP);

    // Menu recolhido: o ícone abre o painel; escolher leva o foco ao título.
    await button(page, 'Recolher menu lateral').focus();
    await page.keyboard.press('Enter');
    const icon = sidebar(page).getByRole('button', { name: 'Configurações' });
    await icon.focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu', { name: 'Configurações' });
    await expect(menu.getByRole('menuitem', { name: 'Projeto' })).toBeFocused();
    // Só no desktop: em 375px o menu recolhido não aparece.
    await expectTargetSizes(menu, 'painel de Configurações no menu recolhido');
    await page.screenshot({ path: 'test-results/homologacao/nav-02/painel-recolhido.png' });
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Ambientes' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Serviços' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/p/atlas/configuracoes/servicos');
    await expect(heading(page, 'Serviços')).toBeFocused();
    await expect(menu).toHaveCount(0);

    // Esc fecha e devolve o foco ao ícone.
    await icon.focus();
    await page.keyboard.press('Enter');
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(icon).toBeFocused();
    await expect(page).toHaveURL('/p/atlas/configuracoes/servicos');
  });

  test('grupo Equipe e Visão geral pelo menu, aberto e recolhido, só com teclado', async ({
    page,
  }) => {
    await createAcme(page);
    const team = teamButton(page);
    await expect(team).toHaveAttribute('aria-expanded', 'false');

    // Menu aberto: a lista abre para cima e o foco vai ao primeiro item.
    await team.focus();
    await page.keyboard.press('Enter');
    await expect(team).toHaveAttribute('aria-expanded', 'true');
    const overview = sidebar(page).getByRole('link', { name: 'Visão geral' });
    await expect(overview).toBeFocused();
    expect((await box(page, overview)).y).toBeLessThan((await box(page, team)).y);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/equipe');
    await expect(heading(page, 'Acme')).toBeVisible();
    await expect(overview).toBeFocused();
    await expect(overview).toHaveAttribute('aria-current', 'page');

    // A página: endereço e o resumo de uma equipe nova.
    await expect(page.getByText('acme', { exact: true })).toBeVisible();
    const members = page.getByRole('region', { name: 'Membros' });
    await expect(members.getByText('1 pessoa · 1 admin')).toBeVisible();
    await expect(members.getByText('Nenhum convite pendente')).toBeVisible();
    const connections = page.getByRole('region', { name: 'Conexões' });
    await expect(connections.getByText('Nenhuma conexão ainda.')).toBeVisible();
    await expect(
      sidebar(page).getByText('Nenhum projeto aberto. Escolha um no seletor.'),
    ).toBeVisible();
    await page.screenshot({ path: 'test-results/homologacao/nav-03/visao-geral.png' });
    await expectAccessibleScreen(page, 'Visão geral da equipe');
    // A conferência termina em 375px, onde o menu começa fechado.
    await page.setViewportSize(DESKTOP);

    // O atalho leva à página de Membros.
    await members.getByRole('link', { name: 'Ver membros' }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/equipe/membros');
    await expect(heading(page, 'Membros')).toBeVisible();

    // Esc num item fecha o grupo e devolve o foco ao botão.
    await expect(team).toHaveAttribute('aria-expanded', 'true');
    await sidebar(page).getByRole('link', { name: 'Conexões' }).focus();
    await page.keyboard.press('Escape');
    await expect(team).toHaveAttribute('aria-expanded', 'false');
    await expect(team).toBeFocused();

    // Menu recolhido: o quadrado abre o painel; escolher leva o foco ao título.
    await button(page, 'Recolher menu lateral').focus();
    await page.keyboard.press('Enter');
    // Medido antes de abrir: com o painel aberto, o resto da página fica oculto do leitor de tela.
    const square = await box(page, team);
    await team.focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu', { name: 'Acme' });
    await expect(menu.getByRole('menuitem', { name: 'Visão geral' })).toBeFocused();
    await expectTargetSizes(menu, 'painel da equipe no menu recolhido');
    // O painel cresce para cima a partir da base do quadrado.
    const panel = await box(page, menu);
    expect(Math.round(panel.y + panel.height)).toBeLessThanOrEqual(
      Math.round(square.y + square.height) + 1,
    );
    await page.screenshot({ path: 'test-results/homologacao/nav-03/painel-recolhido.png' });
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Membros' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Conexões' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/equipe/conexoes');
    await expect(heading(page, 'Conexões')).toBeFocused();
    await expect(menu).toHaveCount(0);

    // Esc fecha e devolve o foco ao quadrado.
    await team.focus();
    await page.keyboard.press('Enter');
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(team).toBeFocused();
  });

  test('os dois grupos abertos numa janela baixa: o rodapé fica à vista', async ({ page }) => {
    await createAcme(page);
    await sidebar(page).getByRole('button', { name: 'Configurações' }).click();
    await teamButton(page).click();
    await page.setViewportSize({ width: 1280, height: 400 });
    await page.waitForTimeout(400);

    await expect(teamButton(page)).toBeInViewport();
    await expect(button(page, 'Recolher menu lateral')).toBeInViewport();
    await expect(sidebar(page).getByRole('link', { name: 'Visão geral' })).toBeInViewport();
    const last = sidebar(page).getByRole('link', { name: 'Leituras das conexões' });
    await last.focus();
    await expect(last).toBeInViewport();
    await page.screenshot({ path: 'test-results/homologacao/nav-03/janela-baixa.png' });
  });

  test('o título focado por programa não fica sob a nav', async ({ page }) => {
    await longPage(page);
    // Um segundo projeto, criado pelo seletor; depois, de volta ao Atlas.
    await openNewProject(page);
    await textbox(page, 'Nome do projeto').fill('Vega');
    await textbox(page, 'Nome do projeto').press('Enter');
    await expect(heading(page, 'Board')).toBeFocused();
    await goToProject(page, 'atlas');
    // O grupo abriu na visita às Configurações e continua aberto depois de sair delas.
    const group = sidebar(page).getByRole('button', { name: 'Configurações' });
    await expect(group).toHaveAttribute('aria-expanded', 'true');
    await sidebar(page).getByRole('link', { name: 'Ambientes' }).click();
    await expect(heading(page, 'Ambientes')).toBeVisible();

    // Rolada para baixo, o foco levado ao título o traz para baixo da nav.
    await scrollBy(page, 2000);
    await heading(page, 'Ambientes').focus();
    await page.waitForTimeout(400);
    let nav = await box(page, banner(page));
    expect((await box(page, heading(page, 'Ambientes'))).y).toBeGreaterThanOrEqual(
      nav.y + nav.height,
    );

    // Criar um projeto com a página rolada: o título da página que chega também.
    await scrollBy(page, 2000);
    await openNewProject(page);
    await textbox(page, 'Nome do projeto').fill('Lyra');
    await textbox(page, 'Nome do projeto').press('Enter');
    await expect(page).toHaveURL('/p/lyra');
    const title = heading(page, 'Board');
    await expect(title).toBeFocused();
    await page.waitForTimeout(400);
    nav = await box(page, banner(page));
    expect((await box(page, title)).y).toBeGreaterThanOrEqual(nav.y + nav.height);
  });

  test('janela muito baixa: o miolo rola e o Recolher fica à vista', async ({ page }) => {
    await longPage(page);
    // Só com o projeto aberto, o miolo é curto: numa janela de 300px ele ainda não cabe.
    await page.setViewportSize({ width: 1280, height: 300 });
    // A altura do menu anima (200ms) junto com a nav.
    await page.waitForTimeout(400);

    const region = sidebar(page).locator('[data-scroll-region]');
    const { scrolls } = await region.evaluate((element) => ({
      scrolls: element.scrollHeight > element.clientHeight,
    }));
    expect(scrolls).toBe(true);
    await expect(button(page, 'Recolher menu lateral')).toBeInViewport();

    // O último item (o grupo Configurações está aberto), alcançado pelo teclado, entra na área
    // visível do miolo.
    const last = sidebar(page).getByRole('link', { name: 'Leituras das conexões' });
    await last.focus();
    await expect(last).toBeInViewport();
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
    await expect(heading(page, 'Ambientes')).toBeVisible();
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

  test('o grupo Configurações abre em linha no menu empilhado', async ({ page }) => {
    await createAcme(page);
    await button(page, 'Alternar menu lateral').click();
    const group = sidebar(page).getByRole('button', { name: 'Configurações' });

    await group.click();

    await expect(group).toHaveAttribute('aria-expanded', 'true');
    await expect(sidebar(page).getByRole('link', { name: 'Leituras das conexões' })).toBeVisible();
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expectNoHorizontalScroll(page, 'grupo Configurações, 375px');
    await page.screenshot({ path: 'test-results/homologacao/nav-02/grupo-375.png' });

    await sidebar(page).getByRole('link', { name: 'Ambientes' }).click();
    await expect(page).toHaveURL('/p/atlas/configuracoes/ambientes');
    await expect(heading(page, 'Ambientes')).toBeVisible();
    await expectAccessibleScreen(page, 'subpágina Ambientes, 375px');
  });

  test('o grupo Equipe abre para baixo no menu empilhado', async ({ page }) => {
    await createAcme(page);
    await button(page, 'Alternar menu lateral').click();
    const team = teamButton(page);

    await team.click();

    await expect(team).toHaveAttribute('aria-expanded', 'true');
    await expect(team).toBeFocused();
    const overview = sidebar(page).getByRole('link', { name: 'Visão geral' });
    expect((await box(page, overview)).y).toBeGreaterThan((await box(page, team)).y);
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expectNoHorizontalScroll(page, 'grupo Equipe, 375px');
    await page.screenshot({ path: 'test-results/homologacao/nav-03/grupo-375.png' });

    await overview.click();
    await expect(page).toHaveURL('/equipe');
    await expect(heading(page, 'Acme')).toBeVisible();
    await expectNoHorizontalScroll(page, 'Visão geral, 375px');
    await page.screenshot({
      path: 'test-results/homologacao/nav-03/visao-geral-375.png',
      fullPage: true,
    });
    await expectAccessibleScreen(page, 'Visão geral, 375px');
  });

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

test.describe('movimento entre as páginas', () => {
  test.use({ viewport: DESKTOP });

  const card = (page: Page, name: string) => page.getByRole('article', { name, exact: true });
  const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
  const opening = (page: Page) => page.locator('[data-falling]');

  /** O board longo, aberto do zero e já assentado. */
  async function openLongBoard(page: Page) {
    await longPage(page);
    await page.goto('/p/atlas');
    await expect(card(page, 'hml-01')).toBeVisible();
    await expect(opening(page)).toHaveCount(0);
  }

  test('os cards caem na primeira abertura, e depois o que aparece não cai', async ({ page }) => {
    await longPage(page);
    await page.goto('/p/atlas');

    await expect(card(page, 'hml-02')).toHaveCSS('animation-name', 'fall');
    await expect(opening(page)).toHaveCount(0);
    await expect(card(page, 'hml-02')).toHaveCSS('opacity', '1');

    // Reservado, o card é recriado em outra coluna: aparece no lugar, sem cair.
    await page.getByRole('link', { name: 'Reservar hml-02', exact: true }).click();
    const reserve = page.getByRole('dialog', { name: 'Reservar hml-02', exact: true });
    await reserve.getByRole('radio', { name: '4 horas', exact: true }).click();
    await reserve.getByRole('button', { name: /Confirmar reserva/ }).click();
    await expect(reserve).toBeHidden();
    await button(page, 'Fechar').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(card(page, 'hml-02')).toHaveAttribute('data-status', 'reservado');
    await expect(card(page, 'hml-02')).toHaveCSS('animation-name', 'none');
  });

  /** Lido uma vez só: depois que a abertura fecha, nada cai de qualquer jeito. */
  const fall = (piece: Locator) =>
    piece.evaluate((element) => ({
      opening: element.closest('[data-falling]') !== null,
      animation: getComputedStyle(element).animationName,
      delay: getComputedStyle(element).animationDelay,
    }));

  test('entrar num projeto derruba as peças de novo', async ({ page }) => {
    await openLongBoard(page);
    await openNewProject(page);
    await textbox(page, 'Nome do projeto').fill('Lyra');
    await textbox(page, 'Nome do projeto').press('Enter');
    await expect(page).toHaveURL('/p/lyra');
    await expect(opening(page)).toHaveCount(0);

    await goToProject(page, 'atlas');

    await expect(card(page, 'hml-02')).toHaveCSS('animation-name', 'fall');
  });

  test('com movimento reduzido, nada cai', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await longPage(page);
    await page.goto('/p/atlas');
    await expect(card(page, 'hml-01')).toBeVisible();

    expect(await fall(card(page, 'hml-01'))).toMatchObject({ opening: true, animation: 'none' });
  });

  test('numa lista longa, nenhuma peça espera mais de 12 passos', async ({ page }) => {
    await longPage(page);
    await page.goto('/p/atlas');
    // O último card da segunda coluna ocupada: grupo e posição somados passam de 12.
    const last = card(page, 'hml-39');
    await expect(last).toBeVisible();

    expect(await fall(last)).toEqual({ opening: true, animation: 'fall', delay: '0.54s' });
  });

  test('página nova começa no topo, e o Voltar devolve a posição', async ({ page }) => {
    await openLongBoard(page);
    const menu = sidebar(page);
    const settings = menu.getByRole('link', { name: 'Ambientes', exact: true });
    const board = menu.getByRole('link', { name: 'Board', exact: true });

    // Uma ida e volta antes: com a tela e os dados já carregados, o destino nasce longo. Numa
    // página curta o navegador sobe sozinho, e o teste não provaria nada.
    await menu.getByRole('button', { name: 'Configurações' }).click();
    await settings.click();
    await expect(page.getByText('hml-40', { exact: true })).toBeAttached();
    await board.click();
    await expect(card(page, 'hml-01')).toBeVisible();

    await scrollBy(page, 600);
    await navHidden(page);
    const left = await scrollY(page);
    expect(left).toBeGreaterThan(0);

    await settings.click();

    await expect(heading(page, 'Ambientes')).toBeVisible();
    await expect.poll(() => scrollY(page)).toBe(0);
    await navShown(page);
    await expect(page.locator('[data-page-enter]')).toHaveCSS('opacity', '1');

    await page.goBack();
    await expect(heading(page, 'Board')).toBeVisible();
    await expect.poll(() => scrollY(page)).toBe(left);
  });

  test('abrir e fechar um ambiente no meio da página não mexe na rolagem', async ({ page }) => {
    await openLongBoard(page);
    const link = page.getByRole('link', { name: 'hml-11', exact: true });
    await link.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    const before = await scrollY(page);
    expect(before, 'o card precisa estar abaixo da dobra').toBeGreaterThan(0);

    await link.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await scrollY(page)).toBe(before);

    await button(page, 'Fechar').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await scrollY(page)).toBe(before);
  });
});
