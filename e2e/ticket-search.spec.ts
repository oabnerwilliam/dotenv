// Reservar escolhendo o ticket na busca do gerenciador, de ponta a ponta. A plataforma de tarefas
// não existe no teste: a resposta da busca é interceptada. A API não consegue ler o ticket ao
// salvar (a plataforma fictícia não tem adaptador) e grava o que a tela mandou.
import { expect, test, type Page } from '@playwright/test';
import { expectAccessibleScreen, seriousViolations } from './support/a11y';
import { resetDb, withTestDb } from './support/db';
import { loginAs } from './support/login';
import { seedProject } from './support/seed';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
const SHOTS = 'test-results/homologacao/11-ticket';

const ATLAS = {
  project: 'atlas',
  services: [{ name: 'ui' }, { name: 'server' }],
  environments: [
    { name: 'Vega', branches: { ui: 'main', server: 'main' }, deployedMinutesAgo: 120 },
  ],
};

const ticket = (key: string, title: string, status: string) => ({
  key,
  title,
  status,
});

test.beforeEach(async () => {
  await resetDb();
});

async function openReserve(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await page.getByRole('button', { name: 'Criar equipe', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nenhum ambiente ainda' })).toBeVisible();
  await seedProject(ATLAS);
  // Uma conexão de tarefas fictícia escolhida para o projeto.
  await withTestDb(async (client) => {
    await client.query(`
      WITH c AS (
        INSERT INTO connections (id, team_id, kind, provider, name, base_url, credential_cipher)
        SELECT gen_random_uuid(), team_id, 'tracker', 'plataforma_t', 'Tarefas da Acme',
               'https://tarefas.acme.example', 'x'
        FROM projects
        RETURNING id
      )
      UPDATE projects SET tracker_connection_id = (SELECT id FROM c)`);
  });
  const queries: string[] = [];
  await page.route('http://localhost:3333/projects/atlas/tickets?*', (route) => {
    const q = new URL(route.request().url()).searchParams.get('q') ?? '';
    queries.push(q);
    const all = [
      ticket('AC-1234', 'Nova tela de checkout', 'Em teste'),
      ticket('AC-1236', 'Checkout: cupom de desconto no carrinho', 'Em andamento'),
    ];
    return route.fulfill({
      json: {
        available: true,
        tickets: all.filter((item) => item.key.includes(q) || item.title.includes(q)),
      },
    });
  });
  await page.goto('/p/atlas/ambientes/vega?acao=reservar');
  const dialog = page.getByRole('dialog', { name: 'Reservar Vega' });
  await expect(dialog).toBeVisible();
  return { dialog, queries };
}

test('em 375px, só com o teclado: busca, escolhe, reserva com o ticket ligado', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const { dialog, queries } = await openReserve(page);
  const combo = dialog.getByRole('combobox', { name: 'Ticket (opcional)' });
  await expect(combo).toBeFocused();

  await page.keyboard.type('AC-123');
  const list = dialog.getByRole('listbox', { name: 'Tickets encontrados' });
  await expect(list.getByRole('option')).toHaveCount(2);
  await page.screenshot({ path: `${SHOTS}-busca-375.png` });
  expect(await seriousViolations(page), 'lista aberta').toEqual([]);
  // Uma busca, depois da espera: não uma por tecla.
  expect(queries).toEqual(['AC-123']);

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(list.getByRole('option', { name: /AC-1236/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.keyboard.press('Enter');

  const group = dialog.getByRole('group', { name: 'Ticket (opcional)' });
  await expect(group.getByText('AC-1236')).toBeVisible();
  await expect(group.getByRole('button', { name: 'Digitar à mão' })).toBeFocused();
  await page.screenshot({ path: `${SHOTS}-ligado-375.png` });
  await expectAccessibleScreen(page, 'reservar com ticket ligado');
  // `expectAccessibleScreen` termina em 375 x 667: volta à altura do teste.
  await page.setViewportSize({ width: 375, height: 740 });
  await dialog.getByRole('button', { name: /Confirmar reserva/ }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();

  const envModal = page.getByRole('dialog', { name: 'Ambiente Vega' });
  await expect(envModal.getByText('AC-1236').first()).toBeVisible();
  await expect(envModal.getByText('Checkout: cupom de desconto no carrinho').first()).toBeVisible();
});

test('Esc fecha a lista e mantém o modal; Enter sem opção ativa envia o que foi digitado', async ({
  page,
}) => {
  const { dialog } = await openReserve(page);

  await page.keyboard.type('AC-9');
  // O aviso aparece na caixa (só visual) e é anunciado pela região de status.
  const notice = dialog
    .locator('[aria-hidden="true"]')
    .getByText(/Nenhum ticket encontrado para “AC-9”/);
  await expect(notice).toBeVisible();
  await expect(
    dialog.getByRole('status').filter({ hasText: /Nenhum ticket encontrado/ }),
  ).toHaveCount(1);
  await page.screenshot({ path: `${SHOTS}-vazia-desktop.png` });
  expect(await seriousViolations(page), 'aviso aberto').toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(notice).toBeHidden();
  await expect(dialog.getByRole('combobox')).toHaveAttribute('aria-expanded', 'false');

  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('dialog', { name: 'Ambiente Vega' }).getByText('AC-9').first(),
  ).toBeVisible();
});
