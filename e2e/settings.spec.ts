// Configurações do projeto de ponta a ponta: navegador, web, API e banco de testes.
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  expectAccessibleScreen,
  expectNoHorizontalScroll,
  expectScreenSettled,
  expectTargetSizes,
} from './support/a11y';
import { resetDb, withTestDb } from './support/db';
import { loginAs } from './support/login';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };

// Uma palavra só cada: sem quebra de linha, estoura a tela. Diferentes entre si para os botões
// "Editar :nome" dos dois painéis não se confundirem.
const LONG_ENVIRONMENT = 'W'.repeat(40);
const LONG_SERVICE = 'M'.repeat(40);

// Cada teste começa sem equipe, sem depender da ordem de execução.
test.beforeEach(async () => {
  await resetDb();
});

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole('button', { name, exact: true });
const textbox = (scope: Page | Locator, name: string) =>
  scope.getByRole('textbox', { name, exact: true });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const panel = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const rows = (page: Page, name: string) => panel(page, name).getByRole('listitem');

/** Cria a equipe com o projeto Atlas e abre a subpágina Serviços das configurações dele. */
async function openSettings(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await textbox(page, 'Nome da equipe').fill('Acme');
  await textbox(page, 'Primeiro projeto').fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Board' })).toBeVisible();
  await page.goto('/p/atlas/configuracoes/servicos');
  await expect(button(page, 'Novo serviço')).toBeVisible();
}

/** Cada painel tem a própria subpágina (navegação 02). */
async function goTo(page: Page, subpage: string, title: string) {
  await page.goto(`/p/atlas/configuracoes/${subpage}`);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

/**
 * O campo do repositório só aceita texto com uma conexão de código no projeto. Chamar na
 * subpágina Serviços: recarrega e espera o painel.
 */
async function linkCodeConnection(page: Page) {
  await withTestDb(async (client) => {
    await client.query(`
      WITH c AS (
        INSERT INTO connections (id, team_id, kind, provider, name, credential_cipher)
        SELECT gen_random_uuid(), team_id, 'code', 'plataforma_a', 'Código da Acme', 'x' FROM projects
        RETURNING id
      )
      UPDATE projects SET code_connection_id = (SELECT id FROM c)`);
  });
  await page.reload();
  await expect(button(page, 'Novo serviço')).toBeVisible();
}

/** Cria um serviço pelo modal, enviando com Enter (o botão fica fora do `<form>`). */
async function createService(page: Page, name: string, repository = '') {
  await button(page, 'Novo serviço').click();
  const modal = dialog(page, 'Novo serviço');
  await expect(textbox(modal, 'Nome do serviço')).toBeFocused();
  await textbox(modal, 'Nome do serviço').fill(name);
  if (repository) await textbox(modal, 'Caminho do repositório (opcional)').fill(repository);
  await textbox(modal, 'Nome do serviço').press('Enter');
  await expect(modal).toBeHidden();
  await expect(button(page, `Editar ${name}`)).toBeVisible();
  await expect(button(page, 'Novo serviço')).toBeFocused();
}

async function createEnvironment(page: Page, name: string, type: string, pipeline = '') {
  await button(page, 'Novo ambiente').click();
  const modal = dialog(page, 'Novo ambiente');
  await textbox(modal, 'Nome do ambiente').fill(name);
  await modal.getByRole('combobox', { name: 'Tipo' }).click();
  await page.getByRole('option', { name: type }).click();
  await textbox(modal, 'Ambiente no pipeline (opcional)').fill(pipeline);
  await textbox(modal, 'Nome do ambiente').press('Enter');
  await expect(modal).toBeHidden();
  await expect(button(page, `Editar ${name}`)).toBeVisible();
  await expect(button(page, 'Novo ambiente')).toBeFocused();
}

test('criar 4 serviços e 2 ambientes, salvar uma regra e recarregar mantém tudo', async ({
  page,
}) => {
  await openSettings(page);
  await linkCodeConnection(page);

  await createService(page, 'ui', 'acme/atlas-ui');
  await createService(page, 'server', 'acme/atlas-server');
  await createService(page, 'batch');
  await createService(page, 'menu');
  await goTo(page, 'ambientes', 'Ambientes');
  await createEnvironment(page, 'Vega', 'Interno', 'vega');
  await createEnvironment(page, 'Hydra', 'Externo');

  await goTo(page, 'regras', 'Regras');
  const rules = panel(page, 'Regras');
  const pattern = textbox(rules, 'Padrão do código do ticket na branch');
  await pattern.fill('AC-\\d+');
  await rules
    .getByRole('switch', { name: 'Validar consistência de branch entre os serviços' })
    .click();
  await rules.getByRole('combobox', { name: 'Prazo padrão da reserva' }).click();
  await page.getByRole('option', { name: '3 dias' }).click();
  await button(page, 'Salvar branches e reserva').click();
  await expect(panel(page, 'Branches e reserva').getByRole('status')).toHaveText('Regras salvas.');
  await expect(button(page, 'Salvar branches e reserva')).toBeFocused();

  await page.reload();

  await expect(pattern).toHaveValue('AC-\\d+');
  await expect(
    rules.getByRole('switch', { name: 'Validar consistência de branch entre os serviços' }),
  ).not.toBeChecked();
  await expect(rules.getByRole('combobox')).toHaveText('3 dias');
  await expect(button(page, 'Salvar branches e reserva')).toHaveAttribute('aria-disabled', 'true');
  await goTo(page, 'servicos', 'Serviços');
  await expect(rows(page, 'Serviços')).toHaveText([
    /ui.*acme\/atlas-ui.*main/,
    /server.*acme\/atlas-server.*main/,
    /batch.*Não informado.*main/,
    /menu.*Não informado.*main/,
  ]);
  await goTo(page, 'ambientes', 'Ambientes');
  await expect(rows(page, 'Ambientes')).toHaveText([
    /Hydra.*Externo.*Não informado/,
    /Vega.*Interno.*vega/,
  ]);

  // O nome repetido volta da API no próprio campo, sem diferenciar maiúsculas.
  await button(page, 'Novo ambiente').click();
  await textbox(page, 'Nome do ambiente').fill('vega');
  await textbox(page, 'Nome do ambiente').press('Enter');
  await expect(textbox(page, 'Nome do ambiente')).toHaveAccessibleDescription(
    /Já existe um ambiente com este nome\./,
  );
  await page.keyboard.press('Escape');

  // Arquivar e remover valem de verdade, e o foco vai ao título da subpágina.
  await button(page, 'Arquivar Hydra').click();
  await button(page, 'Arquivar ambiente').click();
  await expect(title(page, 'Ambientes')).toBeFocused();
  await page.reload();
  await expect(rows(page, 'Ambientes')).toHaveCount(1);
  await goTo(page, 'servicos', 'Serviços');
  await button(page, 'Remover menu').click();
  await button(page, 'Remover serviço').click();
  await expect(title(page, 'Serviços')).toBeFocused();
  await page.reload();
  await expect(rows(page, 'Serviços')).toHaveCount(3);
});

/**
 * Uma conexão de tarefas fictícia no projeto. A plataforma não existe no teste: a lista de status
 * é respondida aqui, e o resto (conexões e regras) vem da API de verdade.
 */
async function linkTracker(page: Page, statuses: string[]) {
  await withTestDb(async (client) => {
    await client.query(`
      WITH c AS (
        INSERT INTO connections (id, team_id, kind, provider, name, base_url, credential_cipher)
        SELECT gen_random_uuid(), team_id, 'tracker', 'plataforma_t', 'Tarefas da Acme',
               'https://tarefas.acme.example', 'x'
        FROM projects
        RETURNING id
      )
      UPDATE projects SET tracker_connection_id = (SELECT id FROM c)`);
  });
  await page.route('http://localhost:3333/projects/atlas/rules/statuses', (route) =>
    route.fulfill({ json: { state: 'ok', statuses, notFound: [] } }),
  );
}

test('em 375px, pelo teclado: salva a chave, liga a liberação, escolhe um status e mantém', async ({
  page,
}) => {
  const shot = (name: string) =>
    page.screenshot({ path: `test-results/homologacao/29-regras/${name}.png`, fullPage: true });
  await openSettings(page);
  await linkTracker(page, ['Em teste', 'Concluído', 'Closed']);
  await page.setViewportSize({ width: 375, height: 740 });
  await goTo(page, 'regras', 'Regras');

  const keyPanel = panel(page, 'Projeto no gerenciador');
  const release = panel(page, 'Liberação automática');
  const byStatus = release.getByRole('switch', { name: 'Liberar quando o ticket mudar de status' });
  await expect(byStatus).toHaveAttribute('aria-disabled', 'true');
  await expect(byStatus).toHaveAccessibleDescription(
    'Salve a chave do projeto em “Projeto no gerenciador” para ligar.',
  );
  await expectScreenSettled(page);
  await shot('1-sem-chave-375');

  const key = textbox(keyPanel, 'Chave do projeto no gerenciador de tarefas');
  await key.focus();
  await page.keyboard.type('ACME');
  await page.keyboard.press('Enter');
  await expect(keyPanel.getByRole('status')).toHaveText('Chave salva.');
  await expect(byStatus).not.toHaveAttribute('aria-disabled');

  await byStatus.focus();
  await page.keyboard.press('Space');
  const chip = release.getByRole('checkbox', { name: 'Concluído' });
  await chip.focus();
  await page.keyboard.press('Space');
  await button(release, 'Salvar liberação').focus();
  await page.keyboard.press('Enter');
  await expect(release.getByRole('status')).toHaveText('Liberação salva.');
  await expect(button(release, 'Salvar liberação')).toBeFocused();
  await shot('2-liberacao-salva-375');
  await expectTargetSizes(panel(page, 'Regras'), 'regras, 375px');
  await expectNoOverflow(panel(page, 'Regras'), 'regras, 375px');

  await page.reload();

  await expect(key).toHaveValue('ACME');
  await expect(byStatus).toBeChecked();
  await expect(chip).toBeChecked();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expectScreenSettled(page);
  await shot('3-recarregado-1280');
  await expectAccessibleScreen(page, 'regras com a liberação ligada');
});

test('em 375px, pelo teclado: desliga uma automação, salva e ela continua desligada', async ({
  page,
}) => {
  await openSettings(page);
  await page.setViewportSize({ width: 375, height: 740 });
  await goTo(page, 'regras', 'Regras');
  const automations = panel(page, 'Automações');
  const mark = automations.getByRole('switch', {
    name: 'Deploy marca o ambiente livre como em uso',
  });
  await expect(mark).toBeChecked();

  await mark.focus();
  await page.keyboard.press('Space');
  await button(automations, 'Salvar automações').focus();
  await page.keyboard.press('Enter');
  await expect(automations.getByRole('status')).toHaveText('Automações salvas.');
  await expect(button(automations, 'Salvar automações')).toBeFocused();

  await page.reload();

  await expect(mark).not.toBeChecked();
  await expectTargetSizes(panel(page, 'Regras'), 'automações, 375px');
  await expectNoOverflow(panel(page, 'Regras'), 'automações, 375px');
  await expectScreenSettled(page);
  await page.screenshot({
    path: 'test-results/homologacao/26-automacoes/regras-375.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await expectScreenSettled(page);
  await page.screenshot({
    path: 'test-results/homologacao/26-automacoes/regras-1280.png',
    fullPage: true,
  });
  await expectAccessibleScreen(page, 'regras com uma automação desligada');
});

test('sair das Regras com alteração não salva pergunta antes de descartar', async ({ page }) => {
  await openSettings(page);
  await goTo(page, 'regras', 'Regras');
  const pattern = textbox(panel(page, 'Regras'), 'Padrão do código do ticket na branch');
  await pattern.fill('AC-\\d+');
  const services = page
    .getByRole('complementary', { name: 'Menu lateral' })
    .getByRole('link', { name: 'Serviços' });
  const ask = page.getByRole('alertdialog', { name: 'Descartar alterações?' });

  await services.click();
  await expect(ask).toBeVisible();
  await expect(button(ask, 'Continuar editando')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(ask).toBeHidden();
  await expect(page).toHaveURL('/p/atlas/configuracoes/regras');
  await expect(pattern).toHaveValue('AC-\\d+');

  await services.click();
  await button(ask, 'Descartar').click();
  await expect(title(page, 'Serviços')).toBeVisible();
  await expect(services).toBeFocused();

  // Descartado, voltar às Regras mostra o que estava salvo.
  await goTo(page, 'regras', 'Regras');
  await expect(pattern).not.toHaveValue('AC-\\d+');
});

test('reordenar pelo teclado mantém o foco na linha movida', async ({ page }) => {
  await openSettings(page);
  for (const name of ['ui', 'server', 'batch']) await createService(page, name);
  const status = panel(page, 'Serviços').getByRole('status');

  // Descer move o próprio item no documento, e subir move o vizinho: os dois precisam manter o
  // foco. A ida até a ponta confere o botão desativado.
  const steps = [
    { name: 'Descer ui', position: 'ui movido para a posição 2 de 3.', order: 'server ui batch' },
    { name: 'Descer ui', position: 'ui movido para a posição 3 de 3.', order: 'server batch ui' },
    { name: 'Subir ui', position: 'ui movido para a posição 2 de 3.', order: 'server ui batch' },
    { name: 'Subir ui', position: 'ui movido para a posição 1 de 3.', order: 'ui server batch' },
  ];
  for (const { name, position, order } of steps) {
    await button(page, name).focus();
    await page.keyboard.press('Enter');
    await expect(status).toHaveText(position);
    await expect(rows(page, 'Serviços')).toHaveText(
      order.split(' ').map((service) => new RegExp(`^\\d${service}`)),
    );
    await expect(button(page, name)).toBeFocused();
  }
  await expect(button(page, 'Subir ui')).toHaveAttribute('aria-disabled', 'true');

  await page.reload();
  await expect(rows(page, 'Serviços')).toHaveText([/^1ui/, /^2server/, /^3batch/]);
});

test('em 375px, as quatro ações do serviço ficam numa linha só', async ({ page }) => {
  await openSettings(page);
  for (const name of ['ui', 'server']) await createService(page, name);
  await page.setViewportSize({ width: 375, height: 667 });
  // Criadas logo depois de abrir a tela, as linhas ainda podem estar caindo.
  await expectScreenSettled(page);

  for (const name of ['ui', 'server']) {
    const tops: number[] = [];
    for (const action of ['Subir', 'Descer', 'Editar', 'Remover']) {
      tops.push((await button(page, `${action} ${name}`).boundingBox())!.y);
    }
    expect(new Set(tops).size, `${name}: ${tops.join(', ')}`).toBe(1);
  }
  await expectTargetSizes(panel(page, 'Serviços'), 'serviços, 375px');
  await expectNoOverflow(panel(page, 'Serviços'), 'serviços, 375px');
});

/** A caixa não rola na horizontal por dentro. */
async function expectNoOverflow(locator: Locator, where: string) {
  const { content, box } = await locator.evaluate((element) => ({
    content: element.scrollWidth,
    box: element.clientWidth,
  }));
  expect(content, `${where}: rolagem horizontal`).toBeLessThanOrEqual(box);
}

/** O painel não rola na horizontal em nenhuma largura. */
async function expectNoOverflowAtWidths(page: Page, name: string) {
  for (const width of [1280, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 720 });
    await expectNoOverflow(panel(page, name), `${name}, ${width}px`);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

async function expectScreen(page: Page, screen: string) {
  await expectAccessibleScreen(page, screen);
  await page.setViewportSize({ width: 320, height: 667 });
  await expectNoHorizontalScroll(page, `${screen}, 320px`);
  await page.setViewportSize({ width: 1280, height: 720 });
}

/** Abre um modal, confere a tela nas duas larguras e fecha. */
async function expectModal(page: Page, trigger: string, title: string) {
  await button(page, trigger).click();
  const modal = dialog(page, title);
  await expect(modal).toBeVisible();
  await expectScreen(page, title);
  await page.setViewportSize({ width: 375, height: 667 });
  // O corpo do modal tem rolagem própria: a medida da página não o alcança.
  await expectNoOverflow(modal.locator('div.overflow-y-auto'), title);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
}

test('em 1280px e 375px, tela e modais são acessíveis e não rolam na horizontal', async ({
  page,
}) => {
  // Dezenas de varreduras de acessibilidade em duas larguras: passa dos 30 s do padrão.
  test.slow();
  await openSettings(page);
  await expect(page.getByText('Nenhum serviço cadastrado.')).toBeVisible();
  await expectScreen(page, 'serviços vazios');
  await goTo(page, 'ambientes', 'Ambientes');
  await expectScreen(page, 'ambientes vazios');

  await goTo(page, 'servicos', 'Serviços');
  await linkCodeConnection(page);
  await createService(page, 'ui', 'acme/atlas-ui');
  await createService(page, LONG_SERVICE, `acme/${'w'.repeat(135)}`);
  await expectScreen(page, 'serviços com cadastros');
  await expectNoOverflowAtWidths(page, 'Serviços');
  await expectModal(page, 'Novo serviço', 'Novo serviço');
  await expectModal(page, 'Editar ui', 'Editar serviço');
  await expectModal(page, `Remover ${LONG_SERVICE}`, 'Remover serviço');

  await goTo(page, 'ambientes', 'Ambientes');
  await createEnvironment(page, 'Vega', 'Interno', 'vega');
  await createEnvironment(page, LONG_ENVIRONMENT, 'Base', 'w'.repeat(80));
  await expectScreen(page, 'ambientes com cadastros');
  await expectNoOverflowAtWidths(page, 'Ambientes');
  await expectModal(page, 'Novo ambiente', 'Novo ambiente');
  await expectModal(page, 'Editar Vega', 'Editar Vega');
  await expectModal(page, `Arquivar ${LONG_ENVIRONMENT}`, `Arquivar ${LONG_ENVIRONMENT}`);

  // Erros de campo e botões ativos nas regras.
  await goTo(page, 'regras', 'Regras');
  await expectNoOverflowAtWidths(page, 'Regras');
  const rules = panel(page, 'Regras');
  await textbox(rules, 'Padrão do código do ticket na branch').fill('(');
  await button(page, 'Salvar branches e reserva').click();
  await expect(textbox(rules, 'Padrão do código do ticket na branch')).toBeFocused();
  await expectScreen(page, 'regras com erro');
});

test('outra pessoa alterou o serviço e as regras: o envio é recusado e Recarregar traz o atual', async ({
  page,
}) => {
  await openSettings(page);
  await createService(page, 'server');

  // Serviço: o formulário abre, outra pessoa salva (direto no banco, como a API faria) e só
  // depois a pessoa envia.
  await button(page, 'Editar server').click();
  const modal = dialog(page, 'Editar serviço');
  await textbox(modal, 'Branch base').fill('develop');
  await withTestDb(async (client) => {
    await client.query(`UPDATE services SET base_branch = 'release', version = version + 1`);
  });
  await modal.getByRole('button', { name: 'Salvar', exact: true }).click();

  const banner = modal.getByRole('alert');
  await expect(banner).toContainText('Outra pessoa alterou este serviço');
  // O que foi digitado fica até a pessoa recarregar, e o foco vai ao botão.
  await expect(textbox(modal, 'Branch base')).toHaveValue('develop');
  const reload = banner.getByRole('button', { name: 'Recarregar' });
  await expect(reload).toBeFocused();
  await reload.click();
  await expect(textbox(modal, 'Branch base')).toHaveValue('release');
  await expect(banner).toBeHidden();

  await textbox(modal, 'Branch base').fill('develop');
  await modal.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(modal).toBeHidden();
  await withTestDb(async (client) => {
    const { rows } = await client.query('SELECT base_branch, version FROM services');
    expect(rows).toEqual([{ base_branch: 'develop', version: 2 }]);
  });

  // Regras: a mesma conversa, na própria subpágina.
  await goTo(page, 'regras', 'Regras');
  const rules = panel(page, 'Regras');
  await rules
    .getByRole('switch', { name: 'Validar consistência de branch entre os serviços' })
    .click();
  await withTestDb(async (client) => {
    await client.query(
      `UPDATE projects SET default_duration = 'D3', rules_version = rules_version + 1`,
    );
  });
  await rules.getByRole('button', { name: 'Salvar branches e reserva' }).click();

  await expect(rules.getByRole('alert')).toContainText('Outra pessoa alterou as regras');
  await expect(
    rules.getByRole('switch', { name: 'Validar consistência de branch entre os serviços' }),
  ).not.toBeChecked();
  await rules.getByRole('button', { name: 'Recarregar' }).click();
  await expect(
    rules.getByRole('switch', { name: 'Validar consistência de branch entre os serviços' }),
  ).toBeChecked();
  await expect(rules.getByRole('combobox', { name: 'Prazo padrão da reserva' })).toHaveText(
    '3 dias',
  );
  await expect(rules.getByRole('alert')).toBeHidden();
});
