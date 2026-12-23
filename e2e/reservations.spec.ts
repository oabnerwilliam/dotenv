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
async function openBoard(page: Page, project: Parameters<typeof seedProject>[0] = ATLAS) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(page.getByRole('heading', { name: 'Nenhum ambiente ainda' })).toBeVisible();
  await seedProject(project);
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

test('"Usar" num ambiente reservado: sem Dev recusa, com Dev encerra a reserva e mantém o ticket', async ({
  page,
}) => {
  await openBoard(page, {
    ...ATLAS,
    environments: [
      { name: 'Vega', branches: { ui: 'main', server: 'main' }, deployedMinutesAgo: 120 },
      {
        name: 'Lyra',
        dev: 'Maria',
        qa: 'Bruno',
        branches: { ui: 'main', server: 'main' },
        deployedMinutesAgo: 120,
      },
    ],
  });

  // Sem Dev: reserva o Vega e tenta usar.
  await page.getByRole('link', { name: 'Reservar Vega', exact: true }).click();
  const reserve = dialog(page, 'Reservar Vega');
  await reserve.getByRole('radio', { name: '4 horas', exact: true }).click();
  await reserve.getByRole('button', { name: /Confirmar reserva/ }).click();
  await expect(reserve).toBeHidden();
  await button(page, 'Usar').click();
  await expect(envModal(page, 'Vega').getByRole('alert')).toContainText(
    'Informe o Dev antes de marcar o ambiente em uso.',
  );
  await expect(
    envModal(page, 'Vega').getByText('Status: Reservado', { exact: true }).first(),
  ).toBeVisible();

  // Com Dev: reserva a Lyra com ticket e usa. A reserva acaba; ticket, Dev e QA ficam.
  await page.goto('/p/atlas');
  await page.getByRole('link', { name: 'Reservar Lyra', exact: true }).click();
  const reserveLyra = dialog(page, 'Reservar Lyra');
  await reserveLyra.getByRole('radio', { name: '4 horas', exact: true }).click();
  await reserveLyra.getByRole('textbox', { name: 'Ticket (opcional)', exact: true }).fill('AC-88');
  await reserveLyra.getByRole('button', { name: /Confirmar reserva/ }).click();
  await expect(reserveLyra).toBeHidden();

  await button(page, 'Usar').click();
  const modal = envModal(page, 'Lyra');
  await expect(modal.getByText('Status: Em uso', { exact: true }).first()).toBeVisible();
  await expect(modal.getByText('AC-88').first()).toBeVisible();
  await expect(modal.getByText('Maria').first()).toBeVisible();
  await expect(button(page, 'Usar')).toHaveCount(0);
  await expect(button(page, 'Liberar')).toBeVisible();

  // O Histórico registra a passagem, dizendo que a reserva foi encerrada.
  await page.goto('/p/atlas');
  await page.getByRole('link', { name: 'Histórico' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Histórico' })).toBeVisible();
  await expect(page.getByText(/Marcado em uso.*reserva encerrada/).first()).toBeVisible();
});
