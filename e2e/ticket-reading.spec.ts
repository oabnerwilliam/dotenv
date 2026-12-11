// A aba Tarefas das "Leituras das conexões", de ponta a ponta: a aba na URL, o teclado, e os
// estados da leitura dos tickets. A plataforma de tarefas não existe no teste: sem conexão, a API
// responde de verdade ("indisponível"); os demais estados vêm de respostas interceptadas.
import { expect, test, type Page } from '@playwright/test';
import {
  expectAccessibleScreen,
  expectNoHorizontalScroll,
  expectTargetSizes,
  VIEWPORTS,
} from './support/a11y';
import { resetDb } from './support/db';
import { loginAs } from './support/login';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
const SHOTS = 'test-results/homologacao/24-leituras';
const READING_URL = 'http://localhost:3333/projects/atlas/ticket-reading';

const reading = (extra: object = {}) => ({
  available: true,
  connectionName: 'Tarefas da Acme',
  ticketCount: 3,
  status: 'ok',
  reason: null,
  readAt: new Date(Date.now() - 4 * 60_000).toISOString(),
  ...extra,
});

// Cada teste cria a equipe pela tela e percorre dois tamanhos de tela com o axe: com folga.
test.setTimeout(120_000);

test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page) =>
  page.getByRole('heading', { level: 1, name: 'Leituras das conexões' });
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const tasksPanel = (page: Page) => page.getByRole('tabpanel', { name: 'Tarefas' });

async function createTeam(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await page.getByRole('button', { name: 'Criar equipe', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Board' })).toBeVisible();
}

test('a aba vai e volta pelo teclado, mora no endereço e sobrevive ao recarregar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await createTeam(page);
  await page.goto('/p/atlas/configuracoes/leituras');
  await expect(heading(page)).toBeVisible();
  await expect(tab(page, 'Código')).toHaveAttribute('aria-selected', 'true');

  await tab(page, 'Código').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'Tarefas')).toBeFocused();
  await expect(tab(page, 'Tarefas')).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/\/configuracoes\/leituras\?leitura=tarefas$/);
  // Sem conexão de tarefas, a API diz que a leitura não está disponível.
  await expect(tasksPanel(page).getByText(/ainda não lê os tickets/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Atualizar agora', exact: true })).toHaveCount(0);

  await page.reload();
  await expect(tab(page, 'Tarefas')).toHaveAttribute('aria-selected', 'true');
  await expect(tasksPanel(page)).toBeVisible();

  await tab(page, 'Código').focus();
  await page.keyboard.press('Home');
  await expect(tab(page, 'Código')).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/\/configuracoes\/leituras$/);

  // Link direto com valor desconhecido: abre Código.
  await page.goto('/p/atlas/configuracoes/leituras?leitura=outra');
  await expect(tab(page, 'Código')).toHaveAttribute('aria-selected', 'true');
});

test('sem conexão de tarefas, a aba explica o que fazer, em desktop e em 375px', async ({
  page,
}) => {
  await createTeam(page);
  for (const { name, size } of VIEWPORTS) {
    await page.setViewportSize(size);
    await page.goto('/p/atlas/configuracoes/leituras?leitura=tarefas');
    await expect(heading(page)).toBeVisible();
    await expect(tasksPanel(page).getByText(/ainda não lê os tickets/)).toBeVisible();
    await expectAccessibleScreen(page, `leituras, tarefas indisponível, ${name}`);
    await expectNoHorizontalScroll(page, `leituras, tarefas indisponível, ${name}`);
    await page.getByRole('region', { name: 'Leituras das conexões' }).screenshot({
      path: `${SHOTS}-indisponivel-${name}.png`,
    });
  }
});

test('lido, falhou, aguardando e atualizando: cada estado em texto, em desktop e em 375px', async ({
  page,
}) => {
  await createTeam(page);
  const states = [
    { key: 'lido', body: reading(), text: 'Lido' },
    {
      key: 'falhou',
      body: reading({ status: 'error', reason: 'invalid_credential' }),
      text: 'Falhou',
      reason: 'O gerenciador de tarefas recusou o token da conexão.',
    },
    {
      key: 'aguardando',
      body: reading({ status: 'pending', readAt: null }),
      text: 'Aguardando a primeira leitura',
    },
    {
      key: 'sem-tickets',
      body: reading({ ticketCount: 0, status: 'pending', readAt: null }),
      text: 'Nenhum ambiente segue um ticket do gerenciador',
    },
  ];
  for (const state of states) {
    await page.unroute(READING_URL).catch(() => undefined);
    await page.route(READING_URL, (route) => route.fulfill({ json: state.body }));
    for (const { name, size } of VIEWPORTS) {
      await page.setViewportSize(size);
      await page.goto('/p/atlas/configuracoes/leituras?leitura=tarefas');
      await expect(heading(page)).toBeVisible();
      await expect(tasksPanel(page).getByText(state.text)).toBeVisible();
      if (state.reason) await expect(tasksPanel(page).getByText(state.reason)).toBeVisible();
      await expectAccessibleScreen(page, `leituras, tarefas ${state.key}, ${name}`);
      await expectNoHorizontalScroll(page, `leituras, tarefas ${state.key}, ${name}`);
      await expectTargetSizes(tasksPanel(page), `leituras, tarefas ${state.key}, ${name}`);
      await page.getByRole('region', { name: 'Leituras das conexões' }).screenshot({
        path: `${SHOTS}-${state.key}-${name}.png`,
      });
    }
  }
});

test('"Atualizar agora" pelo teclado: um pedido só, estado novo e aviso', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await createTeam(page);
  let current = reading({ status: 'error', reason: 'unavailable' });
  let posts = 0;
  await page.route(READING_URL, (route) => route.fulfill({ json: current }));
  await page.route(`${READING_URL}/refresh`, async (route) => {
    posts += 1;
    await new Promise((resolve) => setTimeout(resolve, 1500));
    current = reading({ readAt: new Date().toISOString() });
    await route.fulfill({ json: current });
  });
  await page.goto('/p/atlas/configuracoes/leituras?leitura=tarefas');
  await expect(tasksPanel(page).getByText('Falhou')).toBeVisible();

  const refresh = page.getByRole('button', { name: 'Atualizar agora', exact: true });
  await refresh.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  const busy = page.getByRole('button', { name: 'Atualizando…', exact: true });
  await expect(busy).toBeDisabled();
  await page.getByRole('region', { name: 'Leituras das conexões' }).screenshot({
    path: `${SHOTS}-atualizando-desktop.png`,
  });

  await expect(tasksPanel(page).getByText('Lido')).toBeVisible();
  await expect(tasksPanel(page).getByText('Leitura atualizada.')).toBeVisible();
  await expect(refresh).toBeEnabled();
  expect(posts).toBe(1);
});

test('recarregar no meio de "Atualizar agora" não quebra a tela', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await createTeam(page);
  await page.route(READING_URL, (route) => route.fulfill({ json: reading() }));
  await page.route(`${READING_URL}/refresh`, () => new Promise(() => undefined));
  await page.goto('/p/atlas/configuracoes/leituras?leitura=tarefas');
  await page.getByRole('button', { name: 'Atualizar agora', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Atualizando…', exact: true })).toBeVisible();

  await page.reload();
  await expect(tasksPanel(page).getByText('Lido')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Atualizar agora', exact: true })).toBeEnabled();
});
