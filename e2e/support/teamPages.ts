import type { Page } from '@playwright/test';

/**
 * Vai a uma página da equipe pelo grupo do menu lateral, sem recarregar. Abre o menu (na tela
 * estreita ele começa fechado) e o grupo, se ainda não estiverem abertos.
 */
export async function openTeamPage(page: Page, name: 'Visão geral' | 'Membros' | 'Conexões') {
  // Logo depois de mudar a largura da janela, o React ainda não redesenhou: o botão do menu diria o
  // estado da largura anterior, e o clique abaixo recolheria o menu. Dois quadros bastam.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  const menu = page.getByRole('button', { name: 'Alternar menu lateral' });
  if ((await menu.getAttribute('aria-expanded')) !== 'true') await menu.click();
  const team = page.getByRole('navigation', { name: 'Equipe' });
  const group = team.getByRole('button');
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.click();
  await team.getByRole('link', { name }).click();
}
