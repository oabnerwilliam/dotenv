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
  // A primeira plataforma de código já tem adaptador: o botão está ativo. O clique não entra no
  // e2e, porque chamaria a plataforma de verdade; a chamada é coberta nos testes da API.
  const testButton = page.getByRole('button', { name: 'Testar conexão Código da Acme' });
  await expect(testButton).toHaveText('Testar');
  await expect(testButton).not.toHaveAttribute('aria-disabled', 'true');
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

test('projeto escolhe a conexão, o serviço aponta o repositório e a conexão em uso não sai', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await createTeam(page);
  await openConnections(page);
  await createConnection(page, 'Código da Acme');

  // Painel Projeto: escolher a conexão de código.
  await page.goto('/p/atlas/configuracoes/projeto');
  const project = page.getByRole('region', { name: 'Projeto' });
  const code = project.getByRole('combobox', { name: 'Conexão de código' });
  await expect(code).toContainText('Nenhuma');
  await code.click();
  await page.getByRole('option', { name: /Código da Acme/ }).click();
  await expect(project.getByRole('status')).toContainText('Conexões salvas.');
  await expect(code).toContainText('Código da Acme');
  await expectAccessibleScreen(page, 'configurações, projeto com conexão');

  // Serviço: o caminho do repositório fica salvo na conexão do projeto.
  await page.goto('/p/atlas/configuracoes/servicos');
  await button(page, 'Novo serviço').click();
  const modal = dialog(page, 'Novo serviço');
  await modal.getByRole('textbox', { name: 'Nome do serviço' }).fill('ui');
  await modal
    .getByRole('textbox', { name: 'Caminho do repositório (opcional)' })
    .fill('acme/atlas-ui');
  await modal
    .getByRole('textbox', { name: 'Endereço do repositório (opcional)' })
    .fill('https://example.com/acme/atlas-ui');
  await modal.getByRole('button', { name: 'Criar serviço' }).click();
  await expect(modal).toBeHidden();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Serviços' })).toContainText('acme/atlas-ui');
  await withTestDb(async (client) => {
    const { rows } = await client.query<{ repository_external_id: string; repository_url: string }>(
      'SELECT repository_external_id, repository_url FROM services',
    );
    expect(rows).toEqual([
      {
        repository_external_id: 'acme/atlas-ui',
        repository_url: 'https://example.com/acme/atlas-ui',
      },
    ]);
  });

  // 375px, sem rolagem horizontal.
  await page.setViewportSize({ width: 375, height: 800 });
  await expectNoHorizontalScroll(page, 'configurações, 375px');
  await page.screenshot({ path: 'test-results/homologacao/03-projeto-conexoes-375.png' });
  await page.setViewportSize({ width: 1280, height: 720 });

  // A conexão em uso não pode ser removida; o recado diz quem a usa.
  await openConnections(page);
  await page.getByRole('button', { name: 'Remover Código da Acme' }).click();
  const remove = dialog(page, 'Remover conexão');
  await remove.getByRole('button', { name: 'Remover conexão' }).click();
  await expect(remove.getByRole('alert')).toContainText('em uso por 1 projeto (Atlas)');
  await remove.getByRole('button', { name: 'Cancelar' }).click();

  // Tirar a conexão do projeto libera a remoção.
  await page.goto('/p/atlas/configuracoes/projeto');
  await project.getByRole('combobox', { name: 'Conexão de código' }).click();
  await page.getByRole('option', { name: 'Nenhuma' }).click();
  await expect(project.getByRole('status')).toContainText('Conexões salvas.');
  // O repositório do serviço continua salvo, só que somente leitura.
  await page.goto('/p/atlas/configuracoes/servicos');
  await expect(page.getByRole('region', { name: 'Serviços' })).toContainText('acme/atlas-ui');
  await openConnections(page);
  await page.getByRole('button', { name: 'Remover Código da Acme' }).click();
  await dialog(page, 'Remover conexão').getByRole('button', { name: 'Remover conexão' }).click();
  await expect(page.getByText(/Nenhuma conexão ainda/)).toBeVisible();
});
