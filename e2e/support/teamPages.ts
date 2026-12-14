import type { Page } from '@playwright/test';

/**
 * Vai a uma página da equipe pelo grupo do menu lateral, sem recarregar. Abre o menu (na tela
 * estreita ele começa fechado) e o grupo, se ainda não estiverem abertos.
 */
export async function openTeamPage(page: Page, name: 'Membros' | 'Conexões') {
  const menu = page.getByRole('button', { name: 'Alternar menu lateral' });
  if ((await menu.getAttribute('aria-expanded')) !== 'true') await menu.click();
  const team = page.getByRole('navigation', { name: 'Equipe' });
  const group = team.getByRole('button');
  if ((await group.getAttribute('aria-expanded')) !== 'true') await group.click();
  await team.getByRole('link', { name }).click();
}
