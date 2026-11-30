import { randomBytes } from 'node:crypto';
import type { Page } from '@playwright/test';
import { createTestSession, SESSION_KEY, type TestUser } from './supabase';

/**
 * Deixa o navegador com a sessão de uma conta de teste. Quem chama navega em seguida para a
 * tela que quer testar.
 */
export async function loginAs(page: Page, user: TestUser): Promise<void> {
  const session = await createTestSession(user);

  // O `localStorage` pertence ao endereço do app: é preciso estar nele para gravar. A tela de
  // status é pública e não depende de sessão.
  await page.goto('/status');
  // Uma gravação só. Um `addInitScript` reporia a sessão a cada página, inclusive depois de
  // "Sair".
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
    key: SESSION_KEY,
    value: session,
  });
}

/**
 * Deixa mais uma conta salva no navegador, como se tivesse sido adicionada pelo menu: a sessão numa
 * chave própria e a entrada em `env.contas`. A conta atual não muda. A página precisa já estar no
 * app com a primeira conta.
 */
export async function addSavedAccount(page: Page, user: TestUser): Promise<void> {
  const session = await createTestSession(user);
  const storageKey = `${SESSION_KEY}.${randomBytes(16).toString('hex')}`;

  // O app registra a primeira conta quando lê a sessão dela.
  await page.waitForFunction(() => localStorage.getItem('env.contas') !== null);
  await page.evaluate(
    ({ storageKey, session, name }) => {
      const list = JSON.parse(localStorage.getItem('env.contas') ?? '');
      const { id, email } = JSON.parse(session).user;
      localStorage.setItem(storageKey, session);
      list.accounts.push({ storageKey, id, name, email, lastUsedAt: 1 });
      localStorage.setItem('env.contas', JSON.stringify(list));
    },
    { storageKey, session, name: user.name },
  );
}
