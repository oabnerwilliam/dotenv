// O deploy avisado pelo pipeline chega ao board: o serviço vazio passa a mostrar a branch, e o
// serviço digitado à mão mostra o detectado ao lado, com "Restaurar".
import { expect, test, type Page } from '@playwright/test';
import {
  expectAccessibleScreen,
  expectNoHorizontalScroll,
  expectTargetSizes,
  VIEWPORTS,
} from './support/a11y';
import { resetDb, withTestDb } from './support/db';
import { loginAs } from './support/login';
import { ageEnvironments, seedProject } from './support/seed';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
const INGEST_URL = 'http://localhost:3333/ingest/deploys';
const DETECTED = 'feat/ABC-13-frete-gratis-para-pedidos-acima-de-cem-reais';

test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** `before` roda com o projeto semeado e antes dos avisos do pipeline. */
async function setup(page: Page, before?: () => Promise<unknown>) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(heading(page, 'Board')).toBeVisible();
  // `web` tem a branch digitada à mão; `api` está vazio.
  await seedProject({
    project: 'atlas',
    services: [{ name: 'api' }, { name: 'web' }],
    environments: [{ name: 'lyra', branches: { web: 'feat/ABC-1' } }],
  });
  await ageEnvironments();
  await before?.();

  // O token é gerado pela tela, como o admin faria.
  await page.goto('/p/atlas/configuracoes/aviso-do-pipeline');
  await button(page, 'Gerar token').click();
  const box = page.getByRole('group', { name: 'Token gerado. Copie agora.' });
  await expect(box).toBeFocused();
  const token = await box.locator('code').innerText();

  for (const [service, branch] of [
    ['api', 'feat/ABC-12'],
    ['web', DETECTED],
  ]) {
    const response = await page.request.post(INGEST_URL, {
      headers: { Authorization: `Bearer ${token}` },
      data: { environment: 'lyra', service, branch },
    });
    expect(response.status()).toBe(202);
  }
}

const row = (page: Page, service: string) =>
  page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: service }) });

test('o aviso preenche o serviço vazio; o manual mostra o detectado e restaura pelo teclado', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await setup(page);
  await page.goto('/p/atlas/ambientes/lyra');
  const envModal = page.getByRole('dialog', { name: 'Ambiente lyra' });
  await expect(envModal).toBeVisible();

  // `api` vazio: recebeu o deploy, com a origem "Pipeline".
  await expect(row(page, 'api')).toContainText('feat/ABC-12');
  await expect(row(page, 'api')).toContainText('Pipeline');
  await expect(row(page, 'api')).not.toContainText('Detectado');
  // `web` digitado à mão: continua, e o detectado aparece ao lado.
  await expect(row(page, 'web')).toContainText('feat/ABC-1');
  await expect(row(page, 'web')).toContainText('Manual');
  await expect(row(page, 'web')).toContainText('Detectado');
  await expect(row(page, 'web')).toContainText(DETECTED);
  await expectAccessibleScreen(page, 'modal com deploy detectado');
  await envModal.screenshot({ path: 'test-results/homologacao/deploy-detectado-desktop.png' });

  // Só teclado.
  const restore = page.getByRole('button', { name: 'Restaurar a branch de web' });
  await restore.focus();
  await page.keyboard.press('Enter');
  await expect(row(page, 'web')).not.toContainText('Detectado');
  await expect(row(page, 'web')).toContainText(DETECTED);
  await expect(row(page, 'web')).not.toContainText('Manual');
  await expect(page.getByRole('rowheader', { name: 'web' })).toBeFocused();

  // O histórico mostra o deploy aplicado (sem autor, origem Pipeline) e a restauração.
  await page.goto('/p/atlas/historico');
  await expect(page.getByText(/branch de\s*api/).first()).toBeVisible();
  await expect(page.getByText(/Editado por Dona Acme/).first()).toBeVisible();
});

// História 26: com a automação desligada, o deploy só atualiza a branch.
test('com o deploy sem marcar "em uso", o aviso muda a branch e o ambiente continua livre', async ({
  page,
}) => {
  await setup(page, () =>
    withTestDb(async (client) => {
      await client.query('UPDATE projects SET auto_mark_in_use = false');
    }),
  );
  await page.goto('/p/atlas/ambientes/lyra');
  const envModal = page.getByRole('dialog', { name: 'Ambiente lyra' });

  await expect(row(page, 'api')).toContainText('feat/ABC-12');
  await expect(envModal.getByRole('button', { name: 'Editar uso: Livre' })).toBeVisible();
});

test('o modal com o detectado cabe em desktop e em 375px, com alvos de 44px', async ({ page }) => {
  await setup(page);
  for (const { name, size } of VIEWPORTS) {
    await page.setViewportSize(size);
    await page.goto('/p/atlas/ambientes/lyra');
    const envModal = page.getByRole('dialog', { name: 'Ambiente lyra' });
    await expect(row(page, 'web')).toContainText('Detectado');
    await expectNoHorizontalScroll(page, `deploy detectado, ${name}`);
    await expectTargetSizes(envModal, `deploy detectado, ${name}`);
    await envModal.screenshot({ path: `test-results/homologacao/deploy-detectado-${name}.png` });
  }
});
