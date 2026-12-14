// Várias contas no mesmo navegador, de ponta a ponta. A ida ao Google fica de fora: a segunda conta
// é gravada no navegador como se já tivesse sido adicionada (`addSavedAccount`).
import { expect, test, type Page } from '@playwright/test';
import { expectAccessibleScreen } from './support/a11y';
import { resetDb } from './support/db';
import { addSavedAccount, loginAs } from './support/login';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
const STRANGER = { email: 'estranho@acme.example', name: 'Pessoa de Fora' };

// Cada teste começa sem equipe, sem depender da ordem de execução.
test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const avatar = (page: Page) => page.getByRole('button', { name: OWNER.name, exact: true });
const menuItem = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: true });
const account = (page: Page, name: string) =>
  page.getByRole('menuitemradio', { name: new RegExp(name) });
const NO_ACCESS = 'Você não tem acesso a esta equipe';

/** A dona com a equipe criada, no board, e a conta de uma pessoa de fora salva no navegador. */
async function enterWithTwoAccounts(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await page.getByRole('button', { name: 'Criar equipe' }).click();
  await expect(heading(page, 'Board')).toBeVisible();
  await addSavedAccount(page, STRANGER);
}

/** Segura o logout no Supabase, para olhar a tela no meio da saída. */
async function holdLogout(page: Page) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  const calls = { count: 0 };
  await page.route('**/auth/v1/logout*', async (route) => {
    if (route.request().method() === 'POST') {
      calls.count += 1;
      await released;
    }
    await route.continue();
  });
  return { calls, release: () => release() };
}

const sessionKeys = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('env.auth')));

test('trocar de conta e sair volta à anterior', async ({ page }) => {
  await enterWithTwoAccounts(page);

  await avatar(page).click();
  await expect(account(page, OWNER.name)).toHaveAttribute('aria-checked', 'true');
  await account(page, STRANGER.name).click();

  await expect(page).toHaveURL('/sem-permissao');
  await expect(heading(page, NO_ACCESS)).toBeVisible();
  await expect(page.getByText(STRANGER.email)).toBeVisible();

  const logout = await holdLogout(page);
  const signOut = page.getByRole('button', { name: 'Sair', exact: true });
  await signOut.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Saindo…');
  await expect(signOut).toBeDisabled();
  await expect(signOut).toBeFocused();
  await page.keyboard.press('Enter');
  await signOut.click({ force: true });
  logout.release();

  await expect(page).toHaveURL('/p/atlas');
  await expect(heading(page, 'Board')).toBeVisible();
  expect(logout.calls.count).toBe(1);
  await avatar(page).click();
  await expect(menuItem(page, 'Adicionar conta')).toBeVisible();
  await expect(page.getByRole('menuitemradio')).toHaveCount(0);
  await expect(page.getByRole('menu')).not.toContainText(STRANGER.email);
  await expect(menuItem(page, 'Sair de todas as contas')).toHaveCount(0);
});

// O jsdom não tem foco nem ponteiro de verdade: o comportamento do menu do Radix é conferido aqui.
test('pelo menu, sair mantém o item focado até terminar', async ({ page }) => {
  await enterWithTwoAccounts(page);
  const logout = await holdLogout(page);
  await avatar(page).click();
  const signOut = page.getByRole('menuitem', { name: /^Sair(saindo…| saindo…)?$/ });

  await signOut.focus();
  await page.keyboard.press('Enter');

  await expect(signOut).toContainText('saindo…');
  await expect(signOut).toBeDisabled();
  await expect(signOut).toBeFocused();
  await expect(signOut).toHaveCSS('cursor', 'not-allowed');
  await expect(account(page, STRANGER.name)).toBeDisabled();
  await expect(page.getByRole('status').filter({ hasText: 'Saindo…' })).toHaveCount(1);
  await page.keyboard.press('Enter');
  await signOut.click({ force: true });
  await account(page, STRANGER.name).click({ force: true });
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page).toHaveURL('/p/atlas');
  logout.release();

  // A única outra conta é a de fora da equipe.
  await expect(page).toHaveURL('/sem-permissao');
  expect(logout.calls.count).toBe(1);
});

test('a segunda aba acompanha a troca', async ({ page, context }) => {
  await enterWithTwoAccounts(page);
  const other = await context.newPage();
  await other.goto('/p/atlas/historico');
  await expect(heading(other, 'Histórico')).toBeVisible();

  await avatar(page).click();
  await account(page, STRANGER.name).click();

  await expect(heading(page, NO_ACCESS)).toBeVisible();
  await expect(other).toHaveURL('/sem-permissao');
  await expect(other.getByText(STRANGER.email)).toBeVisible();
});

test('sair de todas limpa o navegador', async ({ page }) => {
  await enterWithTwoAccounts(page);

  await avatar(page).click();
  await menuItem(page, 'Sair de todas as contas').click();

  await expect(page).toHaveURL('/login');
  await expect(heading(page, 'Entrar no .env')).toBeVisible();
  expect(await sessionKeys(page)).toEqual([]);

  await page.goto('/');
  await expect(page).toHaveURL('/login');
  await expect(heading(page, 'Entrar no .env')).toBeVisible();
});

test('falha ao adicionar mostra o aviso, que fecha levando o foco ao título', async ({ page }) => {
  await enterWithTwoAccounts(page);
  // O que "Adicionar conta" anota antes de ir ao Google.
  await page.evaluate(() => sessionStorage.setItem('env.conta-nova', `env.auth.${'9'.repeat(32)}`));

  await page.goto('/auth/callback?error=access_denied&error_description=Texto+de+fora');

  await expect(page).toHaveURL('/p/atlas');
  await expect(page.getByRole('alert')).toContainText('Não foi possível adicionar a conta');
  await expect(page.locator('body')).not.toContainText('Texto de fora');
  await expectAccessibleScreen(page, 'aviso de conta');
  await page.getByRole('button', { name: 'Fechar aviso' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(heading(page, 'Board')).toBeFocused();
});

test('o menu com contas é acessível e cabe em 375px', async ({ page }) => {
  await enterWithTwoAccounts(page);
  await avatar(page).click();
  await expect(page.getByRole('menuitemradio')).toHaveCount(2);

  await expectAccessibleScreen(page, 'menu com contas');
});
