// Editar os campos direto no modal do ambiente, de ponta a ponta: navegador, web, API e banco de
// testes.
import { expect, test, type Page } from '@playwright/test';
import { expectAccessibleScreen } from './support/a11y';
import { resetDb, withTestDb } from './support/db';
import { loginAs } from './support/login';
import { editedEvents, editEnvironmentBehindTheScenes, seedProject } from './support/seed';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };

const BRANCH = 'feat/AC-1234-checkout';
// Outro ticket: a `main` seria neutra (a base não diverge) e não mostraria divergência.
const OUTRA = 'feat/AC-9999-outra';
const SAVE_FAILED = 'Não foi possível salvar. Confira sua conexão e tente de novo.';
const DETAILS = '**/environments/lyra/details';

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
const textbox = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
// Dev, QA e a chave do ticket têm lista de sugestões: são caixas de combinação.
const combobox = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
/** O valor do campo em repouso, que abre o editor. */
const value = (page: Page, field: string) =>
  page.getByRole('button', { name: new RegExp(`^Editar ${field}:`) });
/** Um clique em algo que não é controle: sair do campo. */
const leave = (page: Page) => page.getByRole('heading', { name: 'Detalhes', exact: true }).click();

/** Entra como dona, cria a equipe pela tela e abre o modal do Lyra. */
async function openLyra(page: Page) {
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
}

type Event = {
  changes: { field: string; service?: string; from: string | null; to: string | null }[];
};
const events = async () => (await editedEvents('atlas', 'lyra')) as Event[];
const changedFields = async () =>
  (await events()).flatMap((event) => event.changes.map(({ field }) => field));

test('trocar a branch de um serviço mostra a divergência no card e no modal, e grava o evento', async ({
  page,
}) => {
  await openLyra(page);
  await expect(button(page, 'Editar')).toHaveCount(0);

  await value(page, 'branch de batch').click();
  await textbox(page, 'Branch de batch').fill(OUTRA);
  await page.keyboard.press('Enter');

  await expect(value(page, 'branch de batch')).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'Ambiente salvo.' })).toHaveCount(1);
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
  const recorded = await events();
  expect(recorded).toHaveLength(1);
  expect(recorded[0]!.changes.map(({ field, service }) => `${field}:${service}`)).toEqual([
    'branch:batch',
    'deployedAt:batch',
  ]);
  expect(recorded[0]!.changes[0]).toMatchObject({ from: BRANCH, to: OUTRA });
});

test('o uso muda pelo status, o card troca de coluna, e Esc num campo não grava nada', async ({
  page,
}) => {
  await openLyra(page);

  await value(page, 'ticket').click();
  await textbox(page, 'Título').fill('Outro título');
  await page.keyboard.press('Escape');
  await expect(value(page, 'ticket')).toBeFocused();
  await expect(envModal(page, 'Lyra')).toContainText('Nova tela de checkout');
  expect(await events()).toEqual([]);

  await value(page, 'uso').click();
  await page.getByRole('menuitemradio', { name: 'Livre' }).click();
  await expect(value(page, 'uso')).toHaveAccessibleName('Editar uso: Livre');
  await page.keyboard.press('Escape');

  await expect(envModal(page, 'Lyra')).toBeHidden();
  await expect(
    column(page, 'Livres').getByRole('link', { name: 'Lyra', exact: true }),
  ).toBeVisible();
  await expect(column(page, 'Em uso').getByRole('link', { name: 'Lyra', exact: true })).toHaveCount(
    0,
  );
  expect(await changedFields()).toEqual(['usage']);
});

test('mudar a largura durante a edição não perde o digitado', async ({ page }) => {
  await openLyra(page);
  await value(page, 'branch de batch').click();
  const branch = textbox(page, 'Branch de batch');
  await branch.fill(OUTRA);

  // Passa de duas colunas a uma, em tela cheia, e volta.
  await page.setViewportSize({ width: 375, height: 667 });
  await expect(branch).toHaveValue(OUTRA);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(branch).toHaveValue(OUTRA);
  await expect(branch).toBeFocused();
});

test('o Esc fecha a lista, depois desfaz o campo e só então fecha o modal', async ({ page }) => {
  await openLyra(page);
  await value(page, 'Dev').click();
  await combobox(page, 'Dev').fill('Dona');
  await expect(page.getByRole('option', { name: 'Dona Acme' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(combobox(page, 'Dev')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(value(page, 'Dev')).toBeFocused();
  await expect(envModal(page, 'Lyra')).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(envModal(page, 'Lyra')).toBeHidden();
  await expect(card(page, 'Lyra')).toBeFocused();
  expect(await events()).toEqual([]);
});

test('fechar o modal salva o campo alterado; com um valor recusado, ele fica aberto', async ({
  page,
}) => {
  await openLyra(page);
  await value(page, 'Dev').click();
  await combobox(page, 'Dev').fill('A'.repeat(81));
  await button(page, 'Fechar').click();

  await expect(page.getByText('O nome do Dev pode ter no máximo 80 caracteres.')).toBeVisible();
  await expect(combobox(page, 'Dev')).toBeFocused();
  await expect(page).toHaveURL('/p/atlas/ambientes/lyra');

  await combobox(page, 'Dev').fill('Lia Prado');
  await button(page, 'Fechar').click();

  await expect(envModal(page, 'Lyra')).toBeHidden();
  await expect(page).toHaveURL('/p/atlas');
  expect(await changedFields()).toEqual(['dev']);
});

test('outra pessoa mudou o mesmo campo: avisa, e a escolha decide', async ({ page }) => {
  await openLyra(page);
  await value(page, 'Dev').click();
  await combobox(page, 'Dev').fill('Lia Prado');
  await editEnvironmentBehindTheScenes('atlas', 'lyra', { dev: 'Sofia N.' });

  await leave(page);

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Outra pessoa mudou este campo. Agora está Sofia N.');
  await expect(combobox(page, 'Dev')).toHaveValue('Lia Prado');
  expect(await events()).toEqual([]);

  await button(page, 'Salvar o meu').click();

  await expect(value(page, 'Dev')).toContainText('Lia Prado');
  expect(await changedFields()).toEqual(['dev']);
});

test('outra pessoa mudou outro campo: salva sem perguntar, sem desfazer o dela', async ({
  page,
}) => {
  await openLyra(page);
  await value(page, 'Dev').click();
  await combobox(page, 'Dev').fill('Lia Prado');
  await editEnvironmentBehindTheScenes('atlas', 'lyra', { qa: 'Sofia N.' });

  await leave(page);

  await expect(value(page, 'Dev')).toContainText('Lia Prado');
  await expect(value(page, 'QA')).toContainText('Sofia N.');
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await changedFields()).toEqual(['dev']);
});

test('com o envio falhando, o erro fica à vista em 375px e "Tentar de novo" grava', async ({
  page,
}) => {
  await openLyra(page);
  await page.setViewportSize({ width: 375, height: 740 });
  await page.route(DETAILS, (route) => route.abort());
  await value(page, 'Dev').click();
  await combobox(page, 'Dev').fill('Lia Prado');

  // O Dev fica abaixo da dobra em 375px: fechar o modal leva a tela de volta a ele.
  await page.getByRole('group', { name: 'Detalhes do ambiente' }).evaluate((body) => {
    body.scrollTop = 0;
  });
  await button(page, 'Fechar').click();

  await expect(page.getByText(SAVE_FAILED)).toBeInViewport({ ratio: 1 });
  await expect(envModal(page, 'Lyra')).toBeVisible();

  await page.unroute(DETAILS);
  await button(page, 'Tentar de novo').click();

  await expect(value(page, 'Dev')).toContainText('Lia Prado');
  expect(await changedFields()).toEqual(['dev']);
});

// O editor muda o desenho, e o segundo clique cai fora dele.
test('o clique duplo num valor abre o editor, que continua aberto', async ({ page }) => {
  await openLyra(page);

  for (const [field, control] of [
    ['Dev', combobox(page, 'Dev')],
    ['ticket', combobox(page, 'Chave').or(textbox(page, 'Chave'))],
    ['branch de batch', textbox(page, 'Branch de batch')],
    ['data de deploy de batch', page.getByLabel('Deploy de batch (horário local)')],
  ] as const) {
    await value(page, field).dblclick();
    await expect(control, field).toBeFocused();
    // Sair do campo só salva depois de o clique terminar: dá tempo de ele fechar, se for fechar.
    await page.waitForTimeout(200);
    await expect(control, field).toBeFocused();
    await leave(page);
    await expect(value(page, field), field).toBeVisible();
  }
  expect(await events()).toEqual([]);
});

test('com o campo de uma pessoa aberto, a origem do valor gravado sai de cena', async ({
  page,
}) => {
  await openLyra(page);
  const tags = page
    .getByRole('region', { name: 'Detalhes' })
    .getByText('Manual', { exact: true })
    .filter({ visible: true });
  await expect(tags).toHaveCount(2);

  await value(page, 'Dev').click();

  // Fica só a do QA.
  await expect(tags).toHaveCount(1);
});

// Só o corpo rola. Com uma sobra no modal, o foco num campo levaria o topo e o "Fechar" embora.
test('em 375px, abrir um campo não tira o topo do modal da tela', async ({ page }) => {
  await openLyra(page);
  await page.setViewportSize({ width: 375, height: 740 });

  for (const field of ['ticket', 'status do ticket', 'branch de batch', 'QA']) {
    await value(page, field).click();
    await expect(button(page, 'Fechar'), field).toBeInViewport({ ratio: 1 });
    const hidden = await envModal(page, 'Lyra').evaluate(
      (dialog) => dialog.scrollHeight - dialog.clientHeight,
    );
    expect(hidden, field).toBe(0);
    await leave(page);
  }
});

test('o ticket ligado abre com o foco no "Digitar à mão", e o Esc desfaz só o campo', async ({
  page,
}) => {
  await openLyra(page);
  // Como se o ticket tivesse sido escolhido na busca do gerenciador.
  await withTestDb(async (client) => {
    await client.query(`UPDATE environments SET ticket_origin = 'tracker' WHERE slug = 'lyra'`);
  });
  await page.reload();

  await value(page, 'ticket').press('Enter');
  await expect(button(page, 'Digitar à mão')).toBeFocused();
  await page.keyboard.press('Escape');

  await expect(value(page, 'ticket')).toBeFocused();
  await expect(envModal(page, 'Lyra')).toBeVisible();
  expect(await events()).toEqual([]);
});

test.describe('no toque', () => {
  test.use({ hasTouch: true });

  test('tocar numa sugestão salva uma vez só, sem contar como sair do campo', async ({ page }) => {
    await openLyra(page);
    await page.setViewportSize({ width: 375, height: 740 });

    await value(page, 'QA').tap();
    await page.getByRole('option', { name: 'Dona Acme' }).tap();

    await expect(value(page, 'QA')).toContainText('Dona Acme');
    expect(await changedFields()).toEqual(['qa']);
  });
});

test('em 1280px e 375px, o modal (em repouso, editando, com erro, na disputa e com o menu) sem violações do axe, alvos de 44px e sem rolagem horizontal da página', async ({
  page,
}) => {
  await openLyra(page);
  await expectAccessibleScreen(page, 'modal com os campos');

  await value(page, 'branch de batch').click();
  await expectAccessibleScreen(page, 'branch em edição');
  await page.keyboard.press('Escape');

  await value(page, 'ticket').click();
  await textbox(page, 'Título').fill('A'.repeat(201));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('200 caracteres');
  await expectAccessibleScreen(page, 'ticket com erro');
  await button(page, 'Descartar').click();

  await value(page, 'QA').click();
  await combobox(page, 'QA').fill('Lia');
  await editEnvironmentBehindTheScenes('atlas', 'lyra', { qa: 'Sofia N.' });
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Outra pessoa mudou este campo.');
  await expectAccessibleScreen(page, 'QA na disputa');
  await button(page, 'Manter o atual').click();

  await value(page, 'uso').click();
  await expect(page.getByRole('menu', { name: 'Uso' })).toBeVisible();
  await expectAccessibleScreen(page, 'menu do uso');

  // Campos vazios (chore 26), sem a coluna "Situação": é quando a do "Deploy" fica mais estreita.
  await withTestDb(async (client) => {
    await client.query('UPDATE projects SET validate_consistency = false');
    await client.query(
      'UPDATE environments SET ticket_key = NULL, ticket_title = NULL, ticket_status = NULL, dev_name = NULL, qa_name = NULL',
    );
    await client.query(`UPDATE environment_services SET deployed_at = NULL`);
    await client.query(
      `DELETE FROM environment_services WHERE service_id IN (SELECT id FROM services WHERE name = 'ui')`,
    );
  });
  await page.reload();
  await expect(button(page, 'Adicionar Dev')).toBeVisible();
  await expect(button(page, 'Adicionar branch de ui')).toBeVisible();
  // Deixa a janela em 375px.
  await expectAccessibleScreen(page, 'campos vazios');
  const lines = await button(page, 'Adicionar data de deploy de batch').evaluate((element) => {
    const range = document.createRange();
    const text = element.querySelector('span')!.firstChild!;
    range.setStart(text, 0);
    range.setEnd(text, 'Adicionar'.length);
    return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
  });
  expect(lines, '"Adicionar" não quebra no meio').toBe(1);
});
