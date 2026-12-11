// O aviso do pipeline de ponta a ponta: o admin gera o token na tela, o "pipeline" (uma chamada
// HTTP) avisa um deploy e o aviso aparece. O token nunca fica guardado no banco.
import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  expectAccessibleScreen,
  expectNoHorizontalScroll,
  expectTargetSizes,
  VIEWPORTS,
} from './support/a11y';
import { resetDb, withTestDb } from './support/db';
import { loginAs } from './support/login';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
const INGEST_URL = 'http://localhost:3333/ingest/deploys';

test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const panel = (page: Page) => page.getByRole('region', { name: 'Aviso do pipeline' });
const readingPanel = (page: Page) => page.getByRole('region', { name: 'Leituras das conexões' });

async function createTeam(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(heading(page, 'Board')).toBeVisible();
}

async function openPanel(page: Page) {
  await page.goto('/p/atlas/configuracoes/aviso-do-pipeline');
  await expect(heading(page, 'Aviso do pipeline')).toBeVisible();
  await expect(panel(page)).toBeVisible();
}

async function openReading(page: Page) {
  await page.goto('/p/atlas/configuracoes/leituras');
  await expect(heading(page, 'Leituras das conexões')).toBeVisible();
}

/** Gera o token pela tela e devolve o valor mostrado. */
async function generateToken(page: Page): Promise<string> {
  await button(page, 'Gerar token').click();
  const box = panel(page).getByRole('group', { name: 'Token gerado. Copie agora.' });
  await expect(box).toBeFocused();
  const token = await box.locator('code').innerText();
  expect(token).toMatch(/^envp_[A-Za-z0-9_-]{43}$/);
  return token;
}

const notify = (page: Page, token: string, body: object) =>
  page.request.post(INGEST_URL, { headers: { Authorization: `Bearer ${token}` }, data: body });

test('admin gera o token, o pipeline avisa um deploy e o aviso aparece', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await createTeam(page);
  await openPanel(page);
  await expect(panel(page).getByText(/Nenhum token gerado/)).toBeVisible();
  await expect(panel(page).getByText(/Nenhum deploy registrado ainda/)).toBeVisible();
  await expectAccessibleScreen(page, 'aviso do pipeline, sem token');

  const token = await generateToken(page);
  await expectAccessibleScreen(page, 'aviso do pipeline, token novo');
  await page.setViewportSize({ width: 1280, height: 720 });
  await panel(page).screenshot({
    path: 'test-results/homologacao/aviso-do-pipeline-token-novo.png',
  });

  // No banco, só o hash: o valor nunca é guardado.
  await withTestDb(async (client) => {
    const { rows } = await client.query<{ token_hash: string }>(
      'SELECT token_hash FROM ingest_tokens',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.token_hash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  // O "pipeline" avisa. Ambiente e serviço não existem no cadastro: o aviso é aceito e fica
  // marcado como sem correspondência.
  const accepted = await notify(page, token, {
    environment: 'lyra',
    service: 'api',
    branch: 'feat/ABC-12-frete',
    commit: 'a1b2c3d4',
  });
  expect(accepted.status()).toBe(202);
  expect(await accepted.json()).toMatchObject({ environmentMatched: false, serviceMatched: false });

  // Depois de recarregar, o token some da tela (só o prefixo) e o aviso está na lista.
  await page.reload();
  await expect(panel(page)).toBeVisible();
  await expect(page.locator('body')).not.toContainText(token);
  await expect(panel(page).getByText(`${token.slice(0, 9)}…`)).toBeVisible();
  const list = panel(page).getByRole('list', { name: 'Deploys recentes' });
  await expect(list).toContainText('feat/ABC-12-frete');
  await expect(list).toContainText('Ambiente sem correspondência');
  await expect(list).toContainText('Serviço sem correspondência');
  await expectAccessibleScreen(page, 'aviso do pipeline, com avisos');
  await page.setViewportSize({ width: 1280, height: 720 });
  await panel(page).screenshot({
    path: 'test-results/homologacao/aviso-do-pipeline-com-avisos.png',
  });

  // Os trechos citam o segredo, nunca o token.
  const snippet = panel(page).locator('pre');
  await expect(snippet).toContainText('ENV_INGEST_TOKEN');
  // O primeiro trecho usa a action pública, que leva só a base e acrescenta o caminho do aviso.
  await expect(snippet).toContainText(`url: '${INGEST_URL.replace('/ingest/deploys', '')}'`);
  await expect(snippet).toContainText('notify-deploy@v2');
  await expect(snippet).not.toContainText(token);
});

test('trocar o token invalida o antigo na hora', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await createTeam(page);
  await openPanel(page);
  const first = await generateToken(page);
  expect(
    (await notify(page, first, { environment: 'a', service: 'b', branch: 'c' })).status(),
  ).toBe(202);

  // Só com teclado: abre o modal, confirma e o foco vai para o valor novo.
  await button(page, 'Gerar de novo').focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Gerar um novo token?' });
  await expect(dialog).toBeVisible();
  await expectAccessibleScreen(page, 'aviso do pipeline, trocar token');
  await dialog.getByRole('button', { name: 'Gerar novo token' }).click();
  await expect(dialog).toBeHidden();
  const box = panel(page).getByRole('group', { name: 'Token gerado. Copie agora.' });
  await expect(box).toBeFocused();
  const second = await box.locator('code').innerText();
  expect(second).not.toBe(first);

  const old = await notify(page, first, { environment: 'a', service: 'b', branch: 'c' });
  expect(old.status()).toBe(401);
  expect(await old.json()).toMatchObject({ code: 'UNAUTHENTICATED' });
  expect(
    (await notify(page, second, { environment: 'a', service: 'b', branch: 'c' })).status(),
  ).toBe(202);
});

test('a tela cabe em desktop e em 375px, com alvos de 44px', async ({ page }) => {
  await createTeam(page);
  for (const { name, size } of VIEWPORTS) {
    await page.setViewportSize(size);
    await openPanel(page);
    if (await button(page, 'Gerar token').isVisible()) await generateToken(page);
    await expectNoHorizontalScroll(page, `aviso do pipeline, ${name}`);
    await expectTargetSizes(panel(page), `aviso do pipeline, ${name}`);
    await panel(page).screenshot({
      path: `test-results/homologacao/aviso-do-pipeline-${name}.png`,
    });
  }
});

test('sem conexão de código, a leitura do código explica o que fazer, em desktop e em 375px', async ({
  page,
}) => {
  await createTeam(page);
  for (const { name, size } of VIEWPORTS) {
    await page.setViewportSize(size);
    await openReading(page);
    await expect(readingPanel(page)).toBeVisible();
    await expect(readingPanel(page).getByText(/ainda não lê os deploys/)).toBeVisible();
    await expect(button(page, 'Atualizar agora')).toHaveCount(0);
    await expectAccessibleScreen(page, `leitura do código, ${name}`);
    await expectNoHorizontalScroll(page, `leitura do código, ${name}`);
    await readingPanel(page).screenshot({
      path: `test-results/homologacao/leitura-do-codigo-${name}.png`,
    });
  }
});
