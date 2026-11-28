// Membros e convites de ponta a ponta: navegador, web, API e banco de testes. Dona e convidada
// usam contextos de navegador separados, cada uma com a própria sessão.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { expectAccessibleScreen, expectNoHorizontalScroll } from './support/a11y';
import { resetDb } from './support/db';
import { loginAs } from './support/login';
import type { TestUser } from './support/supabase';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
const GUEST = { email: 'convidada@acme.example', name: 'Convidada Acme' };

const DESKTOP = { width: 1280, height: 720 };

// Cada teste começa sem equipe, sem depender da ordem de execução.
test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const section = (page: Page, name: string) => page.getByRole('heading', { level: 2, name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const textbox = (page: Page, name: string) => page.getByRole('textbox', { name });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });
const people = (page: Page) => page.getByRole('list', { name: 'Pessoas na equipe' });
const invites = (page: Page) => page.getByRole('list', { name: 'Convites pendentes' });
const noAccess = (page: Page) => heading(page, 'Você não tem acesso a esta equipe');

/** Os botões de uma linha dizem de quem ela é: "Remover Nome (e-mail)". */
const rowButton = (page: Page, action: string, { name, email }: TestUser) =>
  button(page, `${action} ${name} (${email})`);
const removeButton = (page: Page, user: TestUser) => rowButton(page, 'Remover', user);
const promoteButton = (page: Page, user: TestUser) => rowButton(page, 'Tornar admin:', user);
const demoteButton = (page: Page, user: TestUser) => rowButton(page, 'Tornar membro:', user);

/** Entra como dona e cria a equipe pela tela, chegando ao primeiro projeto. */
async function createTeam(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await textbox(page, 'Nome da equipe').fill('Acme');
  await textbox(page, 'Primeiro projeto').fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(heading(page, 'Board')).toBeVisible();
}

/** Vai a "Membros" pelo menu da equipe, sem recarregar a página. */
async function openMembers(page: Page) {
  await button(page, 'Equipe Acme').click();
  await page.getByRole('menuitem', { name: 'Membros' }).click();
}

async function invite(page: Page, email: string, role: 'Membro' | 'Admin' = 'Membro') {
  await textbox(page, 'E-mail').fill(email);
  if (role === 'Admin') {
    await page.getByRole('combobox', { name: 'Papel' }).click();
    await page.getByRole('option', { name: 'Admin' }).click();
  }
  await textbox(page, 'E-mail').press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Convite criado' })).toBeVisible();
}

/**
 * Controla uma consulta da API: ela falha até `recover()`, e `hold()` segura a resposta para olhar
 * a tela no meio da tentativa. A recusa é 400 porque o app repete sozinho um erro 500.
 */
async function controlReads(page: Page, url: string) {
  let failing = true;
  let gate = Promise.resolve();
  let open = () => {};
  let count = 0;
  await page.route(url, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    count += 1;
    await gate;
    if (!failing) return route.fallback();
    await route.fulfill({
      status: 400,
      // A API é outra origem: sem o cabeçalho, o navegador trataria como falha de rede.
      headers: { 'access-control-allow-origin': new URL(page.url()).origin },
      json: { code: 'INTERNAL', message: 'Falha de teste.' },
    });
  });
  return {
    count: () => count,
    hold() {
      gate = new Promise<void>((resolve) => (open = resolve));
    },
    release: () => open(),
    fail() {
      failing = true;
    },
    recover() {
      failing = false;
    },
  };
}

/**
 * Com a faixa de falha na tela: tenta pelo teclado, falha mantendo o foco no botão e depois
 * consegue. Durante a tentativa o botão parece desativado e ignora novos acionamentos.
 */
async function retryTwice(page: Page, reads: Awaited<ReturnType<typeof controlReads>>) {
  const retry = button(page, 'Tentar de novo');
  await retry.focus();
  const before = reads.count();
  reads.hold();
  await page.keyboard.press('Enter');
  await expect(retry).toBeDisabled();
  await expect(retry).toBeFocused();
  await expect(retry).toHaveCSS('opacity', '0.5');
  await expect(retry).toHaveCSS('cursor', 'not-allowed');
  await page.keyboard.press('Enter');
  await retry.click({ force: true });
  reads.release();
  await expect(retry).toBeEnabled();
  await expect(retry).toBeFocused();
  expect(reads.count()).toBe(before + 1);

  reads.recover();
  await page.keyboard.press('Enter');
  await expect(retry).toBeHidden();
}

/** Abre outro navegador para a convidada, que entra e aceita o convite no primeiro acesso. */
async function joinAs(browser: Browser, user: TestUser): Promise<Page> {
  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await context.newPage();
  await loginAs(page, user);
  await page.goto('/');
  await expect(heading(page, 'Board')).toBeVisible();
  return page;
}

/** Segura as gravações até `release()`, para olhar a tela no meio do envio. */
async function holdWrites(page: Page) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/(members|invites)(\/[^/]+)?$/, async (route) => {
    const request = route.request();
    // Só os pedidos à API: o documento `/equipe/membros` e as consultas seguem direto.
    if (['POST', 'PATCH', 'DELETE'].includes(request.method())) await released;
    await route.fallback();
  });
  return {
    async release() {
      release();
      await page.unrouteAll({ behavior: 'wait' });
    },
  };
}

test('convite ponta a ponta', async ({ page, browser }) => {
  await createTeam(page);
  await openMembers(page);
  await expect(heading(page, 'Membros')).toBeVisible();
  await expect(page.getByText('Nenhum convite pendente.')).toBeVisible();

  // Com maiúsculas: a API guarda normalizado, e é assim que o e-mail aparece.
  await invite(page, 'Convidada@Acme.Example');
  await expect(textbox(page, 'E-mail')).toHaveValue('');
  await expect(textbox(page, 'E-mail')).toBeFocused();
  await expect(invites(page).getByText(GUEST.email, { exact: true })).toBeVisible();

  const guest = await joinAs(browser, GUEST);
  await openMembers(guest);
  await expect(people(guest).getByRole('listitem')).toHaveCount(2);
  await expect(people(guest).getByText(OWNER.email)).toBeVisible();
  await expect(people(guest).getByText('(você)')).toBeVisible();
  await expect(guest.getByText('Nenhum convite pendente.')).toBeVisible();
  await expect(guest.getByText('Só admins convidam pessoas')).toBeVisible();
  await expect(textbox(guest, 'E-mail')).toHaveCount(0);
  await expect(guest.getByRole('main').getByRole('button')).toHaveCount(0);
  // A convidada sai de "Membros": voltar para lá, depois, consulta a API de novo.
  await guest.getByRole('navigation', { name: 'Projetos' }).getByRole('link').first().click();
  await expect(heading(guest, 'Board')).toBeVisible();

  // Para a dona, o pendente virou membro.
  await page.reload();
  await expect(people(page).getByText(GUEST.email)).toBeVisible();
  await expect(page.getByText('Nenhum convite pendente.')).toBeVisible();

  // Nada acontece antes de confirmar, e desistir devolve o foco.
  await removeButton(page, GUEST).click();
  await expect(dialog(page, 'Remover membro')).toContainText(GUEST.email);
  await page.keyboard.press('Escape');
  await expect(removeButton(page, GUEST)).toBeFocused();
  await expect(people(page).getByRole('listitem')).toHaveCount(2);

  await removeButton(page, GUEST).click();
  await button(page, 'Remover membro').click();
  await expect(dialog(page, 'Remover membro')).toBeHidden();
  await expect(people(page).getByRole('listitem')).toHaveCount(1);
  await expect(section(page, 'Pessoas na equipe')).toBeFocused();

  // A próxima ação dentro do app, sem recarregar, já é recusada.
  await openMembers(guest);
  await expect(guest).toHaveURL('/sem-permissao');
  await expect(noAccess(guest)).toBeFocused();
  await guest.reload();
  await expect(noAccess(guest)).toBeVisible();
  await expect(guest).toHaveURL('/sem-permissao');
  await guest.context().close();
});

// O jsdom não tira o foco de um botão que fica desativado: só o navegador mostra isso.
test('o foco não se perde durante o envio nem depois de uma falha', async ({ page }) => {
  await createTeam(page);
  await openMembers(page);
  await invite(page, GUEST.email);

  // Formulário: durante o envio o foco fica no botão, que não envia de novo; no fim, vai ao campo.
  await textbox(page, 'E-mail').fill('lyra@acme.example');
  let sent = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/invites')) sent += 1;
  });
  const inviting = await holdWrites(page);
  const submit = button(page, 'Convidar');
  await submit.focus();
  await page.keyboard.press('Enter');
  await expect(submit).toBeDisabled();
  await expect(submit).toBeFocused();
  await expect(submit).toHaveCSS('opacity', '0.5');
  await page.keyboard.press('Enter');
  await submit.click({ force: true });
  await textbox(page, 'E-mail').press('Enter');
  await submit.focus();
  await inviting.release();
  await expect(textbox(page, 'E-mail')).toBeFocused();
  await expect(submit).toBeEnabled();
  await expect(invites(page).getByRole('listitem')).toHaveCount(2);
  expect(sent).toBe(1);

  // Falha dentro do modal: a dona é a única admin.
  await demoteButton(page, OWNER).click();
  const modal = dialog(page, 'Tornar membro');
  const confirm = modal.getByRole('button', { name: 'Tornar membro' });
  const rebaixar = await holdWrites(page);
  await confirm.focus();
  await page.keyboard.press('Enter');
  await expect(confirm).toBeDisabled();
  await expect(modal.getByRole('status')).toHaveText('Mudando o papel…');
  await expect(modal.locator(':focus')).toHaveCount(1);
  // O Tab continua preso no modal.
  for (let step = 0; step < 4; step++) {
    await page.keyboard.press('Tab');
    await expect(modal.locator(':focus')).toHaveCount(1);
  }
  await confirm.page().keyboard.press('Shift+Tab');
  await expect(modal.locator(':focus')).toHaveCount(1);
  await rebaixar.release();
  await expect(modal.getByText('A equipe precisa de pelo menos um admin.')).toBeVisible();
  await expect(modal.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(demoteButton(page, OWNER)).toBeFocused();

  // Com o ponteiro e sem sair do botão: o foco também fica no modal, e o Esc funciona no envio.
  await button(page, `Cancelar convite de ${GUEST.email}`).click();
  const cancel = dialog(page, 'Cancelar convite');
  const cancelling = await holdWrites(page);
  await cancel.getByRole('button', { name: 'Cancelar convite' }).click();
  await expect(cancel.getByRole('status')).toHaveText('Cancelando o convite…');
  await expect(cancel.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(cancel).toBeHidden();
  await expect(button(page, `Cancelar convite de ${GUEST.email}`)).toBeFocused();
  await cancelling.release();
  // A linha some com o foco nela: ele vai para o título da seção.
  await expect(invites(page).getByRole('listitem')).toHaveCount(1);
  await expect(section(page, 'Convites pendentes')).toBeFocused();
});

test('"Tentar de novo" nos membros não perde o foco', async ({ page }) => {
  await createTeam(page);
  const reads = await controlReads(page, 'http://localhost:3333/members');

  // Falha ao carregar: no sucesso, a faixa some e o foco vai à lista de pessoas.
  await openMembers(page);
  await expect(page.getByText('Não foi possível carregar os membros')).toBeVisible();
  await retryTwice(page, reads);
  await expect(section(page, 'Pessoas na equipe')).toBeFocused();

  // Falha ao atualizar, depois de um convite: os dados continuam na tela.
  reads.fail();
  await invite(page, GUEST.email);
  await expect(page.getByText('Não foi possível atualizar os membros')).toBeVisible();
  await retryTwice(page, reads);
  await expect(section(page, 'Pessoas na equipe')).toBeFocused();
});

test('"Tentar de novo" nos projetos não perde o foco', async ({ page }) => {
  await createTeam(page);
  const reads = await controlReads(page, 'http://localhost:3333/projects');
  const failure = page
    .getByRole('alert')
    .filter({ hasText: 'Não foi possível carregar os projetos' });

  // Falha ao carregar: no sucesso, o foco vai ao título da página que chega.
  await page.reload();
  await expect(failure).toBeVisible();
  await retryTwice(page, reads);
  await expect(heading(page, 'Board')).toBeFocused();

  // Pelo início, que redireciona ao projeto depois que a lista chega.
  reads.fail();
  await page.goto('/');
  await expect(failure).toBeVisible();
  await retryTwice(page, reads);
  await expect(heading(page, 'Board')).toBeFocused();

  // Falha ao atualizar, depois de renomear: a tela continua.
  await page.getByRole('link', { name: 'Configurações', exact: true }).click();
  reads.fail();
  await button(page, 'Renomear').click();
  await textbox(page, 'Nome do projeto').fill('Vega');
  await textbox(page, 'Nome do projeto').press('Enter');
  await expect(page.getByText('Não foi possível atualizar os projetos')).toBeVisible();
  await retryTwice(page, reads);
  await expect(heading(page, 'Configurações')).toBeFocused();
});

test('remover a si mesmo leva a "sem permissão", com o foco no título', async ({
  page,
  browser,
}) => {
  await createTeam(page);
  await openMembers(page);
  await invite(page, GUEST.email, 'Admin');
  const guest = await joinAs(browser, GUEST);
  await guest.context().close();
  await page.reload();

  await removeButton(page, OWNER).click();
  await expect(dialog(page, 'Remover seu acesso')).toContainText('Acme');
  await button(page, 'Remover meu acesso').click();
  await expect(page).toHaveURL('/sem-permissao');
  await expect(noAccess(page)).toBeFocused();
  await page.reload();
  await expect(noAccess(page)).toBeVisible();
});

// O jsdom não mede layout nem cor: contraste, tamanho e quebra de linha só no navegador.
test('membros é acessível', async ({ page, browser }) => {
  test.slow();
  // Nome e e-mails longos e sem espaços.
  const long = {
    email: `convidada${'x'.repeat(50)}@acme.example`,
    name: `Convidada${'y'.repeat(70)}`,
  };
  const pending = `pendente.${'z'.repeat(50)}@acme.example`;

  await createTeam(page);
  await openMembers(page);
  await expect(page.getByText('Nenhum convite pendente.')).toBeVisible();
  await expectAccessibleScreen(page, 'membros, sem convites');
  await page.setViewportSize(DESKTOP);

  await textbox(page, 'E-mail').fill('sem-arroba');
  await button(page, 'Convidar').click();
  await expect(textbox(page, 'E-mail')).toHaveAttribute('aria-invalid', 'true');
  await expectAccessibleScreen(page, 'membros, erro de formato');
  await page.setViewportSize(DESKTOP);

  await invite(page, long.email);
  await invite(page, pending);
  const guest = await joinAs(browser, long);
  await openMembers(guest);
  await expect(people(guest).getByText(long.name)).toBeVisible();
  await expectAccessibleScreen(guest, 'membros, visão de membro');
  await guest.setViewportSize({ width: 320, height: 667 });
  await expectNoHorizontalScroll(guest, 'visão de membro, 320px');
  await guest.context().close();

  await page.reload();
  await expect(people(page).getByText(long.name)).toBeVisible();
  await expectAccessibleScreen(page, 'membros, visão de admin');
  await page.setViewportSize({ width: 320, height: 667 });
  await expectNoHorizontalScroll(page, 'visão de admin, 320px');
  await page.setViewportSize(DESKTOP);

  await textbox(page, 'E-mail').fill(pending);
  await textbox(page, 'E-mail').press('Enter');
  await expect(textbox(page, 'E-mail')).toHaveAccessibleDescription(
    /Já existe um convite pendente para este e-mail\./,
  );
  await expectAccessibleScreen(page, 'membros, já convidado');
  await page.setViewportSize(DESKTOP);

  await invite(page, 'vega@acme.example');
  await expectAccessibleScreen(page, 'membros, convite criado');
  await page.setViewportSize(DESKTOP);

  /** Abre um modal, confere nas três larguras e fecha com Esc. */
  async function checkModal(open: () => Promise<void>, title: string, screen: string) {
    await page.setViewportSize(DESKTOP);
    await open();
    await expect(dialog(page, title)).toBeVisible();
    await expectAccessibleScreen(page, screen);
    await page.setViewportSize({ width: 320, height: 667 });
    await expectNoHorizontalScroll(page, `${screen}, 320px`);
    await page.keyboard.press('Escape');
    await expect(dialog(page, title)).toBeHidden();
    await page.setViewportSize(DESKTOP);
  }

  await checkModal(
    () => button(page, `Cancelar convite de ${pending}`).click(),
    'Cancelar convite',
    'cancelar convite',
  );
  await checkModal(() => removeButton(page, long).click(), 'Remover membro', 'remover membro');
  await checkModal(
    () => removeButton(page, OWNER).click(),
    'Remover seu acesso',
    'remover a si mesmo',
  );
  await checkModal(() => promoteButton(page, long).click(), 'Tornar admin', 'tornar admin');
  await checkModal(() => demoteButton(page, OWNER).click(), 'Tornar membro', 'rebaixar a si mesmo');

  // A recusa do último admin aparece dentro do modal.
  await checkModal(
    async () => {
      await removeButton(page, OWNER).click();
      await button(page, 'Remover meu acesso').click();
      await expect(page.getByText('A equipe precisa de pelo menos um admin.')).toBeVisible();
    },
    'Remover seu acesso',
    'último admin',
  );

  // Com outro admin, o rebaixamento de outra pessoa ganha o próprio texto.
  await promoteButton(page, long).click();
  await dialog(page, 'Tornar admin').getByRole('button', { name: 'Tornar admin' }).click();
  await expect(demoteButton(page, long)).toBeFocused();
  await checkModal(() => demoteButton(page, long).click(), 'Tornar membro', 'tornar membro');
});
