// Ticket pela branch deployada (fase 2, história 19): o aviso do pipeline numa branch com ticket
// preenche o ticket vazio do ambiente; um deploy de outro ticket não o troca, e card e modal
// avisam.
import { expect, test, type Page } from '@playwright/test';
import {
  expectAccessibleScreen,
  expectNoHorizontalScroll,
  expectTargetSizes,
  VIEWPORTS,
} from './support/a11y';
import { resetDb } from './support/db';
import { loginAs } from './support/login';
import { ageEnvironments, seedProject } from './support/seed';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
const INGEST_URL = 'http://localhost:3333/ingest/deploys';
const OTHER = 'feat/ABC-13-frete-gratis-para-pedidos-acima-de-cem-reais';

test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

// Cria a equipe, o projeto com dois serviços vazios e o token de ingestão (pela tela).
async function setup(page: Page): Promise<(service: string, branch: string) => Promise<void>> {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(heading(page, 'Board')).toBeVisible();
  await seedProject({
    project: 'atlas',
    services: [{ name: 'api' }, { name: 'web' }],
    environments: [{ name: 'lyra' }],
  });
  // Livre há um tempo: o deploy o marca "em uso", e só então o ticket entra (história 26).
  await ageEnvironments();

  await page.goto('/p/atlas/configuracoes/aviso-do-pipeline');
  await button(page, 'Gerar token').click();
  const box = page.getByRole('group', { name: 'Token gerado. Copie agora.' });
  await expect(box).toBeFocused();
  const token = await box.locator('code').innerText();

  return async (service, branch) => {
    const response = await page.request.post(INGEST_URL, {
      headers: { Authorization: `Bearer ${token}` },
      data: { environment: 'lyra', service, branch },
    });
    expect(response.status()).toBe(202);
  };
}

const card = (page: Page) => page.getByRole('article', { name: 'lyra' });

test('o deploy preenche o ticket vazio; outro ticket não o troca e vira aviso, pelo teclado', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const deploy = await setup(page);
  await deploy('api', 'feat/ABC-12-frete');

  await page.goto('/p/atlas');
  await expect(card(page)).toContainText('ABC-12');
  await expect(card(page)).not.toContainText('outro ticket');

  // Outro serviço num deploy de outro ticket: o ticket fica, e o card avisa.
  await deploy('web', OTHER);
  await page.reload();
  await expect(card(page)).toContainText('Serviço em outro ticket: ABC-13.');
  await card(page).screenshot({ path: 'test-results/homologacao/ticket-deploy-card.png' });

  // Só teclado: o link do card abre o modal.
  await card(page).getByRole('link', { name: 'lyra', exact: true }).focus();
  await page.keyboard.press('Enter');
  const envModal = page.getByRole('dialog', { name: 'Ambiente lyra' });
  await expect(envModal).toBeVisible();
  await expect(envModal.getByText('Deploy em outro ticket').locator('..')).toContainText(
    'Fora do ticket do ambiente (ABC-12): web em ABC-13. Para trocar o ticket, clique nele em “Ligado a”.',
  );
  // O ticket veio do aviso do pipeline: a origem diz isso.
  const ticketRow = envModal.locator('dd').filter({ hasText: 'ABC-12' }).first();
  await expect(ticketRow).toContainText('Pipeline');
  await expectAccessibleScreen(page, 'modal com deploy em outro ticket');
  await envModal.screenshot({ path: 'test-results/homologacao/ticket-deploy-modal-desktop.png' });

  // O histórico mostra o ticket preenchido pelo deploy, sem autor.
  await page.goto('/p/atlas/historico');
  await expect(page.getByText(/ticket\s*ABC-12/).first()).toBeVisible();
});

test('os avisos cabem em desktop e em 375px, com alvos de 44px', async ({ page }) => {
  const deploy = await setup(page);
  await deploy('api', 'feat/ABC-12-frete');
  await deploy('web', OTHER);
  for (const { name, size } of VIEWPORTS) {
    await page.setViewportSize(size);
    await page.goto('/p/atlas');
    await expect(card(page)).toContainText('outro ticket');
    await expectNoHorizontalScroll(page, `card com aviso de ticket, ${name}`);
    await page.goto('/p/atlas/ambientes/lyra');
    const envModal = page.getByRole('dialog', { name: 'Ambiente lyra' });
    await expect(envModal.getByText('Deploy em outro ticket')).toBeVisible();
    await expectNoHorizontalScroll(page, `modal com aviso de ticket, ${name}`);
    await expectTargetSizes(envModal, `modal com aviso de ticket, ${name}`);
    await envModal.screenshot({ path: `test-results/homologacao/ticket-deploy-modal-${name}.png` });
  }
});
