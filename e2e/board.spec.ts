// O board e o modal de ponta a ponta: navegador, web, API e banco de testes.
import { expect, test, type Page } from '@playwright/test';
import { expectAccessibleScreen } from './support/a11y';
import { resetDb } from './support/db';
import { loginAs } from './support/login';
import { goToProject, openNewProject, projectSelect } from './support/projectSelect';
import { archiveEnvironment, archiveProject, seedProject, type SeedOptions } from './support/seed';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };

const DESKTOP = { width: 1280, height: 720 };
const PHONE = { width: 375, height: 667 };

// Uma palavra só: sem quebra de linha, estoura a tela.
const LONG_NAME = 'W'.repeat(40);

const SERVICES = [{ name: 'ui' }, { name: 'server' }, { name: 'batch', baseBranch: 'master' }];

const ATLAS: SeedOptions = {
  project: 'atlas',
  services: SERVICES,
  environments: [
    {
      name: 'Vega',
      branches: { ui: 'main', server: 'main', batch: 'master' },
      deployedMinutesAgo: 2 * 24 * 60,
    },
    {
      name: 'Lyra',
      usage: 'in_use',
      ticket: { key: 'AC-1234', title: 'Nova tela de checkout', status: 'in homolog' },
      dev: 'Pedro L.',
      qa: 'Marina T.',
      branches: {
        ui: 'feat/AC-1234-checkout',
        server: 'feat/AC-1234-checkout',
        batch: 'feat/AC-1234-checkout',
      },
      deployedMinutesAgo: 40,
    },
    {
      name: 'Hydra',
      type: 'external',
      usage: 'in_use',
      ticket: { key: 'AC-88', title: 'Pagamento recorrente' },
      dev: 'Caio F.',
      // O `batch` ficou em `main`, que não é a base dele nem a branch do ticket: diverge.
      branches: { ui: 'feat/AC-88-recorrencia', server: 'feat/AC-88-recorrencia', batch: 'main' },
      deployedMinutesAgo: 3 * 60,
    },
  ],
};

// Cada teste começa sem equipe, sem depender da ordem de execução.
test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const textbox = (page: Page, name: string) => page.getByRole('textbox', { name });
const column = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const card = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const envModal = (page: Page, name: string) =>
  page.getByRole('dialog', { name: `Ambiente ${name}` });
// Os tokens aparecem em minúsculas só por estilo.
const token = (page: Page, text: string) =>
  page.getByRole('button', { name: new RegExp(`^${text}$`, 'i') });

/**
 * A linha de situação da atualização, ao lado do botão. O `main` tem outras linhas
 * `role="status"`: a do limite e a do ambiente criado.
 */
const refreshStatus = (page: Page) =>
  button(page, 'Atualizar o board').locator('..').getByRole('status');

/** O que o navegador dispara ao voltar para a aba: o app busca os dados de novo. */
const focusTab = (page: Page) =>
  page.evaluate(() => void window.dispatchEvent(new Event('visibilitychange')));

/**
 * O fechamento de um diálogo mexe no foco num passo à parte: um `toBeFocused` imediato passaria
 * mesmo que o foco fosse tirado logo depois.
 */
async function expectKeepsFocus(page: Page, target: ReturnType<Page['locator']>) {
  await expect(target).toBeFocused();
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));
  await expect(target).toBeFocused();
}

/** Entra como dona e cria a equipe pela tela, chegando ao board vazio do Atlas. */
async function createTeam(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await textbox(page, 'Nome da equipe').fill('Acme');
  await textbox(page, 'Primeiro projeto').fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(page.getByRole('heading', { name: 'Nenhum ambiente ainda' })).toBeVisible();
}

/** O board do Atlas com os ambientes do banco. */
async function openBoard(page: Page) {
  await createTeam(page);
  await seedProject(ATLAS);
  await page.goto('/p/atlas');
  await expect(card(page, 'Vega')).toBeVisible();
}

test('board mostra colunas, contagens, alinhados e divergência', async ({ page }) => {
  await openBoard(page);

  for (const text of ['1 Livre', '0 Reservado', '2 Em uso', '0 Bloqueado']) {
    await expect(token(page, text)).toBeVisible();
  }
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    /Livres/,
    /Reservados/,
    /Em uso/,
    /Bloqueados/,
  ]);
  await expect(column(page, 'Livres').getByRole('article')).toHaveText([/Vega.*3\/3 alinhados/]);
  await expect(column(page, 'Reservados').getByRole('article')).toHaveCount(0);
  await expect(column(page, 'Bloqueados').getByRole('article')).toHaveCount(0);
  // Por nome, como a API devolve.
  await expect(column(page, 'Em uso').getByRole('article')).toHaveText([/Hydra/, /Lyra/]);

  const lyra = page.getByRole('article', { name: 'Lyra' });
  await expect(lyra).toContainText('Nova tela de checkout · AC-1234');
  await expect(lyra).toContainText('feat/AC-1234-checkout');
  await expect(lyra).toContainText('há 40 min');
  await expect(lyra).toContainText('3/3 alinhados');
  await expect(lyra.getByRole('list', { name: 'Pessoas' })).toContainText('Marina T.');

  const hydra = page.getByRole('article', { name: 'Hydra' });
  await expect(hydra).toContainText('2/3 · batch diverge');
  await expect(hydra).toContainText(
    'O serviço batch está em main e não combina com feat/AC-88-recorrencia.',
  );

  await card(page, 'Hydra').click();
  const panel = envModal(page, 'Hydra');
  await expect(panel).toContainText('Serviços divergentes');
  await expect(panel.getByRole('table', { name: 'Serviços do ambiente' })).toBeVisible();
  await expect(panel.getByRole('row')).toHaveText([
    /Serviço.*Branch.*Deploy/,
    /ui.*feat\/AC-88-recorrencia.*Manual.*há 3 horas.*Alinhado/,
    /server.*feat\/AC-88-recorrencia.*Alinhado/,
    /batch.*main.*Diverge/,
  ]);
});

test('destaque fica na URL e sobrevive a abrir e fechar o modal', async ({ page }) => {
  await openBoard(page);

  await token(page, '2 Em uso').click();
  await expect(page).toHaveURL('/p/atlas?destaque=uso');
  await expect(column(page, 'Livres')).toHaveCSS('opacity', '0.88');
  await expect(column(page, 'Em uso')).toHaveCSS('opacity', '1');

  await card(page, 'Lyra').click();
  await expect(page).toHaveURL('/p/atlas/ambientes/lyra?destaque=uso');
  await expect(envModal(page, 'Lyra')).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(envModal(page, 'Lyra')).toBeHidden();
  await expect(page).toHaveURL('/p/atlas?destaque=uso');
  await expect(token(page, '2 Em uso')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(token(page, '2 Em uso')).toHaveAttribute('aria-pressed', 'true');
  await expect(column(page, 'Livres')).toHaveCSS('opacity', '0.88');

  await token(page, '2 Em uso').click();
  await expect(page).toHaveURL('/p/atlas');
  await expect(column(page, 'Livres')).toHaveCSS('opacity', '1');
});

test('abrir pelo teclado, fechar com Esc e voltar ao card', async ({ page }) => {
  await openBoard(page);

  await card(page, 'Lyra').focus();
  await page.keyboard.press('Enter');
  await expect(envModal(page, 'Lyra')).toBeVisible();
  await expect(button(page, 'Fechar')).toBeFocused();
  // O corpo é uma parada do Tab, depois vêm o status (que troca o uso), "Liberar" (o Lyra está em
  // uso), "Bloquear" e os campos editáveis.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('group', { name: 'Detalhes do ambiente' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Editar uso: Em uso')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Liberar')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Bloquear')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /^Editar ticket:/ })).toBeFocused();
  // Para trás, a partir do corpo, vem o topo: o foco não sai do modal.
  await page.getByRole('group', { name: 'Detalhes do ambiente' }).focus();
  await page.keyboard.press('Shift+Tab');
  await expect(button(page, 'Fechar')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(button(page, 'Copiar link do ambiente')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(envModal(page, 'Lyra')).toBeHidden();
  await expect(page).toHaveURL('/p/atlas');
  await expectKeepsFocus(page, card(page, 'Lyra'));

  // O histórico do navegador também abre e fecha.
  await page.goForward();
  await expect(envModal(page, 'Lyra')).toBeVisible();
  await page.goBack();
  await expect(envModal(page, 'Lyra')).toBeHidden();
  await expectKeepsFocus(page, card(page, 'Lyra'));
});

test('em 375px, o aviso do link copiado vai para uma linha própria', async ({ page }) => {
  await openBoard(page);
  await page.setViewportSize(PHONE);
  await card(page, 'Lyra').click();
  const dialog = envModal(page, 'Lyra');
  await button(page, 'Copiar link do ambiente').click();

  // Copiou ou não (depende da permissão do navegador): o aviso não espreme o caminho.
  const notice = dialog.getByRole('status').filter({ hasText: /copi/i });
  await expect(notice).toBeVisible();
  const close = (await button(page, 'Fechar').boundingBox())!;
  expect((await notice.boundingBox())!.y).toBeGreaterThanOrEqual(close.y + close.height);
  await expectNoOverflow(page, '[role="dialog"]', 'topo com aviso');
});

test('clique duplo no card abre uma vez só, e Esc fecha', async ({ page }) => {
  await openBoard(page);
  await token(page, '2 Em uso').click();
  await expect(page).toHaveURL('/p/atlas?destaque=uso');

  /** A posição no histórico, que o react-router grava em cada entrada. */
  const position = () => page.evaluate(() => (window.history.state as { idx: number }).idx);
  const onBoard = await position();

  await card(page, 'Lyra').dblclick();
  await expect(envModal(page, 'Lyra')).toBeVisible();
  expect(await position()).toBe(onBoard + 1);
  await page.keyboard.press('Escape');

  await expect(envModal(page, 'Lyra')).toBeHidden();
  await expect(page).toHaveURL('/p/atlas?destaque=uso');
  await expectKeepsFocus(page, card(page, 'Lyra'));
  expect(await position()).toBe(onBoard);
});

test('o modal fica no meio e não muda de altura ao editar um campo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openBoard(page);
  await card(page, 'Lyra').click();
  const dialog = envModal(page, 'Lyra');
  // 60px sobram em cima e embaixo: (900 - 780) / 2. O `poll` espera a entrada terminar.
  const centered = { x: 100, y: 60, width: 1080, height: 780 };

  await expect.poll(() => dialog.boundingBox()).toEqual(centered);
  await page.getByRole('button', { name: /^Editar ticket:/ }).click();
  await expect(page.getByRole('textbox', { name: 'Título' })).toBeVisible();
  expect(await dialog.boundingBox()).toEqual(centered);
});

// O ambiente mais cheio numa tela baixa: o topo fica, o corpo rola.
test('em tela baixa o modal cabe na janela', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  await openBoard(page);
  await card(page, 'Hydra').click();
  const dialog = envModal(page, 'Hydra');

  await expect
    .poll(() => dialog.boundingBox())
    .toEqual({ x: 100, y: 40, width: 1080, height: 420 });
  await page.getByRole('button', { name: /^Editar ticket:/ }).click();
  await expect(button(page, 'Fechar')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('textbox', { name: 'Chave' })).toBeInViewport();
});

test('link direto, fechar, foco no card', async ({ page }) => {
  await openBoard(page);

  await page.goto('/p/atlas/ambientes/vega');
  await expect(envModal(page, 'Vega')).toBeVisible();
  await button(page, 'Fechar').click();

  await expect(envModal(page, 'Vega')).toBeHidden();
  await expect(page).toHaveURL('/p/atlas');
  await expectKeepsFocus(page, card(page, 'Vega'));

  await page.goto('/p/atlas/ambientes/draco');
  await expect(page.getByRole('alert')).toContainText('Ambiente não encontrado');
  await expect(page).toHaveURL('/p/atlas');
  await expectKeepsFocus(page, heading(page, 'Board'));
  await button(page, 'Fechar aviso').press('Enter');
  await expect(page.getByRole('alert')).toBeHidden();
  await expectKeepsFocus(page, heading(page, 'Board'));
});

test('Atualizar mostra um ambiente inserido por fora', async ({ page }) => {
  await openBoard(page);
  await seedProject({ project: 'atlas', environments: [{ name: 'Atria' }] });
  await expect(card(page, 'Atria')).toHaveCount(0);

  await button(page, 'Atualizar o board').press('Enter');

  await expect(card(page, 'Atria')).toBeVisible();
  await expect(token(page, '2 Livre')).toBeVisible();
  await expect(refreshStatus(page)).toHaveText('Board atualizado.');
  await expect(button(page, 'Atualizar o board')).toBeFocused();
});

// Sem plataforma de verdade no e2e, a resposta da conferência é trocada no navegador; a rota em si
// roda no teste acima.
test('Atualizar diz o que liberou e o que não foi conferido, em desktop e 375px', async ({
  page,
}) => {
  await openBoard(page);
  await page.route('**/projects/atlas/refresh', (route) =>
    route.fulfill({
      json: { released: ['Lyra', 'Hydra'], failed: ['merge', 'tickets'] },
      headers: { 'Access-Control-Allow-Origin': 'http://localhost:5173' },
    }),
  );

  await button(page, 'Atualizar o board').press('Enter');

  await expect(refreshStatus(page)).toHaveText('Lyra e Hydra liberados.');
  await expect(page.getByRole('alert')).toContainText(
    'Não foi possível conferir os PRs mesclados e os tickets.',
  );
  await expect(button(page, 'Atualizar o board')).toBeFocused();
  for (const [screen, viewport] of [
    ['desktop', DESKTOP],
    ['375', PHONE],
  ] as const) {
    await page.setViewportSize(viewport);
    await page.screenshot({ path: `test-results/homologacao/28-board-${screen}.png` });
  }
  await expectAccessibleScreen(page, 'board depois de atualizar');
});

test('ambiente arquivado por fora com o modal aberto volta ao board', async ({ page }) => {
  await openBoard(page);
  await card(page, 'Vega').click();
  await expect(envModal(page, 'Vega')).toBeVisible();

  await archiveEnvironment('atlas', 'vega');
  await focusTab(page);

  await expect(page.getByRole('alert')).toContainText('Ambiente não encontrado');
  await expect(envModal(page, 'Vega')).toBeHidden();
  await expect(page).toHaveURL('/p/atlas');
  await expectKeepsFocus(page, heading(page, 'Board'));
});

test('falha de rede mantém os dados no board e no modal, e "Tentar de novo" recupera', async ({
  page,
}) => {
  await openBoard(page);
  // O app repete a busca três vezes, esperando 1, 2 e 4 s, antes de avisar.
  const afterRetries = { timeout: 15_000 };
  await page.route('**/projects/atlas/board', (route) => route.abort());

  await button(page, 'Atualizar o board').click();

  await expect(page.getByRole('alert')).toContainText(
    'Não foi possível atualizar o board',
    afterRetries,
  );
  await expect(card(page, 'Vega')).toBeVisible();
  await expect(refreshStatus(page)).toHaveText('');

  await card(page, 'Lyra').click();
  const panel = envModal(page, 'Lyra');
  await expect(panel.getByRole('alert')).toContainText('Não foi possível atualizar o board');
  await expect(panel).toContainText('AC-1234');

  await page.unroute('**/projects/atlas/board');
  await panel.getByRole('button', { name: 'Tentar de novo' }).click();

  await expect(panel.getByRole('alert')).toBeHidden();
  await expectKeepsFocus(page, button(page, 'Fechar'));
});

test('trocar de projeto pelo seletor mantém o foco nele, e o projeto sumir leva ao título', async ({
  page,
}) => {
  await openBoard(page);
  await openNewProject(page);
  await textbox(page, 'Nome do projeto').fill('Lyra Web');
  await textbox(page, 'Nome do projeto').press('Enter');
  await expect(page).toHaveURL('/p/lyra-web');

  // O seletor continua na tela: o foco volta a ele, e não se perde.
  await goToProject(page, 'atlas');
  await expectKeepsFocus(page, projectSelect(page));

  await card(page, 'Vega').click();
  await expect(envModal(page, 'Vega')).toBeVisible();
  await archiveProject('atlas');
  await focusTab(page);

  await expect(envModal(page, 'Vega')).toBeHidden();
  await expectKeepsFocus(page, heading(page, 'Projeto não encontrado'));
});

/** A caixa não rola na horizontal por dentro. */
async function expectNoOverflow(page: Page, selector: string, where: string) {
  const { content, box } = await page.locator(selector).evaluate((element) => ({
    content: element.scrollWidth,
    box: element.clientWidth,
  }));
  expect(content, `${where}: rolagem horizontal`).toBeLessThanOrEqual(box);
}

/** Axe, alvos e largura em 1280px e 375px; a tela volta ao tamanho de mesa. */
async function expectScreen(page: Page, screen: string) {
  await expectAccessibleScreen(page, screen);
  await page.setViewportSize(DESKTOP);
}

test('em 1280px e 375px, board (com e sem destaque), modal, vazio e modal sem violações do axe, alvos de 44px e sem rolagem horizontal da página', async ({
  page,
}) => {
  test.slow();
  await createTeam(page);
  await expectScreen(page, 'board vazio');

  await seedProject(ATLAS);
  // Nomes e textos longos, sem espaços, e um serviço sem branch.
  await seedProject({
    project: 'atlas',
    environments: [
      {
        name: LONG_NAME,
        type: 'base',
        usage: 'in_use',
        ticket: { key: 'AC-9999999', title: 'T'.repeat(80), status: 'j'.repeat(60) },
        dev: 'D'.repeat(60),
        qa: 'Q'.repeat(60),
        branches: { ui: `feat/${'b'.repeat(120)}`, server: 'main' },
      },
    ],
  });
  await page.goto('/p/atlas');
  await expect(card(page, LONG_NAME)).toBeVisible();
  await expectScreen(page, 'board');

  await token(page, '1 Livre').click();
  // Mede depois da transição de opacidade.
  await expect(column(page, 'Em uso')).toHaveCSS('opacity', '0.88');
  await expectScreen(page, 'board com destaque');
  await token(page, '1 Livre').click();
  await expect(column(page, 'Em uso')).toHaveCSS('opacity', '1');

  for (const name of ['Hydra', LONG_NAME]) {
    await card(page, name).click();
    await expect(envModal(page, name)).toBeVisible();
    await expectScreen(page, `modal ${name}`);
    await page.setViewportSize(PHONE);
    // O corpo do modal tem rolagem própria: a medida da página não o alcança.
    await expectNoOverflow(page, '[aria-label="Detalhes do ambiente"]', `modal ${name}`);
    // O topo fica fora do corpo: o modal corta o que sobra, e a medida dele denuncia.
    await expectNoOverflow(page, '[role="dialog"]', `topo ${name}`);
    await page.setViewportSize(DESKTOP);
    await page.keyboard.press('Escape');
    await expect(envModal(page, name)).toBeHidden();
  }

  await button(page, 'Novo ambiente (coluna Livres)').click();
  const modal = page.getByRole('dialog', { name: 'Novo ambiente' });
  await expect(modal).toBeVisible();
  await expectScreen(page, 'modal pelo board');
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expectKeepsFocus(page, button(page, 'Novo ambiente (coluna Livres)'));

  await page.goto('/p/atlas/ambientes/draco');
  await expect(page.getByRole('alert')).toBeVisible();
  await expectScreen(page, 'ambiente não encontrado');
});

const LIMIT_MESSAGE = 'Um projeto pode ter no máximo 50 ambientes.';

/** `count` ambientes livres no Atlas, inseridos direto no banco. */
const seedEnvironments = (count: number) =>
  seedProject({
    project: 'atlas',
    environments: Array.from({ length: count }, (_, index) => ({ name: `env-${index + 1}` })),
  });

test('no limite de 50, os "Novo" ficam desativados, sem violações do axe e com a frase visível em 375px', async ({
  page,
}) => {
  test.slow();
  await createTeam(page);
  await seedEnvironments(50);
  await page.goto('/p/atlas');
  await expect(card(page, 'env-1')).toBeVisible();

  const add = button(page, 'Novo · limite de 50 ambientes (coluna Livres)');
  await expect(add).toHaveAttribute('aria-disabled', 'true');
  await expect(add).toHaveText('Novo · limite de 50');
  await expect(add).toHaveAccessibleDescription(LIMIT_MESSAGE);
  await expectAccessibleScreen(page, 'board no limite');

  await page.setViewportSize(PHONE);
  // Inteira na janela, sem precisar rolar: ela fica fora da caixa das colunas.
  await expect(page.getByText(LIMIT_MESSAGE)).toBeInViewport({ ratio: 1 });
});

test('criar o 50º pelo "Novo" anuncia o ambiente em Livres e trava os botões', async ({ page }) => {
  await createTeam(page);
  await seedEnvironments(49);
  await page.goto('/p/atlas');
  await expect(card(page, 'env-1')).toBeVisible();
  const announcement = page.locator('main p.sr-only[role="status"]');
  await expect(announcement).toHaveText('');
  await expect(page.getByText(LIMIT_MESSAGE)).toBeHidden();

  // No limite o nome do botão muda: este localizador vale antes e depois.
  const add = page.getByRole('button', { name: /\(coluna Em uso\)$/ });
  await add.click();
  await textbox(page, 'Nome do ambiente').fill('Lyra');
  await textbox(page, 'Nome do ambiente').press('Enter');

  await expect(announcement).toHaveText('Lyra criado em Livres.');
  await expect(
    column(page, 'Livres').getByRole('link', { name: 'Lyra', exact: true }),
  ).toBeVisible();
  await expect(page.getByText(LIMIT_MESSAGE)).toBeVisible();
  await expect(add).toHaveAttribute('aria-disabled', 'true');
  await expectKeepsFocus(page, add);
});
