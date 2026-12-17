// Reservar, bloquear e desbloquear, de ponta a ponta: navegador, web, API e banco de testes.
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

test('reservar, bloquear e desbloquear: a reserva continua', async ({ page }) => {
  await openBoard(page);

  // Reserva pelo card.
  await page.getByRole('link', { name: 'Reservar Vega', exact: true }).click();
  await dialog(page, 'Reservar Vega')
    .getByRole('button', { name: /Confirmar reserva/ })
    .click();
  await expect(
    envModal(page, 'Vega').getByText('Status: Reservado', { exact: true }).first(),
  ).toBeVisible();

  // Bloqueio com motivo e descrição.
  await button(page, 'Bloquear').click();
  const block = dialog(page, 'Bloquear Vega');
  await expect(block).toBeVisible();
  await expectAccessibleScreen(page, 'modal de bloquear');

  // Sem descrição, o erro aparece no campo e nada é enviado.
  await block.getByRole('button', { name: /Bloquear ambiente/ }).click();
  await expect(block.getByText('Descreva o bloqueio.')).toBeVisible();

  await block.getByRole('combobox', { name: 'Motivo' }).click();
  await page.getByRole('option', { name: 'Deploy quebrado' }).click();
  await block.getByRole('textbox', { name: 'Descrição' }).fill('Build vermelho na main');
  await block.getByRole('button', { name: /Bloquear ambiente/ }).click();
  await expect(block).toBeHidden();

  // Bloqueado: o modal oferece só Desbloquear e Editar, e mostra o motivo.
  const panel = envModal(page, 'Vega');
  await expect(panel.getByText('Status: Bloqueado', { exact: true }).first()).toBeVisible();
  await expect(panel.getByText('Build vermelho na main').first()).toBeVisible();
  await expect(panel.getByText('Deploy quebrado')).toBeVisible();
  await expect(button(page, 'Desbloquear')).toBeVisible();
  await expect(button(page, 'Bloquear')).toHaveCount(0);
  await expect(button(page, 'Liberar')).toHaveCount(0);
  await expect(button(page, 'Editar')).toBeVisible();

  // Desbloqueia em um clique: continua reservado.
  await button(page, 'Desbloquear').click();
  await expect(panel.getByText('Status: Reservado', { exact: true }).first()).toBeVisible();
  await expect(button(page, 'Liberar')).toBeVisible();
  await expect(button(page, 'Desbloquear')).toHaveCount(0);
  await expect(button(page, 'Editar')).toBeFocused();
});
