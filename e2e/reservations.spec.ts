// Reservar pelo card e liberar pelo modal, e o aviso de deploy no ambiente reservado, de ponta a
// ponta: navegador, web, API e banco de testes.
import { expect, test, type Page } from '@playwright/test';
import { expectAccessibleScreen, VIEWPORTS } from './support/a11y';
import { resetDb } from './support/db';
import { loginAs } from './support/login';
import { seedProject } from './support/seed';

const OWNER = { email: 'dono@acme.example', name: 'Dona Acme' };
const INGEST_URL = 'http://localhost:3333/ingest/deploys';
const NOTICE = 'Houve um deploy neste ambiente reservado. Foi engano ou ele está em uso?';

const ATLAS = {
  project: 'atlas',
  services: [{ name: 'ui' }, { name: 'server' }],
  environments: [
    { name: 'Vega', branches: { ui: 'main', server: 'main' }, deployedMinutesAgo: 120 },
  ],
};

test.beforeEach(async () => {
  await resetDb();
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const envModal = (page: Page, name: string) =>
  page.getByRole('dialog', { name: `Ambiente ${name}` });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });

/** Entra como dona, cria a equipe pela tela e abre o board com o Vega livre. */
async function openBoard(page: Page, project: Parameters<typeof seedProject>[0] = ATLAS) {
  await loginAs(page, OWNER);
  await page.goto('/onboarding/equipe');
  await page.getByRole('textbox', { name: 'Nome da equipe' }).fill('Acme');
  await page.getByRole('textbox', { name: 'Primeiro projeto' }).fill('Atlas');
  await button(page, 'Criar equipe').click();
  await expect(page.getByRole('heading', { name: 'Nenhum ambiente ainda' })).toBeVisible();
  await seedProject(project);
  await page.goto('/p/atlas');
}

test('reserva pelo card e libera pelo modal', async ({ page }) => {
  await openBoard(page);

  await page.getByRole('link', { name: 'Reservar Vega', exact: true }).click();
  const reserve = dialog(page, 'Reservar Vega');
  await expect(reserve).toBeVisible();
  await expectAccessibleScreen(page, 'modal de reservar');

  await reserve.getByRole('radio', { name: '4 horas', exact: true }).click();
  await reserve.getByRole('textbox', { name: 'Ticket (opcional)', exact: true }).fill('AC-77');
  await reserve.getByRole('button', { name: /Confirmar reserva/ }).click();
  await expect(reserve).toBeHidden();

  // O modal fica aberto, agora com a reserva e a ação de liberar.
  await expect(envModal(page, 'Vega')).toBeVisible();
  await expect(
    envModal(page, 'Vega').getByText('Status: Reservado', { exact: true }).first(),
  ).toBeVisible();
  await expect(envModal(page, 'Vega').getByText('AC-77').first()).toBeVisible();

  await button(page, 'Liberar').click();
  const release = dialog(page, 'Liberar Vega');
  await expect(release).toBeVisible();
  await release.getByRole('button', { name: /Liberar ambiente/ }).click();
  await expect(release).toBeHidden();

  await expect(
    envModal(page, 'Vega').getByText('Status: Livre', { exact: true }).first(),
  ).toBeVisible();
  await expect(button(page, 'Reservar')).toBeVisible();
  await expect(button(page, 'Liberar')).toHaveCount(0);
});

test('teclado: abre, fecha com Esc e o foco volta para o botão', async ({ page }) => {
  await openBoard(page);
  await page.getByRole('link', { name: 'Vega', exact: true }).click();
  await button(page, 'Reservar').focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page, 'Reservar Vega')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog(page, 'Reservar Vega')).toBeHidden();
  await expect(button(page, 'Reservar')).toBeFocused();
});

test('"Usar" num ambiente reservado: passa sem Dev e, com Dev, mantém o ticket', async ({
  page,
}) => {
  await openBoard(page, {
    ...ATLAS,
    environments: [
      { name: 'Vega', branches: { ui: 'main', server: 'main' }, deployedMinutesAgo: 120 },
      {
        name: 'Lyra',
        dev: 'Maria',
        qa: 'Bruno',
        branches: { ui: 'main', server: 'main' },
        deployedMinutesAgo: 120,
      },
    ],
  });

  // Sem Dev: o reservado passa mesmo assim (história 25).
  await page.getByRole('link', { name: 'Reservar Vega', exact: true }).click();
  const reserve = dialog(page, 'Reservar Vega');
  await reserve.getByRole('radio', { name: '4 horas', exact: true }).click();
  await reserve.getByRole('button', { name: /Confirmar reserva/ }).click();
  await expect(reserve).toBeHidden();
  await button(page, 'Usar').click();
  await expect(
    envModal(page, 'Vega').getByText('Status: Em uso', { exact: true }).first(),
  ).toBeVisible();

  // Com Dev: reserva a Lyra com ticket e usa. A reserva acaba; ticket, Dev e QA ficam.
  await page.goto('/p/atlas');
  await page.getByRole('link', { name: 'Reservar Lyra', exact: true }).click();
  const reserveLyra = dialog(page, 'Reservar Lyra');
  await reserveLyra.getByRole('radio', { name: '4 horas', exact: true }).click();
  await reserveLyra.getByRole('textbox', { name: 'Ticket (opcional)', exact: true }).fill('AC-88');
  await reserveLyra.getByRole('button', { name: /Confirmar reserva/ }).click();
  await expect(reserveLyra).toBeHidden();

  await button(page, 'Usar').click();
  const modal = envModal(page, 'Lyra');
  await expect(modal.getByText('Status: Em uso', { exact: true }).first()).toBeVisible();
  await expect(modal.getByText('AC-88').first()).toBeVisible();
  await expect(modal.getByText('Maria').first()).toBeVisible();
  await expect(button(page, 'Usar')).toHaveCount(0);
  await expect(button(page, 'Liberar')).toBeVisible();

  // O Histórico registra a passagem, dizendo que a reserva foi encerrada.
  await page.goto('/p/atlas');
  await page.getByRole('link', { name: 'Histórico' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Histórico' })).toBeVisible();
  await expect(page.getByText(/Marcado em uso.*reserva encerrada/).first()).toBeVisible();
});

test('deploy em ambiente reservado avisa: "Foi engano" dispensa e "Está em uso" passa a em uso', async ({
  page,
}) => {
  // Sem branch digitada: as do deploy passam a ser as visíveis, e o ticket sai delas.
  await openBoard(page, { ...ATLAS, environments: [{ name: 'Vega' }] });

  // O token é gerado pela tela, como o admin faria.
  await page.goto('/p/atlas/configuracoes/aviso-do-pipeline');
  await button(page, 'Gerar token').click();
  const box = page.getByRole('group', { name: 'Token gerado. Copie agora.' });
  await expect(box).toBeFocused();
  const token = await box.locator('code').innerText();
  const deploy = async (service: string) => {
    const response = await page.request.post(INGEST_URL, {
      headers: { Authorization: `Bearer ${token}` },
      // Com o horário exato: sem ele o aviso é arredondado para o minuto.
      data: {
        environment: 'Vega',
        service,
        branch: 'feat/AC-90-cupom',
        deployedAt: new Date().toISOString(),
      },
    });
    expect(response.status()).toBe(202);
  };

  await page.goto('/p/atlas');
  await page.getByRole('link', { name: 'Reservar Vega', exact: true }).click();
  const reserve = dialog(page, 'Reservar Vega');
  await reserve.getByRole('radio', { name: '4 horas', exact: true }).click();
  await reserve.getByRole('button', { name: /Confirmar reserva/ }).click();
  await expect(reserve).toBeHidden();
  await deploy('ui');

  // O card avisa, sem mudar o status nem ganhar ticket.
  const modal = envModal(page, 'Vega');
  await page.goto('/p/atlas');
  await expect(page.getByText(NOTICE)).toBeVisible();
  await expectAccessibleScreen(page, 'board com aviso');
  for (const { name, size } of VIEWPORTS) {
    await page.setViewportSize(size);
    // Em 375px a coluna dos reservados fica fora da janela.
    await page.getByText(NOTICE).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/homologacao/reservado-deploy-board-${name}.png` });
  }

  await page.goto('/p/atlas/ambientes/vega');
  await expect(modal.getByText(NOTICE)).toBeVisible();
  await expect(modal.getByText('Status: Reservado', { exact: true }).first()).toBeVisible();
  await expect(modal.getByText('AC-90', { exact: true })).toHaveCount(0);
  await expectAccessibleScreen(page, 'modal com aviso');
  for (const { name, size } of VIEWPORTS) {
    await page.setViewportSize(size);
    await button(page, 'Foi engano').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/homologacao/reservado-deploy-modal-${name}.png` });
  }
  await page.setViewportSize(VIEWPORTS[0]!.size);

  // "Foi engano", só pelo teclado: o aviso some, a reserva continua e o foco não se perde.
  await button(page, 'Foi engano').focus();
  await page.keyboard.press('Enter');
  await expect(modal.getByText(NOTICE)).toHaveCount(0);
  await expect(modal.getByText('Status: Reservado', { exact: true }).first()).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Fechar' })).toBeFocused();
  await page.reload();
  await expect(modal.getByText('Status: Reservado', { exact: true }).first()).toBeVisible();
  await expect(modal.getByText(NOTICE)).toHaveCount(0);

  // Um deploy novo traz o aviso de volta; "Está em uso" encerra a reserva e traz o ticket.
  await deploy('server');
  await page.reload();
  await expect(modal.getByText(NOTICE)).toBeVisible();
  await button(page, 'Está em uso').click();
  await expect(modal.getByText('Status: Em uso', { exact: true }).first()).toBeVisible();
  await expect(modal.getByText(NOTICE)).toHaveCount(0);
  await expect(modal.getByText('AC-90', { exact: true }).first()).toBeVisible();

  await page.goto('/p/atlas/historico');
  await expect(page.getByRole('heading', { level: 1, name: 'Histórico' })).toBeVisible();
  await expect(page.getByText(/Aviso de deploy dispensado por Dona Acme/)).toBeVisible();
  await expect(page.getByText(/Marcado em uso.*reserva encerrada.*AC-90/)).toBeVisible();
});
