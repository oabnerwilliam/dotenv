// Fluxo de acesso de ponta a ponta: navegador, web, API, Supabase Auth local e banco de testes.
// Só a ida ao Google fica de fora: `loginAs` entra com e-mail e senha, aceitos no modo de teste.
import { expect, test, type Page } from '@playwright/test';
import { expectAccessibleScreen, expectNoHorizontalScroll } from './support/a11y';
import { resetDb } from './support/db';
import { loginAs } from './support/login';
import { controlReads, retryTwice } from './support/retry';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
const STRANGER = { email: 'estranho@acme.example', name: 'Pessoa de Fora' };

// Cada teste começa sem equipe, sem depender da ordem de execução.
test.beforeEach(async () => {
  await resetDb();
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

test('sem sessão, a rota protegida leva ao login', async ({ page }) => {
  await page.goto('/p/atlas');

  await expect(page).toHaveURL('/login');
  await expect(heading(page, 'Entrar no .env')).toBeVisible();
  await expect(page.getByRole('button')).toHaveText([/Continuar com Google/]);
});

test('o dono cria a equipe, chega ao projeto e sai pelo menu', async ({ page }) => {
  await loginAs(page, OWNER);
  await page.goto('/');

  await expect(page).toHaveURL('/onboarding');
  await expect(heading(page, 'Você ainda não faz parte de uma equipe')).toBeVisible();
  await page.getByRole('link', { name: 'Criar equipe' }).click();
  await expect(page).toHaveURL('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await expect(page.getByRole('textbox', { name: 'Endereço' })).toHaveValue('acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await page.getByRole('button', { name: 'Criar equipe' }).click();

  await expect(page).toHaveURL('/p/atlas');
  await expect(heading(page, 'Board')).toBeVisible();

  // Recarregar apaga o cache do navegador: a equipe e a sessão precisam vir de novo.
  await page.reload();
  await expect(heading(page, 'Board')).toBeVisible();
  await expect(page.getByRole('button', { name: OWNER.name, exact: true })).toBeVisible();
  await expect(page).toHaveURL('/p/atlas');

  await page.getByRole('button', { name: OWNER.name, exact: true }).click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(page).toHaveURL('/login');
});

// O jsdom não tira o foco de um botão desativado: só o navegador mostra essa perda.
test('"Tentar de novo" da conta não perde o foco', async ({ page }) => {
  await loginAs(page, OWNER);
  const reads = await controlReads(page, 'http://localhost:3333/me');
  await page.goto('/');
  await expect(heading(page, 'Falha ao carregar a conta')).toBeAttached();

  await retryTwice(page, reads);

  await expect(page).toHaveURL('/onboarding');
});

test('criar equipe não perde o foco nem envia duas vezes', async ({ page }) => {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  let posts = 0;
  await page.route('http://localhost:3333/team', async (route) => {
    if (route.request().method() === 'POST') {
      posts += 1;
      await released;
    }
    await route.fallback();
  });
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  const project = page.getByRole('textbox', { name: 'Primeiro projeto' });
  await project.fill('Atlas');
  const submit = page.getByRole('button', { name: 'Criar equipe' });

  await submit.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Criando a equipe…');
  await expect(submit).toBeDisabled();
  await expect(submit).toBeFocused();
  await expect(submit).toHaveCSS('opacity', '0.5');
  await expect(submit).toHaveCSS('cursor', 'not-allowed');

  await page.keyboard.press('Enter');
  await submit.click({ force: true });
  await project.press('Enter');
  release();

  await expect(page).toHaveURL('/p/atlas');
  expect(posts).toBe(1);
});

test('um estranho vê a escolha sem poder criar equipe e consegue sair', async ({ page }) => {
  await loginAs(page, STRANGER);
  await page.goto('/');

  await expect(page).toHaveURL('/onboarding');
  await expect(heading(page, 'Você ainda não faz parte de uma equipe')).toBeVisible();
  await expect(page.getByText(STRANGER.email)).toBeVisible();
  // A chave de abertura está desligada: criar é só do dono; entrar em equipe é um link para a tela de convites.
  await expect(page.getByRole('link', { name: 'Criar equipe' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Criar equipe' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await expect(page.getByRole('link', { name: 'Entrar em equipe' })).toHaveAttribute(
    'href',
    '/onboarding/entrar',
  );
  // Nem o endereço direto do formulário abre.
  await page.goto('/onboarding/equipe');
  await expect(page).toHaveURL('/onboarding');

  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL('/login');

  // A sessão acabou de verdade: voltar à página inicial não entra de novo.
  await page.goto('/');
  await expect(page).toHaveURL('/login');
  await expect(heading(page, 'Entrar no .env')).toBeVisible();
});

// O jsdom não mede layout: a quebra de linha de dados longos só aparece num navegador.
test('nomes longos sem espaços não criam rolagem horizontal no celular', async ({ page }) => {
  const teamName = 'Equipecomumnomemuitograndesemnenhumespaco1234567890';
  const projectName = 'Projetocomumnomemuitograndesemnenhumespaco1234';
  const projectSlug = projectName.toLowerCase().slice(0, 40);

  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill(teamName);
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill(projectName);
  await page.getByRole('button', { name: 'Criar equipe' }).click();
  await expect(page).toHaveURL(`/p/${projectSlug}`);

  // O endereço aceita qualquer slug, até um bem maior do que o formulário deixaria criar.
  const pages = [
    { slug: projectSlug, title: 'Board' },
    { slug: 'z'.repeat(200), title: 'Projeto não encontrado' },
  ];
  for (const { slug, title } of pages) {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`/p/${slug}`);
    await expect(heading(page, title)).toBeVisible();

    for (const width of [375, 360, 320]) {
      await page.setViewportSize({ width, height: 667 });
      const where = `projeto com slug de ${slug.length} letras, ${width}px`;
      await expectNoHorizontalScroll(page, where);
    }
  }

  // Com o menu lateral aberto na tela estreita, os nomes longos também cabem.
  await page.getByRole('button', { name: 'Alternar menu lateral' }).click();
  await expect(page.getByRole('complementary', { name: 'Menu lateral' })).toBeVisible();
  await expectNoHorizontalScroll(page, 'menu aberto, 320px');
});

test('a tela de login é acessível', async ({ page }) => {
  await page.goto('/login');
  await expect(heading(page, 'Entrar no .env')).toBeVisible();

  await expectAccessibleScreen(page, 'login');
});

test('a tela de criar equipe é acessível, também com erros nos campos', async ({ page }) => {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await expect(heading(page, 'Crie a equipe')).toBeVisible();

  await expectAccessibleScreen(page, 'criar equipe');

  await page.getByRole('button', { name: 'Criar equipe' }).click();
  await expect(page.getByRole('textbox', { name: 'Nome da equipe' })).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expectAccessibleScreen(page, 'criar equipe com erros');
});

test('as telas de escolha são acessíveis, com e sem a criação liberada', async ({ page }) => {
  await loginAs(page, OWNER);
  await page.goto('/onboarding');
  await expect(heading(page, 'Você ainda não faz parte de uma equipe')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Criar equipe' })).toBeVisible();
  await expectAccessibleScreen(page, 'escolha, criação liberada');
  await expectNoHorizontalScroll(page, 'escolha, criação liberada');
  await page.setViewportSize({ width: 375, height: 667 });
  await expectNoHorizontalScroll(page, 'escolha, 375px');

  await loginAs(page, STRANGER);
  await page.goto('/onboarding');
  await expect(page.getByRole('button', { name: 'Criar equipe' })).toBeVisible();
  await expectAccessibleScreen(page, 'escolha, sem criar');
});

// O Supabase só entrega a este app contas com e-mail confirmado no modo de teste: a resposta do
// `/me` é simulada para ver a tela de e-mail não verificado.
test('a tela de e-mail não verificado é acessível', async ({ page }) => {
  await loginAs(page, STRANGER);
  await page.route('http://localhost:3333/me', (route) => {
    // O pedido de verificação do CORS (OPTIONS) segue para a API de verdade.
    if (route.request().method() !== 'GET') return route.fallback();
    return route.fulfill({
      headers: { 'access-control-allow-origin': 'http://localhost:5173' },
      json: { state: 'email_unverified', email: STRANGER.email },
    });
  });
  await page.goto('/sem-permissao');
  await expect(heading(page, 'O Google não confirmou este e-mail')).toBeVisible();

  await expectAccessibleScreen(page, 'e-mail não verificado');
});
