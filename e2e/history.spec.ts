// O histórico, de ponta a ponta: as ações do board viram linhas, na ordem certa e filtráveis.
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
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });
const rows = (page: Page) => page.getByRole('region', { name: 'Eventos' }).getByRole('listitem');

test('as ações do board aparecem no histórico, do mais recente para o mais antigo', async ({
  page,
}) => {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(page.getByRole('heading', { name: 'Nenhum ambiente ainda' })).toBeVisible();
  await seedProject(ATLAS);
  await page.goto('/p/atlas');

  // Reserva, bloqueio, desbloqueio e liberação.
  await page.getByRole('link', { name: 'Reservar Vega', exact: true }).click();
  await dialog(page, 'Reservar Vega')
    .getByRole('button', { name: /Confirmar reserva/ })
    .click();
  await expect(button(page, 'Liberar')).toBeVisible();
  await button(page, 'Bloquear').click();
  const block = dialog(page, 'Bloquear Vega');
  await block.getByRole('textbox', { name: 'Descrição' }).fill('Migração do banco');
  await block.getByRole('combobox', { name: 'Motivo' }).click();
  await page.getByRole('option', { name: 'Migração de banco' }).click();
  await block.getByRole('button', { name: /Bloquear ambiente/ }).click();
  await expect(button(page, 'Desbloquear')).toBeVisible();
  await button(page, 'Desbloquear').click();
  await expect(button(page, 'Liberar')).toBeVisible();
  await button(page, 'Liberar').click();
  await dialog(page, 'Liberar Vega')
    .getByRole('button', { name: /Liberar ambiente/ })
    .click();
  await expect(button(page, 'Reservar')).toBeVisible();

  // Pelo menu lateral.
  await page.goto('/p/atlas');
  await page.getByRole('link', { name: 'Histórico' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Histórico' })).toBeVisible();

  await expect(rows(page)).toHaveCount(4);
  await expect(rows(page).nth(0)).toContainText('Liberado');
  await expect(rows(page).nth(1)).toContainText('Desbloqueado');
  await expect(rows(page).nth(2)).toContainText('Bloqueado por Dona Acme');
  await expect(rows(page).nth(2)).toContainText('Migração do banco');
  await expect(rows(page).nth(3)).toContainText('Reservado por Dona Acme');
  await expect(rows(page).nth(0)).toContainText('Vega');
  await expectAccessibleScreen(page, 'histórico');

  // O filtro vai para o endereço e sobrevive a recarregar a página.
  await page.getByRole('combobox', { name: 'Tipo' }).click();
  await page.getByRole('option', { name: 'Bloqueio', exact: true }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(page).toHaveURL(/\?tipo=blocked$/);
  await page.reload();
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByRole('combobox', { name: 'Tipo' })).toHaveText('Bloqueio');

  // Filtro sem resultado e como sair dele.
  await page.getByRole('combobox', { name: 'Tipo' }).click();
  await page.getByRole('option', { name: 'Expiração' }).click();
  await expect(
    page.getByRole('heading', { name: 'Nenhum evento com esses filtros' }),
  ).toBeVisible();
  await button(page, 'Limpar filtros').click();
  await expect(rows(page)).toHaveCount(4);
});
