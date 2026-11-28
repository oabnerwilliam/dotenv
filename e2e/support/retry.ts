// A nova tentativa das faixas de falha, usada por mais de um teste.
import { expect, type Page } from '@playwright/test';

/**
 * Controla uma consulta da API: ela falha até `recover()`, e `hold()` segura a resposta para olhar
 * a tela no meio da tentativa. A recusa é 400 porque o app repete sozinho um erro 500.
 */
export async function controlReads(page: Page, url: string) {
  let failing = true;
  let gate = Promise.resolve();
  let open = () => {};
  let count = 0;
  await page.route(url, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    count += 1;
    await gate;
    if (!failing) return route.fallback();
    await route.fulfill({
      status: 400,
      // A API é outra origem: sem o cabeçalho, o navegador trataria como falha de rede.
      headers: { 'access-control-allow-origin': new URL(page.url()).origin },
      json: { code: 'INTERNAL', message: 'Falha de teste.' },
    });
  });
  return {
    count: () => count,
    hold() {
      gate = new Promise<void>((resolve) => (open = resolve));
    },
    release: () => open(),
    fail() {
      failing = true;
    },
    recover() {
      failing = false;
    },
  };
}

/**
 * Com a faixa de falha na tela: tenta pelo teclado, falha mantendo o foco no botão e depois
 * consegue. Durante a tentativa o botão parece desativado e ignora novos acionamentos.
 */
export async function retryTwice(page: Page, reads: Awaited<ReturnType<typeof controlReads>>) {
  const retry = page.getByRole('button', { name: 'Tentar de novo', exact: true });
  await retry.focus();
  const before = reads.count();
  reads.hold();
  await page.keyboard.press('Enter');
  await expect(retry).toBeDisabled();
  await expect(retry).toBeFocused();
  await expect(retry).toHaveCSS('opacity', '0.5');
  await expect(retry).toHaveCSS('cursor', 'not-allowed');
  await page.keyboard.press('Enter');
  await retry.click({ force: true });
  reads.release();
  await expect(retry).toBeEnabled();
  await expect(retry).toBeFocused();
  expect(reads.count()).toBe(before + 1);

  reads.recover();
  await page.keyboard.press('Enter');
  await expect(retry).toBeHidden();
}
