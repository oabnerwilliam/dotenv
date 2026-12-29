// O aviso do pipeline de ponta a ponta: o admin gera o token na tela, o "pipeline" (uma chamada
// HTTP) avisa um deploy e o aviso aparece. O token nunca fica guardado no banco.
import { createHash } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import {
  expectAccessibleScreen,
  expectNoHorizontalScroll,
  expectTargetSizes,
  VIEWPORTS,
} from './support/a11y';
import { resetDb, withTestDb } from './support/db';
import { loginAs } from './support/login';
import { openTeamPage } from './support/teamPages';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
const GUEST = { email: 'convidada@acme.example', name: 'Convidada Acme' };
const INGEST_URL = 'http://localhost:3333/ingest/deploys';

test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const panel = (page: Page) => page.getByRole('region', { name: 'Deploys', exact: true });
const readingPanel = (page: Page) => page.getByRole('region', { name: 'Leituras das conexões' });

async function createTeam(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(heading(page, 'Board')).toBeVisible();
}

async function openPanel(page: Page) {
  await page.goto('/p/atlas/configuracoes/deploys');
  await expect(heading(page, 'Deploys')).toBeVisible();
  await expect(panel(page)).toBeVisible();
}

async function openReading(page: Page) {
  await page.goto('/p/atlas/configuracoes/leituras');
  await expect(heading(page, 'Leituras das conexões')).toBeVisible();
}

/** Gera o token pela tela e devolve o valor mostrado. */
async function generateToken(page: Page): Promise<string> {
  await button(page, 'Gerar token').click();
  const box = panel(page).getByRole('group', { name: 'Token gerado. Copie agora.' });
  await expect(box).toBeFocused();
  const token = await box.locator('code').innerText();
  expect(token).toMatch(/^envp_[A-Za-z0-9_-]{43}$/);
  return token;
}

const notify = (page: Page, token: string, body: object) =>
  page.request.post(INGEST_URL, { headers: { Authorization: `Bearer ${token}` }, data: body });

test('admin gera o token, o pipeline avisa um deploy e o aviso aparece', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await createTeam(page);
  await openPanel(page);
  await expect(panel(page).getByText(/Nenhum token gerado/)).toBeVisible();
  await expect(panel(page).getByText(/Nenhum deploy registrado ainda/)).toBeVisible();
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText([
    'Deploys recentes',
    'Como o pipeline se identifica',
    'Como configurar o pipeline',
  ]);
  await expectAccessibleScreen(page, 'página Deploys, sem token');

  const token = await generateToken(page);
  await expectAccessibleScreen(page, 'página Deploys, token novo');
  await page.setViewportSize({ width: 1280, height: 720 });
  await panel(page).screenshot({
    path: 'test-results/homologacao/pagina-deploys-token-novo.png',
  });

  // No banco, só o hash: o valor nunca é guardado.
  await withTestDb(async (client) => {
    const { rows } = await client.query<{ token_hash: string }>(
      'SELECT token_hash FROM ingest_tokens',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.token_hash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  // O "pipeline" avisa. Ambiente e serviço não existem no cadastro: o aviso é aceito e fica
  // marcado como sem correspondência.
  const accepted = await notify(page, token, {
    environment: 'lyra',
    service: 'api',
    branch: 'feat/ABC-12-frete',
    commit: 'a1b2c3d4',
  });
  expect(accepted.status()).toBe(202);
  expect(await accepted.json()).toMatchObject({ environmentMatched: false, serviceMatched: false });

  // Depois de recarregar, o token some da tela (só o prefixo) e o aviso está na lista.
  await page.reload();
  await expect(panel(page)).toBeVisible();
  await expect(page.locator('body')).not.toContainText(token);
  await expect(panel(page).getByText(`${token.slice(0, 9)}…`)).toBeVisible();
  const list = panel(page).getByRole('list', { name: 'Deploys recentes' });
  await expect(list).toContainText('feat/ABC-12-frete');
  await expect(list).toContainText('Ambiente sem correspondência');
  await expect(list).toContainText('Serviço sem correspondência');
  await expectAccessibleScreen(page, 'página Deploys, com avisos');
  await page.setViewportSize({ width: 1280, height: 720 });
  await panel(page).screenshot({
    path: 'test-results/homologacao/pagina-deploys-com-avisos.png',
  });

  // Os trechos citam o segredo, nunca o token.
  const snippet = panel(page).locator('pre');
  await expect(snippet).toContainText('ENV_INGEST_TOKEN');
  // O primeiro trecho usa a action pública, que leva só a base e acrescenta o caminho do aviso.
  await expect(snippet).toContainText(`url: '${INGEST_URL.replace('/ingest/deploys', '')}'`);
  await expect(snippet).toContainText('notify-deploy@v2');
  await expect(snippet).not.toContainText(token);
});

test('trocar o token invalida o antigo na hora', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await createTeam(page);
  await openPanel(page);
  const first = await generateToken(page);
  expect(
    (await notify(page, first, { environment: 'a', service: 'b', branch: 'c' })).status(),
  ).toBe(202);

  // Só com teclado: abre o modal, confirma e o foco vai para o valor novo.
  await button(page, 'Gerar de novo').focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Gerar um novo token?' });
  await expect(dialog).toBeVisible();
  await expectAccessibleScreen(page, 'página Deploys, trocar token');
  await dialog.getByRole('button', { name: 'Gerar novo token' }).click();
  await expect(dialog).toBeHidden();
  const box = panel(page).getByRole('group', { name: 'Token gerado. Copie agora.' });
  await expect(box).toBeFocused();
  const second = await box.locator('code').innerText();
  expect(second).not.toBe(first);

  const old = await notify(page, first, { environment: 'a', service: 'b', branch: 'c' });
  expect(old.status()).toBe(401);
  expect(await old.json()).toMatchObject({ code: 'UNAUTHENTICATED' });
  expect(
    (await notify(page, second, { environment: 'a', service: 'b', branch: 'c' })).status(),
  ).toBe(202);
});

test('a tela cabe em desktop e em 375px, com alvos de 44px', async ({ page }) => {
  await createTeam(page);
  for (const { name, size } of VIEWPORTS) {
    await page.setViewportSize(size);
    await openPanel(page);
    if (await button(page, 'Gerar token').isVisible()) await generateToken(page);
    await expectNoHorizontalScroll(page, `página Deploys, ${name}`);
    await expectTargetSizes(panel(page), `página Deploys, ${name}`);
    await panel(page).screenshot({
      path: `test-results/homologacao/pagina-deploys-${name}.png`,
    });
  }
});

test('sem conexão de código, a leitura do código explica o que fazer, em desktop e em 375px', async ({
  page,
}) => {
  await createTeam(page);
  for (const { name, size } of VIEWPORTS) {
    await page.setViewportSize(size);
    await openReading(page);
    await expect(readingPanel(page)).toBeVisible();
    await expect(readingPanel(page).getByText(/ainda não lê os deploys/)).toBeVisible();
    await expect(button(page, 'Atualizar agora')).toHaveCount(0);
    await expectAccessibleScreen(page, `leitura do código, ${name}`);
    await expectNoHorizontalScroll(page, `leitura do código, ${name}`);
    await readingPanel(page).screenshot({
      path: `test-results/homologacao/leitura-do-codigo-${name}.png`,
    });
  }
});

// O aviso sem token (identidade do job): o admin autoriza repositórios no painel. O aviso por JWT em
// si fica nos testes de integração da API: aqui não há as chaves da plataforma de pipeline.
const repositories = (page: Page) =>
  panel(page).getByRole('region', { name: 'Repositórios autorizados' });

test('admin autoriza e remove um repositório, e o trecho sem segredo cita o projeto', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await createTeam(page);
  await openPanel(page);
  const area = repositories(page);
  await expect(area.getByText(/Nenhum repositório autorizado/)).toBeVisible();
  await expectAccessibleScreen(page, 'repositórios autorizados, vazio');

  // O identificador que o workflow cita, mostrado na tela, é o do projeto no banco.
  let projectId = '';
  await withTestDb(async (client) => {
    const { rows } = await client.query<{ id: string }>('SELECT id FROM projects');
    projectId = rows[0]!.id;
  });
  await expect(area.getByText(projectId)).toBeVisible();

  // O trecho sem segredo traz a permissão do job e o projeto já preenchido.
  await panel(page)
    .getByRole('radio', { name: /\(sem segredo\)/ })
    .click();
  const snippet = panel(page).locator('pre');
  await expect(snippet).toContainText('id-token: write');
  await expect(snippet).toContainText(`project: '${projectId}'`);
  await expect(snippet).not.toContainText('ENV_INGEST_TOKEN');

  // O exemplo mínimo (só ambiente e serviço) fica ao lado: sem url, project nem token, e dizendo
  // quando vale.
  await panel(page)
    .getByRole('radio', { name: /\(mínimo\)/ })
    .click();
  await expect(snippet).toContainText('id-token: write');
  await expect(snippet).toContainText('environment: NOME_DO_AMBIENTE');
  await expect(snippet).toContainText('service: NOME_DO_SERVICO');
  await expect(snippet).toContainText('Confirmado');
  await expect(snippet).not.toContainText(projectId);
  // Entradas da action só no começo da linha (o `id-token: write` da permissão não conta).
  const minimal = (await snippet.textContent()) ?? '';
  for (const entrada of ['url', 'project', 'token']) {
    expect(minimal).not.toMatch(new RegExp(`^\\s*${entrada}:`, 'm'));
  }
  await expectAccessibleScreen(page, 'trecho mínimo, só ambiente e serviço');
  await panel(page).screenshot({ path: 'test-results/homologacao/trecho-minimo.png' });

  // Só com teclado: preenche, envia e o item aparece, ainda sem confirmação.
  await area.getByRole('textbox', { name: 'Repositório' }).focus();
  await page.keyboard.type('Acme/Atlas-API');
  await page.keyboard.press('Enter');
  const item = area.getByRole('listitem').filter({ hasText: 'Acme/Atlas-API' });
  await expect(item).toBeVisible();
  await expect(item).toContainText('Aguardando o primeiro aviso');
  await expect(area.getByRole('textbox', { name: 'Repositório' })).toHaveValue('');
  await withTestDb(async (client) => {
    const { rows } = await client.query<{ name_key: string; external_id: string | null }>(
      'SELECT name_key, external_id FROM ingest_repositories',
    );
    expect(rows).toEqual([{ name_key: 'acme/atlas-api', external_id: null }]);
  });
  await expectAccessibleScreen(page, 'repositórios autorizados, com um repositório');
  await area.screenshot({ path: 'test-results/homologacao/repositorios-autorizados.png' });

  // Repetido (outra caixa): o erro do servidor aparece no campo.
  await area.getByRole('textbox', { name: 'Repositório' }).fill('ACME/atlas-api');
  await button(page, 'Autorizar repositório').click();
  await expect(area.getByText('Este repositório já está autorizado neste projeto.')).toBeVisible();
  await expect(area.getByRole('textbox', { name: 'Repositório' })).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  // Formato inválido.
  await area.getByRole('textbox', { name: 'Repositório' }).fill('sem-barra');
  await button(page, 'Autorizar repositório').click();
  await expect(area.getByText(/dono\/nome, por exemplo/).last()).toBeVisible();

  // Remover pede confirmação; cancelar devolve o foco.
  const remove = button(page, 'Remover Acme/Atlas-API');
  await expect(remove).toBeVisible();
  await remove.focus();
  await expect(remove).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Remover o repositório?' });
  await expect(dialog).toBeVisible();
  await expectAccessibleScreen(page, 'repositórios autorizados, remover');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
  await expect(remove).toBeFocused();

  await remove.click();
  await dialog.getByRole('button', { name: 'Remover repositório' }).click();
  await expect(dialog).toBeHidden();
  await expect(area.getByText(/Nenhum repositório autorizado/)).toBeVisible();
  await withTestDb(async (client) => {
    const { rows } = await client.query('SELECT 1 FROM ingest_repositories');
    expect(rows).toHaveLength(0);
  });
});

/** Abre outro navegador para a convidada, que entra e aceita o convite pela tela de entrar. */
async function joinAs(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  await loginAs(page, GUEST);
  await page.goto('/onboarding/entrar');
  await page.getByRole('button', { name: /^Aceitar o convite da equipe Acme/ }).click();
  await expect(heading(page, 'Board')).toBeVisible();
  return page;
}

test('o membro vê os repositórios e o identificador, sem poder editar', async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await createTeam(page);
  await openPanel(page);
  await page.getByRole('textbox', { name: 'Repositório' }).fill('Acme/Atlas-API');
  await button(page, 'Autorizar repositório').click();
  await expect(repositories(page).getByText(/Acme\/Atlas-API/)).toBeVisible();

  // Convida a membro (papel padrão) e entra com ela.
  await openTeamPage(page, 'Membros');
  await page.getByRole('textbox', { name: 'E-mail' }).fill(GUEST.email);
  await page.getByRole('textbox', { name: 'E-mail' }).press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Convite criado' })).toBeVisible();
  const guest = await joinAs(browser);

  await openPanel(guest);
  const area = repositories(guest);
  await expect(area.getByText(/Acme\/Atlas-API/)).toBeVisible();
  await expect(area.getByText(/Só administradores autorizam ou removem/)).toBeVisible();
  await expect(area.getByRole('textbox')).toHaveCount(0);
  await expect(area.getByRole('button', { name: /^Remover/ })).toHaveCount(0);
  await expectAccessibleScreen(guest, 'repositórios autorizados, membro');
  await guest.context().close();
});

test('os repositórios autorizados cabem em desktop e em 375px, com alvos de 44px', async ({
  page,
}) => {
  await createTeam(page);
  for (const { name, size } of VIEWPORTS) {
    await page.setViewportSize(size);
    await openPanel(page);
    const area = repositories(page);
    if (name === VIEWPORTS[0]!.name) {
      await area
        .getByRole('textbox', { name: 'Repositório' })
        .fill(`Acme/${'servico-com-nome-bem-longo-'.repeat(3)}api`);
      await button(page, 'Autorizar repositório').click();
      await expect(area.getByRole('listitem')).toHaveCount(1);
    }
    await expectNoHorizontalScroll(page, `repositórios autorizados, ${name}`);
    await expectTargetSizes(area, `repositórios autorizados, ${name}`);
    await area.screenshot({
      path: `test-results/homologacao/repositorios-autorizados-${name}.png`,
    });
  }
});

// A plataforma não existe no teste: a lista de repositórios da conexão é interceptada.
test('escolher da conexão preenche o repositório, só com o teclado, em desktop e 375px', async ({
  page,
}) => {
  // Duas voltas, com varredura de acessibilidade em cada uma: passa dos 30 s do padrão.
  test.slow();
  await createTeam(page);
  // A conexão tem de ser da plataforma que identifica o pipeline, e o teste não escreve o nome
  // dela: autoriza um repositório e lê do banco o que a tela gravou.
  await openPanel(page);
  await page.getByRole('textbox', { name: 'Repositório' }).fill('Acme/Atlas-Semente');
  await button(page, 'Autorizar repositório').click();
  await expect(repositories(page).getByRole('listitem')).toHaveCount(1);
  await withTestDb(async (client) => {
    await client.query(`
      WITH c AS (
        INSERT INTO connections (id, team_id, kind, provider, name, credential_cipher)
        SELECT gen_random_uuid(), team_id, 'code', provider, 'Código da Acme', 'x'
        FROM ingest_repositories
        RETURNING id
      )
      UPDATE projects SET code_connection_id = (SELECT id FROM c)`);
  });
  // O nome longo primeiro: é o escolhido na primeira volta, a de 375px, onde a largura aperta.
  const names = [`servico-${'com-nome-bem-longo-'.repeat(3)}api`, 'atlas-ui', 'atlas-server'];
  await page.route('http://localhost:3333/projects/atlas/repositories', (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': 'http://localhost:5173' },
      json: {
        repositories: names.map((name) => ({
          externalId: `acme/${name}`,
          name,
          url: `https://code.acme.example/acme/${name}`,
          defaultBranch: 'main',
        })),
        complete: true,
      },
    }),
  );

  for (const { name, size } of [...VIEWPORTS].reverse()) {
    await page.setViewportSize(size);
    await openPanel(page);
    const area = repositories(page);
    const picker = area.getByRole('combobox', { name: 'Escolher da conexão' });
    const field = area.getByRole('textbox', { name: 'Repositório' });
    await picker.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('option').first()).toBeVisible();
    await page.screenshot({ path: `test-results/homologacao/escolher-da-conexao-${name}.png` });
    await page.keyboard.press('Enter');
    await expect(field).not.toHaveValue('');
    await expect(picker).toBeFocused();
    await expectAccessibleScreen(page, `escolher da conexão, ${name}`);
    // A conferência acima passa pelos dois tamanhos e termina no menor.
    await page.setViewportSize(size);
    await expectNoHorizontalScroll(page, `escolher da conexão, ${name}`);
    await expectTargetSizes(area, `escolher da conexão, ${name}`);
    await area.screenshot({ path: `test-results/homologacao/repositorio-escolhido-${name}.png` });

    // Autorizado, o repositório sai da lista.
    const chosen = await field.inputValue();
    await field.press('Enter');
    await expect(area.getByRole('listitem').filter({ hasText: chosen })).toBeVisible();
    await picker.click();
    await expect(page.getByRole('option').first()).toBeVisible();
    await expect(page.getByRole('option', { name: chosen, exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
});

/** `count` deploys no projeto Atlas, `feat/ABC-1` o mais antigo, um por minuto depois de `from`. */
async function seedDeploys(count: number, from = 0) {
  await withTestDb(async (client) => {
    await client.query(
      `INSERT INTO deploy_observations
         (id, team_id, project_id, environment_name, service_name, branch, deployed_at,
          received_at, dedupe_key)
       SELECT gen_random_uuid(), p.team_id, p.id, 'lyra', 'api', 'feat/ABC-' || n,
              now() - interval '1 day' + n * interval '1 minute',
              now() - interval '1 day' + n * interval '1 minute', 'e2e-' || n
       FROM projects p, generate_series($1::int, $2::int) AS n`,
      [from + 1, from + count],
    );
  });
}

test('deploys recentes por página: teclado, URL e lista que muda', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await createTeam(page);
  await seedDeploys(47);
  await openPanel(page);

  const list = panel(page).getByRole('list', { name: 'Deploys recentes' });
  const nav = panel(page).getByRole('navigation', { name: 'Paginação dos deploys recentes' });
  const pageButton = (name: string) => nav.getByRole('button', { name, exact: true });
  const range = (text: string) => expect(panel(page).getByText(text)).toBeVisible();

  await range('Mostrando 1–5 de 47 deploys');
  await expect(list.getByRole('listitem')).toHaveCount(5);
  await expect(list.getByRole('listitem').first()).toContainText('feat/ABC-47');

  // Os números em mono, e a atual com o fundo de destaque: o jsdom não vê o CSS.
  await expect(pageButton('Página 1').locator('span')).toHaveCSS('font-family', /JetBrains Mono/);
  await expect(pageButton('Página 1')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(pageButton('Página 2')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

  // Só com teclado: o foco fica no botão.
  await pageButton('Próxima').focus();
  await page.keyboard.press('Enter');
  await range('Mostrando 6–10 de 47 deploys');
  await expect(pageButton('Próxima')).toBeFocused();
  await expect(page).toHaveURL(/\?avisos=2$/);

  // Recarregar mantém a página.
  await page.reload();
  await range('Mostrando 6–10 de 47 deploys');
  await expect(pageButton('Página 2')).toHaveAttribute('aria-current', 'page');

  // Na ponta, o foco passa ao número.
  await pageButton('Página 10').click();
  await range('Mostrando 46–47 de 47 deploys');
  await pageButton('Anterior').click();
  await range('Mostrando 41–45 de 47 deploys');
  await pageButton('Próxima').focus();
  await page.keyboard.press('Space');
  await expect(pageButton('Página 10')).toBeFocused();

  // Clique duplo com a resposta lenta anda uma página só.
  await openPanel(page);
  await range('Mostrando 1–5 de 47 deploys');
  await page.route('**/deploy-observations?page=*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.continue();
  });
  await pageButton('Próxima').dblclick();
  await expect(list).toHaveAttribute('aria-busy', 'true');
  await panel(page).screenshot({ path: 'test-results/homologacao/deploys-trocando.png' });
  await range('Mostrando 6–10 de 47 deploys');
  await expect(page).toHaveURL(/\?avisos=2$/);
  await page.unroute('**/deploy-observations?page=*');

  // Valor inválido e além do fim.
  await page.goto('/p/atlas/configuracoes/deploys?avisos=abc');
  await range('Mostrando 1–5 de 47 deploys');
  await page.goto('/p/atlas/configuracoes/deploys?avisos=999');
  await range('Mostrando 46–47 de 47 deploys');
  await expect(page).toHaveURL(/\?avisos=10$/);

  // Deploys novos chegando durante a navegação: a conta se atualiza na página seguinte.
  await seedDeploys(3, 47);
  await pageButton('Anterior').click();
  await range('Mostrando 41–45 de 50 deploys');

  // O link salvo do endereço antigo abre a página nova, na mesma página da lista.
  await page.goto('/p/atlas/configuracoes/aviso-do-pipeline?avisos=5');
  await range('Mostrando 21–25 de 50 deploys');
  await expect(page).toHaveURL(/\/configuracoes\/deploys\?avisos=5$/);
  await expectAccessibleScreen(page, 'deploys paginados');

  // Quem decide a forma é a largura do painel: com o menu lateral aberto em 768px ele é estreito.
  const widths = [
    { name: 'desktop', width: 1280, short: false },
    { name: '768px', width: 768, short: true },
    { name: '375px', width: 375, short: true },
  ];
  for (const { name, width, short } of widths) {
    await page.setViewportSize({ width, height: 800 });
    await expect(pageButton('Página 4')).toBeVisible({ visible: !short });
    await expect(nav.getByText('Página 5 de 10')).toBeVisible({ visible: short });
    await expectNoHorizontalScroll(page, `deploys paginados, ${name}`);
    await expectTargetSizes(nav, `paginação, ${name}`);
    for (const item of await nav.getByRole('button').all()) {
      if (await item.isVisible()) {
        expect((await item.boundingBox())!.width).toBeGreaterThanOrEqual(43.9);
      }
    }
    await pageButton('Próxima').focus();
    await panel(page).screenshot({ path: `test-results/homologacao/deploys-${name}.png` });
    await nav.screenshot({ path: `test-results/homologacao/paginacao-${name}.png` });
  }
});
