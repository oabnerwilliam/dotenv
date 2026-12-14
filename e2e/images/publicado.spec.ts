// O app como vai para o ar: as imagens de produção, com a CSP e o JavaScript dividido.
import { expect, test, type Page } from '@playwright/test';
import { resetDb } from '../support/db';
import { loginAs } from '../support/login';
import { openTeamPage } from '../support/teamPages';
import { openNewProject, projectSelect } from '../support/projectSelect';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };

test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Menu lateral' });
const userMenu = (page: Page) =>
  page.getByRole('banner').getByRole('button', { name: OWNER.name, exact: true });

async function createAcme(page: Page) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await page.getByRole('button', { name: 'Criar equipe' }).click();
  await expect(heading(page, 'Board')).toBeVisible();
}

/** Junta o que o navegador reclamar em qualquer página: violação de CSP, erro e console. */
async function watchBrowser(page: Page): Promise<string[]> {
  const problems: string[] = [];
  await page.exposeFunction('reportCsp', (violation: string) => problems.push(violation));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const { reportCsp } = window as unknown as { reportCsp: (text: string) => void };
      reportCsp(`CSP ${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}`);
    });
  });
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return problems;
}

/** Os `<style>` que o app criou na hora, com o nonce (o navegador o esconde do atributo). */
const stylesWithNonce = (page: Page) =>
  page.evaluate(
    () => [...document.querySelectorAll('style')].filter((style) => style.nonce).length,
  );

test('o app publicado funciona sem violar a CSP', async ({ page }) => {
  const problems = await watchBrowser(page);
  await createAcme(page);

  // O seletor (Radix Select) e o modal (Radix Dialog) criam estilos na hora.
  await projectSelect(page).click();
  await expect(page.getByRole('option', { name: 'atlas' })).toBeVisible();
  expect(await stylesWithNonce(page)).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await openNewProject(page);
  expect(await stylesWithNonce(page)).toBeGreaterThan(0);
  await page.keyboard.press('Escape');

  // O menu do usuário e uma tela carregada à parte.
  await userMenu(page).click();
  await expect(page.getByRole('menuitem', { name: 'Sair' })).toBeVisible();
  await page.keyboard.press('Escape');
  await openTeamPage(page, 'Membros');
  await expect(heading(page, 'Membros')).toBeVisible();

  // Link direto e recarga: quem responde é o Caddy, com o index.html e um nonce novo.
  await page.goto('/p/atlas/configuracoes/regras');
  await expect(heading(page, 'Regras')).toBeVisible();
  await page.reload();
  await expect(heading(page, 'Regras')).toBeVisible();

  expect(problems).toEqual([]);
});

test('aba aberta durante um deploy: pede para recarregar em vez de ficar em branco', async ({
  page,
}) => {
  await createAcme(page);
  // O arquivo da tela sumiu, como depois de um build novo.
  await page.route('**/assets/HistoryPage-*.js', (route) => route.fulfill({ status: 404 }));

  await sidebar(page).getByRole('link', { name: 'Histórico' }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Não foi possível carregar a tela.');
  await expect(sidebar(page)).toBeVisible();

  await page.unroute('**/assets/HistoryPage-*.js');
  await alert.getByRole('button', { name: 'Recarregar' }).click();
  await expect(heading(page, 'Histórico')).toBeVisible();
});

test('cada carga tem o seu nonce; o index.html não é guardado e o arquivo com hash é', async ({
  request,
}) => {
  const load = async () => {
    const response = await request.get('/p/atlas/historico');
    const html = await response.text();
    const nonce = /<meta name="csp-nonce" content=['"]([^'"]+)['"]/.exec(html)?.[1];
    expect(response.headers()['cache-control']).toBe('no-store');
    expect(nonce).toBeTruthy();
    expect(response.headers()['content-security-policy']).toContain(`'nonce-${nonce}'`);
    return { nonce, html };
  };

  const first = await load();
  expect((await load()).nonce).not.toBe(first.nonce);

  const asset = /src="(\/assets\/[^"]+\.js)"/.exec(first.html)?.[1] ?? 'sem-arquivo-com-hash';
  const headers = (await request.get(asset)).headers();
  expect(headers['cache-control']).toBe('public, max-age=31536000, immutable');
});

test('um arquivo que não existe é 404, não o index.html', async ({ request }) => {
  const response = await request.get('/assets/nao-existe.js');

  expect(response.status()).toBe(404);
  // Um 404 guardado sobreviveria a um rollback; os cabeçalhos de proteção valem nele também.
  expect(response.headers()['cache-control'] ?? '').not.toContain('immutable');
  expect(response.headers()['x-content-type-options']).toBe('nosniff');
  expect(response.headers()['server']).toBeUndefined();
});
