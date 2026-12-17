// Editar as informações de um ambiente, de ponta a ponta: navegador, web, API e banco de testes.
import { expect, test, type Page } from '@playwright/test';
import { expectAccessibleScreen } from './support/a11y';
import { resetDb } from './support/db';
import { loginAs } from './support/login';
import { editedEvents, editEnvironmentBehindTheScenes, seedProject } from './support/seed';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };

const BRANCH = 'feat/AC-1234-checkout';

// Quatro serviços, e os ambientes em uso com a mesma branch nos quatro.
const ATLAS = {
  project: 'atlas',
  services: [{ name: 'ui' }, { name: 'server' }, { name: 'batch' }, { name: 'worker' }],
  environments: [
    {
      name: 'Lyra',
      usage: 'in_use' as const,
      ticket: { key: 'AC-1234', title: 'Nova tela de checkout', status: 'in homolog' },
      dev: 'Pedro L.',
      qa: 'Marina T.',
      branches: { ui: BRANCH, server: BRANCH, batch: BRANCH, worker: BRANCH },
      deployedMinutesAgo: 40,
    },
  ],
};

test.beforeEach(async () => {
  await resetDb();
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const card = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const column = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const envModal = (page: Page, name: string) =>
  page.getByRole('dialog', { name: `Ambiente ${name}` });
const form = (page: Page, name: string) =>
  page.getByRole('form', { name: `Editar informações de ${name}` });
const textbox = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
// Dev e QA têm lista de sugestões, e por isso são caixas de combinação.
const person = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
const service = (page: Page, name: string) => page.getByRole('group', { name, exact: true });

/** Entra como dona, cria a equipe pela tela e abre o formulário de editar do Lyra. */
async function openEditForm(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await textbox(page, 'Nome da equipe').fill('Acme');
  await textbox(page, 'Primeiro projeto').fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(page.getByRole('heading', { name: 'Nenhum ambiente ainda' })).toBeVisible();
  await seedProject(ATLAS);
  await page.goto('/p/atlas');
  await card(page, 'Lyra').click();
  await expect(envModal(page, 'Lyra')).toBeVisible();
  await button(page, 'Editar').click();
  await expect(form(page, 'Lyra')).toBeVisible();
}

// Outro ticket: a `main` seria neutra (a base não diverge) e não mostraria divergência.
const OUTRA = 'feat/AC-9999-outra';

test('editar a branch de um serviço mostra a divergência no card e no modal, e grava o evento', async ({
  page,
}) => {
  await openEditForm(page);
  await expect(page).toHaveURL('/p/atlas/ambientes/lyra?acao=editar');
  await expect(page.getByText('editando informações')).toBeVisible();

  await service(page, 'batch').getByRole('textbox', { name: 'Branch' }).fill(OUTRA);
  await button(page, 'Salvar alterações').click();

  // Volta ao detalhe, com o foco em "Editar" e o resultado anunciado.
  await expect(form(page, 'Lyra')).toBeHidden();
  await expect(button(page, 'Editar')).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'Ambiente salvo.' })).toHaveCount(1);
  await expect(page).toHaveURL('/p/atlas/ambientes/lyra');
  const panel = envModal(page, 'Lyra');
  await expect(panel).toContainText('3/4 · batch diverge');
  await expect(
    panel.getByRole('row', { name: /batch.*feat\/AC-9999-outra.*Diverge/ }),
  ).toBeVisible();
  // O card, atrás do modal, já mudou também.
  await expect(page.getByRole('article', { name: 'Lyra', includeHidden: true })).toContainText(
    '3/4 · batch diverge',
  );

  // Branch trocada sem informar a data: o deploy vale agora.
  const events = (await editedEvents('atlas', 'lyra')) as {
    changes: { field: string; service?: string; from: string | null; to: string | null }[];
  }[];
  expect(events).toHaveLength(1);
  expect(events[0]!.changes.map(({ field, service }) => `${field}:${service}`)).toEqual([
    'branch:batch',
    'deployedAt:batch',
  ]);
  expect(events[0]!.changes[0]).toMatchObject({ from: BRANCH, to: OUTRA });
});

test('salvar o uso muda o card de coluna, e cancelar não grava nada', async ({ page }) => {
  await openEditForm(page);

  await textbox(page, 'Título').fill('Outro título');
  await button(page, 'Cancelar').click();

  await expect(form(page, 'Lyra')).toBeHidden();
  await expect(button(page, 'Editar')).toBeFocused();
  await expect(envModal(page, 'Lyra')).toContainText('Nova tela de checkout');
  expect(await editedEvents('atlas', 'lyra')).toEqual([]);

  // Reabrir mostra o que está salvo, não o digitado.
  await button(page, 'Editar').click();
  await expect(textbox(page, 'Título')).toHaveValue('Nova tela de checkout');

  await page.getByRole('radio', { name: 'Livre' }).click();
  await button(page, 'Salvar alterações').click();
  await expect(form(page, 'Lyra')).toBeHidden();
  await expect(envModal(page, 'Lyra')).toContainText('Status: Livre');
  await page.keyboard.press('Escape');

  await expect(envModal(page, 'Lyra')).toBeHidden();
  await expect(
    column(page, 'Livres').getByRole('link', { name: 'Lyra', exact: true }),
  ).toBeVisible();
  await expect(column(page, 'Em uso').getByRole('link', { name: 'Lyra', exact: true })).toHaveCount(
    0,
  );
  expect(await editedEvents('atlas', 'lyra')).toHaveLength(1);
});

test('mudar a largura durante a edição não perde o digitado', async ({ page }) => {
  await openEditForm(page);
  const branch = service(page, 'batch').getByRole('textbox', { name: 'Branch' });
  await branch.fill(OUTRA);

  // Passa de duas colunas a uma, em tela cheia, e volta.
  await page.setViewportSize({ width: 375, height: 667 });
  await expect(branch).toHaveValue(OUTRA);
  await expect(button(page, 'Salvar alterações')).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(branch).toHaveValue(OUTRA);
});

test('com alteração, Esc pergunta antes de descartar', async ({ page }) => {
  await openEditForm(page);
  await person(page, 'Dev').fill('Maria');

  await page.keyboard.press('Escape');

  const alert = page.getByRole('alertdialog', { name: 'Descartar alterações?' });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole('button', { name: 'Continuar editando' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(alert).toBeHidden();
  await expect(person(page, 'Dev')).toHaveValue('Maria');
  await expect(person(page, 'Dev')).toBeFocused();

  await page.keyboard.press('Escape');
  await alert.getByRole('button', { name: 'Descartar' }).click();
  await expect(envModal(page, 'Lyra')).toBeHidden();
  await expect(page).toHaveURL('/p/atlas');
  await expect(card(page, 'Lyra')).toBeFocused();
  expect(await editedEvents('atlas', 'lyra')).toEqual([]);
});

test('outra pessoa salvou antes: o aviso aparece, o digitado fica e Recarregar traz o dado novo', async ({
  page,
}) => {
  await openEditForm(page);
  await person(page, 'Dev').fill('Maria');
  await editEnvironmentBehindTheScenes('atlas', 'lyra', { dev: 'Sofia N.' });

  await button(page, 'Salvar alterações').click();

  const alert = page.getByRole('alert').filter({ hasText: 'Outra pessoa alterou este ambiente' });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Nada foi salvo.');
  await expect(person(page, 'Dev')).toHaveValue('Maria');
  await expect(button(page, 'Recarregar')).toBeFocused();
  expect(await editedEvents('atlas', 'lyra')).toEqual([]);

  await button(page, 'Recarregar').click();

  await expect(alert).toBeHidden();
  await expect(person(page, 'Dev')).toHaveValue('Sofia N.');
  // Com a versão nova, salvar passa.
  await person(page, 'QA').fill('Lia');
  await button(page, 'Salvar alterações').click();
  await expect(form(page, 'Lyra')).toBeHidden();
  await expect(envModal(page, 'Lyra')).toContainText('Lia');
  expect(await editedEvents('atlas', 'lyra')).toHaveLength(1);
});

test('em 1280px e 375px, o formulário (normal, com erro e com o aviso de conflito) sem violações do axe, alvos de 44px e sem rolagem horizontal da página', async ({
  page,
}) => {
  await openEditForm(page);
  await expectAccessibleScreen(page, 'formulário de editar');

  // Erro de campo, no envio.
  await textbox(page, 'Chave').fill('A'.repeat(41));
  await button(page, 'Salvar alterações').click();
  await expect(page.getByText('A chave do ticket pode ter no máximo 40 caracteres.')).toBeVisible();
  await expect(textbox(page, 'Chave')).toBeFocused();
  await expectAccessibleScreen(page, 'formulário de editar com erro');

  // Aviso de conflito.
  await textbox(page, 'Chave').fill('AC-1234');
  await editEnvironmentBehindTheScenes('atlas', 'lyra', { qa: 'Sofia N.' });
  await button(page, 'Salvar alterações').click();
  await expect(page.getByText('Outra pessoa alterou este ambiente')).toBeVisible();
  await expectAccessibleScreen(page, 'formulário de editar com o aviso de conflito');
});
