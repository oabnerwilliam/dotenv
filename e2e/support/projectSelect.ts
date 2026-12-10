// O seletor de projeto da nav: o único lugar onde se troca e se cria projeto (navegação 05).
import { expect, type Page } from '@playwright/test';

export const projectSelect = (page: Page) => page.getByRole('combobox', { name: 'Projeto' });

/** Escolhe a última linha da lista, "Novo projeto", que abre o modal de criação. */
export async function openNewProject(page: Page) {
  await projectSelect(page).click();
  await page.getByRole('option', { name: 'Novo projeto' }).click();
  await expect(page.getByRole('dialog', { name: 'Novo projeto' })).toBeVisible();
}

/** Troca de projeto pelo seletor, escolhendo o slug. */
export async function goToProject(page: Page, slug: string) {
  await projectSelect(page).click();
  await page.getByRole('option', { name: slug, exact: true }).click();
  await expect(page).toHaveURL(`/p/${slug}`);
}
