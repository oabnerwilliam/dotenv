// Importar serviços e ambientes da plataforma, de ponta a ponta no navegador. A plataforma não
// existe no teste: as respostas dela (lista de repositórios e de ambientes) são interceptadas.
import { expect, test, type Page } from '@playwright/test';
import {
  expectAccessibleScreen,
  expectNoHorizontalScroll,
  expectTargetSizes,
} from './support/a11y';
import { resetDb, withTestDb } from './support/db';
import { loginAs } from './support/login';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
const API = 'http://localhost:3333/projects/atlas';

test.beforeEach(async () => {
  await resetDb();
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const opener = (page: Page, panel: string) =>
  page
    .getByRole('region', { name: panel, exact: true })
    .getByRole('button', { name: 'Importar da plataforma', exact: true });

async function openSettings(page: Page, subpage: 'servicos' | 'ambientes') {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe', exact: true }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto', exact: true }).fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Board' })).toBeVisible();
  await withTestDb(async (client) => {
    await client.query(`
      WITH c AS (
        INSERT INTO connections (id, team_id, kind, provider, name, credential_cipher)
        SELECT gen_random_uuid(), team_id, 'code', 'plataforma_a', 'Código da Acme', 'x' FROM projects
        RETURNING id
      )
      UPDATE projects SET code_connection_id = (SELECT id FROM c)`);
  });
  await page.goto(`/p/atlas/configuracoes/${subpage}`);
  await expect(
    button(page, subpage === 'servicos' ? 'Novo serviço' : 'Novo ambiente'),
  ).toBeVisible();
}

const repo = (name: string) => ({
  externalId: `acme/${name}`,
  name,
  url: `https://git.acme.example/acme/${name}`,
  defaultBranch: 'main',
});

test('importar serviços só com o teclado, sem nada marcado de início', async ({ page }) => {
  await page.route(`${API}/repositories`, (route) =>
    route.fulfill({
      json: { repositories: [repo('atlas-ui'), repo('atlas-server')], complete: true },
    }),
  );
  let sent: unknown = null;
  await page.route(`${API}/import/services`, async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      json: {
        created: [
          {
            id: '5e0b8f4e-7b6c-4c53-9a45-4d9b7e3a1c11',
            name: 'atlas-server',
            repositoryExternalId: 'acme/atlas-server',
            repositoryUrl: 'https://git.acme.example/acme/atlas-server',
            baseBranch: 'main',
            order: 0,
            version: 0,
          },
        ],
        skipped: [],
      },
    });
  });
  await openSettings(page, 'servicos');

  const trigger = opener(page, 'Serviços');
  await trigger.focus();
  await page.keyboard.press('Enter');
  const modal = page.getByRole('dialog', { name: 'Importar serviços da plataforma' });
  await expect(modal.getByRole('checkbox', { name: /atlas-ui/ })).not.toBeChecked();
  await expect(modal.getByRole('checkbox', { name: /atlas-server/ })).not.toBeChecked();
  await expectAccessibleScreen(page, 'importar serviços');
  await page.screenshot({ path: 'test-results/homologacao/09-importar-servicos.png' });

  // Com nada marcado, o botão não envia.
  const idle = modal.getByRole('button', { name: 'Importar serviços' });
  await idle.focus();
  await page.keyboard.press('Enter');
  await expect(idle).toBeFocused();
  expect(sent).toBeNull();

  await modal.getByRole('checkbox', { name: /atlas-server/ }).focus();
  await page.keyboard.press('Space');
  await expect(modal.getByText('1 de 2 selecionados')).toBeVisible();
  await modal.getByRole('button', { name: 'Importar 1 serviço' }).focus();
  await page.keyboard.press('Enter');

  await expect(modal).toBeHidden();
  expect(sent).toEqual({ repositories: ['acme/atlas-server'] });
  await expect(trigger).toBeFocused();
});

test('importar ambientes em 375px: sem rolagem lateral e com alvos de 44px', async ({ page }) => {
  await page.route(`${API}/import/environments`, (route) =>
    route.fulfill({
      json: {
        environments: [
          {
            name: 'homolog-com-um-nome-bem-comprido-aqui',
            services: ['ui', 'server'],
            imported: false,
          },
          { name: 'sandbox', services: ['server'], imported: false },
        ],
        failed: [],
        ignored: 0,
      },
    }),
  );
  await openSettings(page, 'ambientes');
  await page.setViewportSize({ width: 375, height: 667 });

  await opener(page, 'Ambientes').click();
  const modal = page.getByRole('dialog', { name: 'Importar ambientes da plataforma' });
  await expect(modal.getByRole('checkbox', { name: /sandbox/ })).toBeVisible();
  await expectNoHorizontalScroll(page, 'importar ambientes, 375px');
  await expectTargetSizes(modal, 'importar ambientes, 375px');
  await expectAccessibleScreen(page, 'importar ambientes');
  await page.screenshot({ path: 'test-results/homologacao/09-importar-ambientes-375.png' });
});
