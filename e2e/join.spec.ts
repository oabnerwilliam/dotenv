// Entrar em uma equipe de ponta a ponta: busca, pedido, aprovação, convite recusado e saída. Cada
// pessoa usa um contexto de navegador próprio, com a própria sessão.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { expectAccessibleScreen, expectNoHorizontalScroll } from './support/a11y';
import { resetDb } from './support/db';
import { loginAs } from './support/login';
import { openTeamPage } from './support/teamPages';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
const NEWCOMER = { email: 'diana@acme.example', name: 'Diana Mota' };

const DESKTOP = { width: 1280, height: 720 };

test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string, level = 1) => page.getByRole('heading', { level, name });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });

/** Entra como dona, cria a equipe pela tela e chega ao primeiro projeto. */
async function createTeam(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(heading(page, 'Board')).toBeVisible();
}

/** Liga "Aparecer na busca" na Visão geral. */
async function showInSearch(page: Page) {
  await openTeamPage(page, 'Visão geral');
  const toggle = page.getByRole('switch', { name: 'Oculta da busca' });
  await toggle.click();
  await expect(page.getByRole('switch', { name: 'Aparece na busca' })).toBeChecked();
}

/** Abre um navegador para quem ainda não tem equipe. */
async function newcomer(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await context.newPage();
  await loginAs(page, NEWCOMER);
  await page.goto('/onboarding/entrar');
  await expect(heading(page, 'Entrar em uma equipe')).toBeVisible();
  return page;
}

test('pedido de entrada: busca, pedido, aprovação e acesso ao board', async ({ page, browser }) => {
  await createTeam(page);

  // Oculta, a equipe não aparece na busca.
  const guest = await newcomer(browser);
  const search = guest.getByRole('searchbox', { name: 'Nome da equipe' });
  await search.fill('acm');
  await expect(guest.getByText(/Nenhuma equipe encontrada para “acm”/)).toBeVisible();

  await showInSearch(page);

  // Liberada, aparece: só o nome e o endereço.
  await search.fill('acme');
  const result = guest.getByRole('list', { name: 'Equipes encontradas' }).getByRole('listitem');
  await expect(result).toHaveCount(1);
  await expect(result).toContainText('Acme');
  await expectAccessibleScreen(guest, 'entrar em equipe, com resultado');
  await expectNoHorizontalScroll(guest);

  await button(guest, /^Pedir para entrar na equipe Acme/).click();
  await expect(heading(guest, 'Pedido enviado', 2)).toBeVisible();
  await expect(guest.getByRole('searchbox')).toHaveCount(0);

  // A dona vê o selo no menu e o pedido em Membros.
  await page.reload();
  // Na Visão geral o grupo está aberto: o selo aparece no item "Membros".
  await expect(
    page
      .getByRole('navigation', { name: 'Equipe' })
      .getByRole('link', { name: /Membros.*1 pedido esperando/ }),
  ).toBeVisible();
  await openTeamPage(page, 'Membros');
  const requests = page.getByRole('list', { name: /Pedidos de entrada/ });
  await expect(requests).toContainText(NEWCOMER.name);
  await expect(requests).toContainText(NEWCOMER.email);
  await expectAccessibleScreen(page, 'membros, com pedido');

  await button(page, new RegExp(`^Aprovar o pedido de ${NEWCOMER.name}`)).click();
  const approve = dialog(page, 'Aprovar pedido');
  await expect(approve.getByRole('radio', { name: 'Membro' })).toBeChecked();
  await approve.getByRole('button', { name: 'Aprovar', exact: true }).click();
  await expect(approve).toBeHidden();
  await expect(page.getByText(/Nenhum pedido esperando/)).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Pessoas na equipe' }).getByText(NEWCOMER.email),
  ).toBeVisible();

  // A pessoa recarrega e já está na equipe.
  await guest.goto('/');
  await expect(heading(guest, 'Board')).toBeVisible();
  await guest.context().close();
});

test('cancelar o pedido libera a busca; recusar deixa pedir de novo', async ({ page, browser }) => {
  await createTeam(page);
  await showInSearch(page);
  const guest = await newcomer(browser);

  const ask = async () => {
    await guest.getByRole('searchbox', { name: 'Nome da equipe' }).fill('acme');
    await button(guest, /^Pedir para entrar na equipe Acme/).click();
    await expect(heading(guest, 'Pedido enviado', 2)).toBeVisible();
  };

  await ask();
  await button(guest, 'Cancelar pedido').click();
  await expect(guest.getByRole('searchbox', { name: 'Nome da equipe' })).toBeVisible();

  await ask();
  await openTeamPage(page, 'Membros');
  await button(page, new RegExp(`^Recusar o pedido de ${NEWCOMER.name}`)).click();
  await dialog(page, 'Recusar pedido').getByRole('button', { name: 'Recusar pedido' }).click();
  await expect(page.getByText(/Nenhum pedido esperando/)).toBeVisible();
  await expect(heading(page, 'Pedidos de entrada', 2)).toBeFocused();

  // A pessoa vê que pode pedir de novo.
  await guest.reload();
  await expect(guest.getByRole('searchbox', { name: 'Nome da equipe' })).toBeVisible();
  await guest.context().close();
});

test('convite recusado some da lista; sair da equipe leva à escolha de equipe', async ({
  page,
  browser,
}) => {
  await createTeam(page);
  await openTeamPage(page, 'Membros');
  await page.getByRole('textbox', { name: 'E-mail' }).fill(NEWCOMER.email);
  await page.getByRole('textbox', { name: 'E-mail' }).press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Convite criado' })).toBeVisible();

  const guest = await newcomer(browser);
  await expect(guest.getByText(NEWCOMER.email, { exact: true })).toBeVisible();
  await expect(guest.getByText(/Convidado por Dona Acme/)).toBeVisible();
  await button(guest, /^Recusar o convite da equipe Acme/).click();
  await expect(guest.getByText(/Nenhum convite para este e-mail/)).toBeVisible();

  // A dona é a única pessoa: sair deixa a equipe vazia.
  await openTeamPage(page, 'Visão geral');
  await button(page, 'Sair da equipe').click();
  const leave = dialog(page, 'Sair da equipe');
  await expect(leave).toContainText('Você é a única pessoa da equipe');
  await leave.getByRole('button', { name: 'Sair da equipe' }).click();
  await expect(page).toHaveURL('/onboarding');
  await expect(heading(page, 'Você ainda não faz parte de uma equipe')).toBeFocused();
  await guest.context().close();
});
