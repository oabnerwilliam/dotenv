// Reservar pelo card e liberar pelo modal, de ponta a ponta: navegador, web, API e banco de testes.
import { expect, test, type Page } from '@playwright/test';
import { expectAccessibleScreen } from './support/a11y';
import { resetDb } from './support/db';
import { loginAs } from './support/login';
import { seedProject } from './support/seed';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };

const ATLAS = {
  project: 'atlas',
  services: [{ name: 'ui' }, { name: 'server' }],
  environments: [
    { name: 'Vega', branches: { ui: 'main', server: 'main' }, deployedMinutesAgo: 120 },
  ],
};

test.beforeEach(async () => {
  await resetDb();
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const envModal = (page: Page, name: string) =>
  page.getByRole('dialog', { name: `Ambiente ${name}` });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });

/** Entra como dona, cria a equipe pela tela e abre o board com o Vega livre. */
async function openBoard(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(page.getByRole('heading', { name: 'Nenhum ambiente ainda' })).toBeVisible();
  await seedProject(ATLAS);
  await page.goto('/p/atlas');
}

test('reserva pelo card e libera pelo modal', async ({ page }) => {
  await openBoard(page);

  await page.getByRole('link', { name: 'Reservar Vega', exact: true }).click();
  const reserve = dialog(page, 'Reservar Vega');
  await expect(reserve).toBeVisible();
  await expectAccessibleScreen(page, 'modal de reservar');

  await reserve.getByRole('radio', { name: '4 horas', exact: true }).click();
  await reserve.getByRole('textbox', { name: 'Ticket (opcional)', exact: true }).fill('AC-77');
  await reserve.getByRole('button', { name: /Confirmar reserva/ }).click();
  await expect(reserve).toBeHidden();

  // O modal fica aberto, agora com a reserva e a ação de liberar.
  await expect(envModal(page, 'Vega')).toBeVisible();
  await expect(
    envModal(page, 'Vega').getByText('Status: Reservado', { exact: true }).first(),
  ).toBeVisible();
  await expect(envModal(page, 'Vega').getByText('AC-77').first()).toBeVisible();

  await button(page, 'Liberar').click();
  const release = dialog(page, 'Liberar Vega');
  await expect(release).toBeVisible();
  await release.getByRole('button', { name: /Liberar ambiente/ }).click();
  await expect(release).toBeHidden();

  await expect(
    envModal(page, 'Vega').getByText('Status: Livre', { exact: true }).first(),
  ).toBeVisible();
  await expect(button(page, 'Reservar')).toBeVisible();
  await expect(button(page, 'Liberar')).toHaveCount(0);
});

test('teclado: abre, fecha com Esc e o foco volta para o botão', async ({ page }) => {
  await openBoard(page);
  await page.getByRole('link', { name: 'Vega', exact: true }).click();
  await button(page, 'Reservar').focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page, 'Reservar Vega')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog(page, 'Reservar Vega')).toBeHidden();
  await expect(button(page, 'Reservar')).toBeFocused();
});
