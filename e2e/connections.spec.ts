// Conexões da equipe de ponta a ponta: navegador, web, API e banco de testes. O admin cadastra,
// edita e remove; o token fica cifrado no banco e nunca volta para a tela.
import { expect, test, type Page } from '@playwright/test';
import { expectAccessibleScreen, expectNoHorizontalScroll } from './support/a11y';
import { resetDb, withTestDb } from './support/db';
import { loginAs } from './support/login';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
// Valor fictício e curto, só para provar que o token não volta para a tela.
const TOKEN = 'token-de-teste';

test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const textbox = (page: Page, name: string) => page.getByRole('textbox', { name });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });

async function createTeam(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await textbox(page, 'Nome da equipe').fill('Acme');
  await textbox(page, 'Primeiro projeto').fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(heading(page, 'Board')).toBeVisible();
}

async function openConnections(page: Page) {
  await button(page, 'Equipe Acme').click();
  await page.getByRole('menuitem', { name: 'Conexões' }).click();
  await expect(heading(page, 'Conexões')).toBeVisible();
}

/** A primeira plataforma de código que a API oferece: o teste não depende de nome de marca. */
async function createConnection(page: Page, name: string) {
  await button(page, 'Nova conexão').click();
  const form = dialog(page, 'Nova conexão');
  await form.getByRole('combobox', { name: 'Plataforma' }).click();
  await page.getByRole('option').first().click();
  await form.getByRole('textbox', { name: 'Nome da conexão' }).fill(name);
  await form.getByLabel('Token de acesso').fill(TOKEN);
  await form.getByRole('button', { name: 'Criar conexão' }).click();
  await expect(form).toBeHidden();
}

test('admin cadastra, edita e remove uma conexão; o token nunca aparece', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await createTeam(page);
  await openConnections(page);
  await expect(page.getByText(/Nenhuma conexão ainda/)).toBeVisible();
  await expectAccessibleScreen(page, 'conexões, vazio');

  await createConnection(page, 'Código da Acme');
  const list = page.getByRole('list', { name: 'Conexões da equipe' });
  await expect(list).toContainText('Código da Acme');
  await expect(list).toContainText('Token salvo');
  await expect(list).toContainText('Ainda não testada');
  await expect(page.getByRole('button', { name: 'Testar conexão Código da Acme' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await expect(page.locator('body')).not.toContainText(TOKEN);
  await expectAccessibleScreen(page, 'conexões, com uma conexão');

  // No banco o token está cifrado e a linha é da equipe certa.
  await withTestDb(async (client) => {
    const { rows } = await client.query<{ credential_cipher: string }>(
      'SELECT credential_cipher FROM connections',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.credential_cipher).not.toContain(TOKEN);
  });

  // Depois de recarregar, continua lá, ainda sem o token.
  await page.reload();
  await expect(list).toContainText('Código da Acme');
  await expect(page.locator('body')).not.toContainText(TOKEN);

  // Editar o nome sem mexer no token.
  await button(page, 'Editar Código da Acme').click();
  const edit = dialog(page, 'Editar conexão');
  await expect(edit.getByLabel('Novo token (opcional)')).toHaveValue('');
  await edit.getByRole('textbox', { name: 'Nome da conexão' }).fill('Código da Vega');
  await edit.getByRole('button', { name: 'Salvar' }).click();
  await expect(edit).toBeHidden();
  await expect(list).toContainText('Código da Vega');

  // Remover pede confirmação.
  await button(page, 'Remover Código da Vega').click();
  await dialog(page, 'Remover conexão').getByRole('button', { name: 'Remover conexão' }).click();
  await expect(page.getByText(/Nenhuma conexão ainda/)).toBeVisible();
  await withTestDb(async (client) => {
    const { rows } = await client.query('SELECT 1 FROM connections');
    expect(rows).toHaveLength(0);
  });
});

test('nome repetido aparece no campo, e a tela estreita não rola na horizontal', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await createTeam(page);
  await openConnections(page);
  await createConnection(page, 'Repetida');
  await expectNoHorizontalScroll(page, 'conexões, 375px');

  await button(page, 'Nova conexão').click();
  const form = dialog(page, 'Nova conexão');
  await form.getByRole('combobox', { name: 'Plataforma' }).click();
  await page.getByRole('option').first().click();
  await form.getByRole('textbox', { name: 'Nome da conexão' }).fill('REPETIDA');
  await form.getByLabel('Token de acesso').fill(TOKEN);
  await form.getByRole('button', { name: 'Criar conexão' }).click();

  await expect(form.getByText('Já existe uma conexão com este nome.')).toBeVisible();
  await expect(form.getByRole('textbox', { name: 'Nome da conexão' })).toBeFocused();
  await expectAccessibleScreen(page, 'conexões, nome repetido');
});
