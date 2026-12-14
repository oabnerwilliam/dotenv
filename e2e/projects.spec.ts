// Projetos e navegação de ponta a ponta: navegador, web, API e banco de testes.
import { expect, test, type Page } from '@playwright/test';
import { expectAccessibleScreen, expectNoHorizontalScroll } from './support/a11y';
import { resetDb } from './support/db';
import { loginAs } from './support/login';
import { openNewProject, projectSelect } from './support/projectSelect';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };

const DESKTOP = { width: 1280, height: 720 };
const PHONE = { width: 375, height: 667 };

// Cada teste começa sem equipe, sem depender da ordem de execução.
test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const textbox = (page: Page, name: string) => page.getByRole('textbox', { name });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });
const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Menu lateral' });
const sectionsNav = (page: Page) => page.getByRole('navigation', { name: 'Seções do projeto' });
const toggle = (page: Page) => button(page, 'Alternar menu lateral');

/** Entra como dona e cria a equipe pela tela, chegando ao primeiro projeto. */
async function createTeam(page: Page, team: string, project: string, owner = OWNER) {
  await loginAs(page, owner);
  await page.goto('/onboarding/equipe');
  await textbox(page, 'Nome da equipe').fill(team);
  await textbox(page, 'Primeiro projeto').fill(project);
  await button(page, 'Criar equipe').click();
  await expect(heading(page, 'Board')).toBeVisible();
}

/** Cria um projeto pelo seletor da nav, enviando com Enter (o botão fica fora do `<form>`). */
async function createProject(page: Page, name: string, slug?: string) {
  await openNewProject(page);
  await expect(textbox(page, 'Nome do projeto')).toBeFocused();
  await textbox(page, 'Nome do projeto').fill(name);
  if (slug) await textbox(page, 'Endereço').fill(slug);
  await textbox(page, 'Nome do projeto').press('Enter');
}

/**
 * O fechamento do modal mexe no foco num passo à parte: um `toBeFocused` imediato passaria mesmo
 * que o foco fosse tirado do título logo depois.
 */
async function expectTitleKeepsFocus(page: Page) {
  await expect(dialog(page, 'Novo projeto')).toBeHidden();
  await expect(heading(page, 'Board')).toBeFocused();
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));
  await expect(heading(page, 'Board')).toBeFocused();
}

/** Abre uma subpágina das Configurações pelo grupo do menu lateral. */
async function openSettingsPage(page: Page, name = 'Projeto') {
  const group = sectionsNav(page).getByRole('button', { name: 'Configurações' });
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.click();
  await sectionsNav(page).getByRole('link', { name, exact: true }).click();
}

test('criar pelo seletor leva o foco ao título, de qualquer tela e largura', async ({ page }) => {
  await createTeam(page, 'Acme', 'Atlas');

  // Menu recolhido, a partir de outra seção do projeto.
  await page.goto('/p/atlas/configuracoes/projeto');
  await button(page, 'Recolher menu lateral').click();
  await createProject(page, 'Vega');
  await expect(page).toHaveURL('/p/vega');
  await expectTitleKeepsFocus(page);

  // Fora de um projeto, enviando pelo botão do rodapé.
  await page.goto('/equipe/membros');
  await openNewProject(page);
  await textbox(page, 'Nome do projeto').fill('Lyra');
  await button(page, 'Criar projeto').press('Enter');
  await expect(page).toHaveURL('/p/lyra');
  await expectTitleKeepsFocus(page);

  // No endereço que ainda não existia: o caminho não muda, só a tela.
  await page.goto('/p/hydra');
  await expect(heading(page, 'Projeto não encontrado')).toBeVisible();
  await createProject(page, 'Hydra');
  await expect(page).toHaveURL('/p/hydra');
  await expectTitleKeepsFocus(page);

  // Tela estreita, com o menu aberto por cima.
  await page.setViewportSize(PHONE);
  await button(page, 'Expandir menu lateral').waitFor({ state: 'hidden' });
  await toggle(page).click();
  await createProject(page, 'Orion');
  await expect(page).toHaveURL('/p/orion');
  await expectTitleKeepsFocus(page);
});

test('criar, renomear e arquivar um projeto', async ({ page }) => {
  await createTeam(page, 'Acme', 'Atlas');

  await createProject(page, 'Draco');
  await expect(page).toHaveURL('/p/draco');
  // O botão do menu continua na tela: o modal não pode devolver o foco a ele.
  await expectTitleKeepsFocus(page);
  await page.reload();
  await expect(sectionsNav(page).getByTitle('Draco')).toBeVisible();

  // O endereço é único na equipe: a repetição volta no próprio campo.
  await createProject(page, 'Outro Draco', 'draco');
  await expect(textbox(page, 'Endereço')).toHaveAccessibleDescription(
    /Este endereço já é usado por um projeto, mesmo que arquivado\./,
  );
  await page.keyboard.press('Escape');
  await expect(projectSelect(page)).toBeFocused();

  await openSettingsPage(page);
  await button(page, 'Renomear').click();
  await expect(textbox(page, 'Nome do projeto')).toHaveValue('Draco');
  await textbox(page, 'Nome do projeto').fill('Draco Web');
  await textbox(page, 'Nome do projeto').press('Enter');
  await expect(dialog(page, 'Renomear projeto')).toBeHidden();
  await expect(button(page, 'Renomear')).toBeFocused();
  await page.reload();
  await expect(sectionsNav(page).getByTitle('Draco Web')).toBeVisible();
  await expect(page).toHaveURL('/p/draco/configuracoes/projeto');

  await button(page, 'Arquivar').click();
  await button(page, 'Arquivar projeto').click();
  await expect(page).toHaveURL('/p/atlas');
  await expect(heading(page, 'Board')).toBeFocused();
  await expect(sectionsNav(page).getByTitle('Atlas')).toBeVisible();
  await page.reload();
  await expect(sectionsNav(page).getByTitle('Atlas')).toBeVisible();
  // O arquivado sai do seletor.
  await projectSelect(page).click();
  await expect(page.getByRole('option', { name: 'atlas', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: 'draco', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.goto('/p/draco');
  await expect(heading(page, 'Projeto não encontrado')).toBeVisible();
  await page.getByRole('link', { name: 'Voltar ao início' }).click();
  await expect(page).toHaveURL('/p/atlas');

  // O último também pode ser arquivado; a equipe fica sem projeto até criar outro.
  await openSettingsPage(page);
  await button(page, 'Arquivar').click();
  await expect(dialog(page, 'Arquivar projeto')).toContainText('último projeto da equipe');
  await button(page, 'Arquivar projeto').click();
  await expect(page).toHaveURL('/');
  await expect(heading(page, 'Nenhum projeto ainda')).toBeFocused();
  await page.reload();
  await expect(heading(page, 'Nenhum projeto ainda')).toBeVisible();

  await button(page, 'Criar projeto').click();
  await textbox(page, 'Nome do projeto').fill('Lyra');
  await textbox(page, 'Nome do projeto').press('Enter');
  await expect(page).toHaveURL('/p/lyra');
  await expect(heading(page, 'Board')).toBeFocused();
});

test('equipe sem projeto cria o primeiro pelo seletor, só com teclado', async ({ page }) => {
  await createTeam(page, 'Acme', 'Atlas');
  await openSettingsPage(page);
  await button(page, 'Arquivar').click();
  await button(page, 'Arquivar projeto').click();
  await expect(heading(page, 'Nenhum projeto ainda')).toBeFocused();
  // Sem projeto, o seletor fica ativo só para criar, e o menu lateral não tem seções.
  await expect(projectSelect(page)).toBeEnabled();
  await expect(projectSelect(page)).toContainText('nenhum');
  await expect(sectionsNav(page)).toHaveCount(0);

  // Do começo da página, Tab passa pelo botão do menu e pelo logo até o seletor.
  await page.reload();
  await expect(heading(page, 'Nenhum projeto ainda')).toBeVisible();
  for (let step = 0; step < 3; step += 1) await page.keyboard.press('Tab');
  await expect(projectSelect(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('option', { name: 'Novo projeto' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(textbox(page, 'Nome do projeto')).toBeFocused();
  await page.keyboard.type('Lyra');
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL('/p/lyra');
  await expectTitleKeepsFocus(page);
  await expect(sectionsNav(page).getByTitle('Lyra')).toBeVisible();
});

test('o menu lateral recolhido continua assim ao recarregar', async ({ page }) => {
  await createTeam(page, 'Acme', 'Atlas');
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');

  // Pelo teclado, o foco segue para o botão que substitui o usado.
  await button(page, 'Recolher menu lateral').press('Enter');
  await expect(button(page, 'Expandir menu lateral')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(button(page, 'Recolher menu lateral')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
  await page.reload();
  await expect(button(page, 'Expandir menu lateral')).toBeVisible();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');

  // Na tela estreita, o recolhido não ocupa espaço; aberto, continua aberto ao recarregar.
  await page.setViewportSize(PHONE);
  await expect(sidebar(page)).toBeHidden();
  await toggle(page).click();
  await expect(sidebar(page)).toBeVisible();
  await page.reload();
  await expect(sidebar(page)).toBeVisible();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');

  // Recolhido na tela estreita, o menu some: o foco vai ao botão da nav.
  await button(page, 'Recolher menu lateral').press('Enter');
  await expect(sidebar(page)).toBeHidden();
  await expect(toggle(page)).toBeFocused();
});

test('sem escolha salva, o menu começa fechado na tela estreita', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await createTeam(page, 'Acme', 'Atlas');

  await expect(sidebar(page)).toBeHidden();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
});

// O jsdom não mede layout nem cor: contraste, tamanho e quebra de linha só no navegador.
test('casca, menu do usuário e modais são acessíveis', async ({ page }) => {
  test.slow();
  // Nomes no limite, com e sem espaços, e endereços de 40 letras.
  const team = 'Acme Laboratório de Homologação Integrada';
  const first = 'Atlas Plataforma de Homologação Integrada Multisserviço';
  const unbroken = `Vega${'x'.repeat(56)}`;
  const owner = { ...OWNER, name: `Dona${'x'.repeat(60)} Acme` };
  await createTeam(page, team, first, owner);
  await createProject(page, unbroken, 'v'.repeat(40));
  await expect(page).toHaveURL(`/p/${'v'.repeat(40)}`);
  await expect(heading(page, 'Board')).toBeVisible();
  await expectAccessibleScreen(page, 'board, menu sem escolha salva');

  // Menu aberto nas duas larguras.
  await page.setViewportSize(PHONE);
  await toggle(page).click();
  await expectAccessibleScreen(page, 'board, menu aberto');

  await page.setViewportSize(DESKTOP);
  await button(page, 'Recolher menu lateral').click();
  await expectAccessibleScreen(page, 'board, menu recolhido');
  await page.setViewportSize(DESKTOP);
  await button(page, 'Expandir menu lateral').click();

  await page.getByRole('combobox', { name: 'Projeto' }).click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await expectAccessibleScreen(page, 'seletor de projeto aberto');
  await page.keyboard.press('Escape');

  const avatar = page.getByRole('button', { name: owner.name, exact: true });
  await avatar.click();
  const menu = page.getByRole('menu', { name: owner.name });
  await expect(menu).toContainText(`Equipe ${team}`);
  await expectAccessibleScreen(page, 'menu do usuário');
  // O painel rola por dentro: sobra horizontal nele não aparece na checagem da página. A
  // conferência termina em 375px, a largura em que o nome sem espaços precisa quebrar.
  expect(await menu.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(avatar).toBeFocused();

  // Clique fora também fecha, e o foco volta.
  await avatar.click();
  await page.mouse.click(5, 300);
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(avatar).toBeFocused();

  // Ordem do Tab, também com a nav em duas linhas.
  await page.setViewportSize(PHONE);
  await page.reload();
  await expect(heading(page, 'Board')).toBeVisible();
  for (const control of [
    toggle(page),
    page.getByRole('link', { name: '.env, início' }),
    page.getByRole('combobox', { name: 'Projeto' }),
    avatar,
  ]) {
    await page.keyboard.press('Tab');
    await expect(control).toBeFocused();
  }

  await page.setViewportSize(DESKTOP);
  await openNewProject(page);
  await expectAccessibleScreen(page, 'novo projeto');
  await button(page, 'Criar projeto').click();
  await expect(textbox(page, 'Nome do projeto')).toHaveAttribute('aria-invalid', 'true');
  await expectAccessibleScreen(page, 'novo projeto com erros');
  await page.keyboard.press('Escape');

  await page.setViewportSize(DESKTOP);
  await sectionsNav(page).getByRole('link', { name: 'Histórico' }).click();
  await expect(heading(page, 'Histórico')).toBeVisible();
  await expectAccessibleScreen(page, 'histórico');

  await page.setViewportSize(DESKTOP);
  await openSettingsPage(page);
  await expect(heading(page, 'Projeto')).toBeVisible();
  await expectAccessibleScreen(page, 'configurações, projeto');

  await button(page, 'Renomear').click();
  await expectAccessibleScreen(page, 'renomear projeto');
  await page.keyboard.press('Escape');

  await button(page, 'Arquivar').click();
  await expectAccessibleScreen(page, 'arquivar projeto');
  await page.keyboard.press('Escape');

  await page.goto('/equipe/membros');
  await expect(heading(page, 'Membros')).toBeVisible();
  await expectAccessibleScreen(page, 'membros');

  await page.goto(`/p/${'z'.repeat(200)}`);
  await expect(heading(page, 'Projeto não encontrado')).toBeVisible();
  await expectAccessibleScreen(page, 'projeto não encontrado');
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 667 });
    await expectNoHorizontalScroll(page, `não encontrado, ${width}px`);
  }
});

test('equipe sem projeto é acessível, e o menu do usuário só tem as contas', async ({ page }) => {
  await createTeam(page, 'Acme', 'Atlas');
  await page.goto('/p/atlas/configuracoes/projeto');
  await button(page, 'Arquivar').click();
  await expectAccessibleScreen(page, 'arquivar o último projeto');
  await button(page, 'Arquivar projeto').click();
  await expect(heading(page, 'Nenhum projeto ainda')).toBeVisible();
  await expectAccessibleScreen(page, 'nenhum projeto');

  await page.getByRole('button', { name: OWNER.name, exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Sair' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /Membros|Conexões|Configurações/ })).toHaveCount(
    0,
  );
  await expectAccessibleScreen(page, 'menu do usuário sem projeto');
});
